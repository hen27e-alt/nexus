"use client";

import { useEffect, useState } from "react";
import { collection, getDocs, query, orderBy } from "firebase/firestore";
import { getClientDb } from "@/lib/firebase/client";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { EngineRegistrationDoc } from "@/types/engine";
import Link from "next/link";

export default function EnginesPage() {
  const [engines, setEngines] = useState<EngineRegistrationDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"all" | "active" | "planned">("all");

  useEffect(() => {
    async function load() {
      const db = getClientDb();
      const snap = await getDocs(
        query(collection(db, "engines"), orderBy("name"))
      );
      setEngines(snap.docs.map((d) => d.data() as EngineRegistrationDoc));
      setLoading(false);
    }
    load().catch(console.error);
  }, []);

  const filtered =
    filter === "all"
      ? engines
      : filter === "active"
      ? engines.filter((e) => e.integrationStatus === "active")
      : engines.filter((e) => e.integrationStatus === "planned");

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-nexus-text">Engine Registry</h1>
          <p className="mt-0.5 text-sm text-nexus-muted">
            {engines.length} registered engine{engines.length !== 1 ? "s" : ""}
          </p>
        </div>
        <div className="flex gap-1">
          {(["all", "active", "planned"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded px-3 py-1.5 text-xs capitalize transition-colors ${
                filter === f
                  ? "bg-nexus-accent/10 text-nexus-accent"
                  : "text-nexus-muted hover:text-nexus-text"
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-lg bg-nexus-surface animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-nexus-border py-12 text-center">
          <p className="text-sm text-nexus-muted">No engines match this filter</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((engine) => (
            <EngineRow key={engine.id} engine={engine} />
          ))}
        </div>
      )}
    </div>
  );
}

function EngineRow({ engine }: { engine: EngineRegistrationDoc }) {
  const isPlanned = engine.integrationStatus === "planned";

  return (
    <Link
      href={`/engines/${engine.id}`}
      className={`block rounded-lg border bg-nexus-surface px-5 py-4 transition-colors ${
        isPlanned
          ? "border-nexus-border/50 opacity-70 hover:opacity-90"
          : "border-nexus-border hover:border-nexus-accent/40"
      }`}
    >
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0 mr-4">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-sm font-semibold text-nexus-text">
              {engine.name}
            </span>
            <span className="text-xs text-nexus-muted font-mono">
              v{engine.version}
            </span>
            {isPlanned && (
              <span className="text-xs text-purple-400 bg-purple-900/20 px-1.5 py-0.5 rounded">
                Future engine
              </span>
            )}
          </div>
          <p className="text-xs text-nexus-muted">{engine.description}</p>

          {!isPlanned && engine.capabilities?.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1">
              {engine.capabilities.slice(0, 5).map((cap) => (
                <span
                  key={cap.id}
                  className="text-xs bg-nexus-bg/60 text-nexus-muted px-1.5 py-0.5 rounded"
                >
                  {cap.name}
                </span>
              ))}
              {engine.capabilities.length > 5 && (
                <span className="text-xs text-nexus-muted">
                  +{engine.capabilities.length - 5} more
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-col items-end gap-2 shrink-0">
          <StatusBadge status={engine.operationalStatus} />
          <StatusBadge status={engine.integrationStatus} showDot={false} size="sm" />
          {engine.lastHealthCheck && (
            <span className="text-xs text-nexus-muted">
              {new Date(engine.lastHealthCheck).toLocaleTimeString()}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
