#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Setup Automatizado - EC2 PUBLICA (HortiControl)
# Sobe: Frontend React + Nginx Load Balancer (porta 80)
#
# Uso:
#   ./setup-ec2-publica.sh <IP_PRIVADO_DA_EC2_PRIVADA>
# Exemplo:
#   ./setup-ec2-publica.sh 10.0.2.15
# ==============================================================================

REPO_URL="https://github.com/HortiControl/HortiControl_FrontEnd.git"
TARGET_DIR="${HOME}/frontend"
PRIVATE_EC2_IP="${1:-}"

if [ -z "${PRIVATE_EC2_IP}" ]; then
  read -r -p "Informe o IP PRIVADO da EC2 Privada (ex: 10.0.2.15): " PRIVATE_EC2_IP
fi

if [ -z "${PRIVATE_EC2_IP}" ]; then
  echo "Erro: IP privado da EC2 Privada e obrigatorio."
  exit 1
fi

echo "==> [1/5] Verificando Git, Curl e Docker..."
if ! command -v docker >/dev/null 2>&1 || ! command -v git >/dev/null 2>&1 || ! command -v curl >/dev/null 2>&1; then
  sudo apt-get update -y
  sudo apt-get install -y git curl docker.io docker-compose-v2
fi

sudo systemctl enable --now docker
if ! id -nG "${USER}" | grep -qw docker; then
  sudo usermod -aG docker "${USER}" || true
fi

# Usa sudo automaticamente se o grupo docker ainda nao estiver ativo nesta sessao SSH
if docker info >/dev/null 2>&1; then
  DOCKER_CMD=(docker)
else
  DOCKER_CMD=(sudo docker)
fi

echo "==> [2/5] Clonando/atualizando repositorio HortiControl_FrontEnd em ${TARGET_DIR}..."
if [ -d "${TARGET_DIR}/.git" ]; then
  git -C "${TARGET_DIR}" pull --ff-only
else
  git clone "${REPO_URL}" "${TARGET_DIR}"
fi

cd "${TARGET_DIR}"

echo "==> [3/5] Configurando arquivo .env com PRIVATE_EC2_IP=${PRIVATE_EC2_IP}..."
cat > .env <<EOF
PRIVATE_EC2_IP=${PRIVATE_EC2_IP}
EOF

echo "==> [4/5] Baixando imagens e subindo Frontend + Nginx Load Balancer..."
"${DOCKER_CMD[@]}" compose pull
"${DOCKER_CMD[@]}" compose up -d --force-recreate nginx frontend

echo "==> [5/5] Validando Nginx Load Balancer e conexao com a EC2 Privada..."
"${DOCKER_CMD[@]}" compose ps
sleep 2

echo "--- Health do Nginx (/health):"
curl -fsS http://localhost/health || echo "AVISO: /health ainda nao respondeu"

echo "--- Health do Backend via Load Balancer (2 chamadas para ver X-Upstream-Server):"
curl -i -sS http://localhost/api/actuator/health | grep -iE 'HTTP/|X-Upstream-Server|status' || echo "AVISO: Backend privado ainda inicializando (aguarde alguns segundos e repita)"
echo "---"
curl -i -sS http://localhost/api/actuator/health | grep -iE 'HTTP/|X-Upstream-Server|status' || true

echo ""
echo "======================================================================"
echo " EC2 PUBLICA PRONTA!"
echo " Upstreams configurados para ${PRIVATE_EC2_IP}:"
echo "   Backend A/B:       ${PRIVATE_EC2_IP}:8080 e ${PRIVATE_EC2_IP}:8082"
echo "   Microsservico A/B: ${PRIVATE_EC2_IP}:8081 e ${PRIVATE_EC2_IP}:8083"
echo " Acesse no navegador: http://<IP_PUBLICO_DESTA_EC2>/login"
echo "   E-mail: admin@horticontrol.com"
echo "   Senha:  Horti@2026"
echo "======================================================================"
