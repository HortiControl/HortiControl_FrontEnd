#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Setup Automatizado - EC2 PUBLICA (HortiControl)
# Sobe: Frontend React + Nginx Load Balancer (porta 80)
#
# Uso:
#   ./setup-ec2-publica.sh <IP_PRIVADO_DA_EC2_PRIVADA> [--build]
# Exemplo:
#   ./setup-ec2-publica.sh 10.0.2.214
# ==============================================================================

REPO_URL="https://github.com/HortiControl/HortiControl_FrontEnd.git"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEFAULT_DIR="${HOME}/frontend"
PRIVATE_EC2_IP="${1:-}"
BUILD_LOCAL="${2:-}"

if [ -z "${PRIVATE_EC2_IP}" ]; then
  read -r -p "Informe o IP PRIVADO da EC2 Privada (ex: 10.0.2.214): " PRIVATE_EC2_IP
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

echo "==> [2/5] Preparando diretorio do projeto..."
if [ -f "${SCRIPT_DIR}/docker-compose.yml" ] && [ -f "${SCRIPT_DIR}/nginx-lb.conf.template" ]; then
  WORK_DIR="${SCRIPT_DIR}"
  echo "Usando repositorio atual: ${WORK_DIR}"
else
  WORK_DIR="${DEFAULT_DIR}"
  if [ -d "${WORK_DIR}/.git" ]; then
    git -C "${WORK_DIR}" pull --ff-only
  else
    git clone "${REPO_URL}" "${WORK_DIR}"
  fi
fi

cd "${WORK_DIR}"

echo "==> [3/5] Configurando arquivo .env com PRIVATE_EC2_IP=${PRIVATE_EC2_IP}..."
cat > .env <<EOF
PRIVATE_EC2_IP=${PRIVATE_EC2_IP}
EOF

echo "==> [4/5] Preparando imagem do Frontend e subindo Nginx Load Balancer..."
if [ "${BUILD_LOCAL}" = "--build" ]; then
  "${DOCKER_CMD[@]}" build \
    --build-arg VITE_API_URL=/api \
    --build-arg VITE_EXPORT_API_URL=/export-api \
    -t brucilao/horticontrol-frontend:latest .
  "${DOCKER_CMD[@]}" compose pull nginx
else
  "${DOCKER_CMD[@]}" compose pull
fi

"${DOCKER_CMD[@]}" compose up -d --force-recreate

echo "==> [5/5] Validando Nginx Load Balancer e conexao com a EC2 Privada..."
"${DOCKER_CMD[@]}" compose ps
sleep 2

echo "--- Health do Nginx (/health):"
curl -fsS http://localhost/health || echo "AVISO: /health ainda nao respondeu"

echo "--- Teste de conexao com Backend via Load Balancer (/api/csrf):"
curl -i -sS http://localhost/api/csrf | grep -iE 'HTTP/|X-Upstream-Server|headerName' || echo "AVISO: Backend privado ainda inicializando (aguarde ~1 min e teste: curl -i http://localhost/api/csrf)"
echo "--- Segunda chamada (validando balanceamento):"
curl -i -sS http://localhost/api/csrf | grep -iE 'HTTP/|X-Upstream-Server|headerName' || true

PUBLIC_IP="$(curl -s --max-time 3 http://checkip.amazonaws.com || echo '<IP_PUBLICO_DESTA_EC2>')"
echo ""
echo "======================================================================"
echo " EC2 PUBLICA PRONTA!"
echo " Diretorio ativo: ${WORK_DIR}"
echo " Upstreams configurados para ${PRIVATE_EC2_IP}:"
echo "   Backend A/B:       ${PRIVATE_EC2_IP}:8080 e ${PRIVATE_EC2_IP}:8082"
echo "   Microsservico A/B: ${PRIVATE_EC2_IP}:8081 e ${PRIVATE_EC2_IP}:8083"
echo " Acesse no navegador: http://${PUBLIC_IP}/login"
echo "   E-mail: admin@horticontrol.com"
echo "   Senha:  Horti@2026"
echo "======================================================================"
