import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import api from "../provider/api";

const STORAGE_KEY_PRIMARY = "horticontrol_replica_a_addr";

const DEFAULT_STATE = {
  replica: "A",
  servidor: null,
  failover: false,
  carregando: false,
};

const ReplicaContext = createContext(DEFAULT_STATE);

/*
 * Interpreta o cabecalho real X-Upstream-Server enviado pelo Nginx Load Balancer.
 *
 * Exemplos:
 * - "10.0.2.99:8080"                -> Replica A (Verde)
 * - "10.0.2.99:8082"                -> Replica B (Azul)
 * - "10.0.2.99:8080, 10.0.2.99:8082"-> Failover automatico para Replica B (Azul)
 * - "172.18.0.4:8080" vs ".5:8080"  -> Docker local (diferencia por IP da replica)
 */
export function identificarReplica(upstreamHeader, storage = globalThis.sessionStorage) {
  if (!upstreamHeader || typeof upstreamHeader !== "string") {
    return { replica: "A", servidor: null, failover: false };
  }

  const partes = upstreamHeader
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  if (partes.length === 0) {
    return { replica: "A", servidor: null, failover: false };
  }

  const servidor = partes[partes.length - 1];
  const failover = partes.length > 1;

  // Mapeamento direto pelas portas das replicas na EC2 Privada (:8080 = A, :8082 = B)
  if (servidor.endsWith(":8082")) {
    return { replica: "B", servidor, failover };
  }

  if (servidor.endsWith(":8080")) {
    // Em Docker local, backend-a e backend-b podem usar :8080 com IPs diferentes.
    // Se o IP mudar mantendo :8080, identifica como Replica B.
    try {
      const primeiroIp = storage?.getItem?.(STORAGE_KEY_PRIMARY);
      if (!primeiroIp) {
        storage?.setItem?.(STORAGE_KEY_PRIMARY, servidor);
        return { replica: "A", servidor, failover };
      }
      return {
        replica: primeiroIp === servidor ? "A" : "B",
        servidor,
        failover,
      };
    } catch {
      return { replica: "A", servidor, failover };
    }
  }

  return { replica: "B", servidor, failover };
}

export function ReplicaProvider({ children }) {
  const [estado, setEstado] = useState({
    replica: "A",
    servidor: null,
    failover: false,
    carregando: true,
  });

  // Evita chamada dupla no React.StrictMode (que avancaria o Round-Robin 2x)
  const consultadoRef = useRef(false);

  useEffect(() => {
    if (consultadoRef.current) return;
    consultadoRef.current = true;

    let ativo = true;

    api
      .get("/replica-check", {
        ignorarEventoSessao: true,
      })
      .then((response) => {
        if (!ativo) return;

        const upstream =
          response?.headers?.["x-upstream-server"] ??
          response?.headers?.get?.("x-upstream-server") ??
          null;

        const info = identificarReplica(upstream);
        document.documentElement.dataset.replica = info.replica;

        setEstado({
          ...info,
          carregando: false,
        });
      })
      .catch(() => {
        if (!ativo) return;
        document.documentElement.dataset.replica = "A";
        setEstado({
          replica: "A",
          servidor: null,
          failover: false,
          carregando: false,
        });
      });

    return () => {
      ativo = false;
    };
  }, []);

  const valor = useMemo(() => estado, [estado]);

  return (
    <ReplicaContext.Provider value={valor}>
      {children}
    </ReplicaContext.Provider>
  );
}

export function useReplica() {
  return useContext(ReplicaContext) ?? DEFAULT_STATE;
}
