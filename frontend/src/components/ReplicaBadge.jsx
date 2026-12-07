import { Server } from "lucide-react";
import { useReplica } from "../context/ReplicaContext";

export function ReplicaBadge({ variante = "sidebar" }) {
  const { replica, servidor, failover } = useReplica();

  const isReplicaB = replica === "B";
  const rotulo = isReplicaB ? "Réplica B" : "Réplica A";

  if (variante === "login") {
    return (
      <div
        className={`mt-4 inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
          isReplicaB
            ? "border-blue-200 bg-blue-50 text-blue-700"
            : "border-emerald-200 bg-emerald-50 text-emerald-700"
        }`}
        title={servidor ? `Upstream ativo: ${servidor}` : "Instância ativa do Load Balancer"}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            isReplicaB ? "bg-blue-500" : "bg-emerald-500"
          }`}
        />
        <Server size={13} />
        <span>
          {rotulo}
          {servidor ? ` · ${servidor}` : ""}
        </span>
        {failover && (
          <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
            FAILOVER
          </span>
        )}
      </div>
    );
  }

  return (
    <div
      className={`mx-4 mb-3 rounded-lg border px-3 py-2 text-xs transition-colors ${
        isReplicaB
          ? "border-blue-400/30 bg-blue-950/40 text-blue-100"
          : "border-green-400/30 bg-green-950/40 text-green-100"
      }`}
      title={servidor ? `Upstream ativo: ${servidor}` : "Instância ativa do Load Balancer"}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 font-semibold text-white">
          <span
            className={`h-2.5 w-2.5 rounded-full ${
              isReplicaB ? "bg-sky-400" : "bg-emerald-400"
            }`}
          />
          {rotulo}
        </span>
        {failover ? (
          <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
            FAILOVER
          </span>
        ) : (
          <span className="text-[10px] uppercase tracking-wide opacity-75">
            Load Balancer
          </span>
        )}
      </div>
      {servidor && (
        <p className="mt-1 truncate font-mono text-[11px] opacity-80">
          {servidor}
        </p>
      )}
    </div>
  );
}
