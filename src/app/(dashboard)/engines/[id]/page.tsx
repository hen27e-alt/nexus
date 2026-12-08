"use client";

import { useEffect, useState } from "react";
import { doc, getDoc, collection, getDocs, query, where, orderBy, limit } from "firebase/firestore";
import { getClientDb } from "@/lib/firebase/client";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { EngineRegistrationDoc } from "@/types/engine";
import type { JobDoc } from "@/types/job";
import Link from "next/link";
import { useParams } from "next/navigation";

export default function EngineDetailPage() {
  const params = useParams<{ id: string }>();
  const engineId = params.id;

  const [engine, setEngine] = useState<EngineRegistrationDoc | null>(null);
  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const db = getClientDb();
      const [engineSnap, jobsSnap] = await Promise.all([
        getDoc(doc(db, "engines", engineId)),
        getDocs(
          query(
            collection(db, "jobs"),
            where("engineId", "==", engineId),
            orderBy("submittedAt", "desc"),
            limit(20)
          )
        ),
      ]);

      if (engineSnap.exists()) {
        setEngine(engineSnap.data() as EngineRegistrationDoc);
      }
      setJobs(jobsSnap.docs.map((d) => d.data() as JobDoc));
      setLoading(false);
    }
    load().catch(console.error);
  }, [engineId]);

  async function triggerHealthCheck() {
    setChecking(true);
    setCheckResult(null);
    try {
      const res = await fetch(`/api/engines/${engineId}/health`, {
        method: "POST",
      });
      const data = await res.json() as { status?: string; latencyMs?: number; error?: string };
      setCheckResult(
        res.ok
          ? `Status: ${data.status} — ${data.latencyMs}ms`
          : `Error: ${data.error ?? "Unknown error"}`
      );
    } catch (err) {
      setCheckResult(`Error: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setChecking(false);
    }
  }

  if (loading) {
    return (
      <div className="p-6 flex items-center gap-2 text-nexus-muted">
        <div className="h-4 w-4 animate-spin rounded-full border-2 border-nexus-accent border-t-transparent" />
        Loading…
      </div>
    );
  }

  if (!engine) {
    return (
      <div className="p-6">
        <p className="text-nexus-muted">Engine not found.</p>
        <Link href="/engines" className="mt-2 inline-block text-xs text-nexus-accent hover:underline">
          ← Back to engines
        </Link>
      </div>
    );
  }

  const isPlanned = engine.integrationStatus === "planned";

  return (
    <div className="p-6 max-w-4xl space-y-6">
      {/* Header */}
      <div>
        <Link href="/engines" className="text-xs text-nexus-muted hover:text-nexus-accent">
          ← Engines
        </Link>
        <div className="mt-2 flex items-start justify-between">
          <div>
            <h1 className="text-xl font-semibold text-nexus-text flex items-center gap-2">
              {engine.name}
              {isPlanned && (
                <span className="text-xs text-purple-400 bg-purple-900/20 px-2 py-0.5 rounded font-normal">
                  Future engine
                </span>
              )}
            </h1>
            <p className="mt-0.5 text-sm text-nexus-muted">{engine.description}</p>
          </div>
          <div className="flex items-center gap-2">
            <StatusBadge status={engine.operationalStatus} />
            {!isPlanned && (
              <button
                onClick={triggerHealthCheck}
                disabled={checking}
                className="rounded bg-nexus-surface border border-nexus-border px-3 py-1.5 text-xs text-nexus-text hover:border-nexus-accent/60 disabled:opacity-50 transition-colors"
              >
                {checking ? "Checking…" : "Check health"}
              </button>
            )}
          </div>
        </div>
        {checkResult && (
          <p className="mt-2 text-xs text-nexus-muted bg-nexus-surface rounded px-3 py-2">
            {checkResult}
          </p>
        )}
      </div>

      {/* Metadata */}
      <Card title="Engine Details">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
          <MetaRow label="Engine ID" value={engine.id} mono />
          <MetaRow label="Version" value={`v${engine.version}`} />
          <MetaRow label="Integration Status" value={engine.integrationStatus} />
          <MetaRow label="Operational Status" value={engine.operationalStatus} />
          <MetaRow
            label="API Base URL"
            value={isPlanned ? "Not configured" : engine.apiBaseUrl || "—"}
          />
          <MetaRow
            label="Health Check Path"
            value={engine.healthCheckPath || "/health"}
            mono
          />
          <MetaRow
            label="Last Health Check"
            value={
              engine.lastHealthCheck
                ? new Date(engine.lastHealthCheck).toLocaleString()
                : "Never"
            }
          />
          <MetaRow
            label="Last Check Latency"
            value={
              engine.healthCheckLatencyMs != null
                ? `${engine.healthCheckLatencyMs}ms`
                : "—"
            }
          />
        </dl>
      </Card>

      {/* Capabilities */}
      {engine.capabilities?.length > 0 && (
        <Card title="Capabilities">
          <div className="space-y-2">
            {engine.capabilities.map((cap) => (
              <div
                key={cap.id}
                className="flex items-start justify-between text-xs"
              >
                <div>
                  <span className="font-medium text-nexus-text">{cap.name}</span>
                  {cap.description && (
                    <p className="text-nexus-muted">{cap.description}</p>
                  )}
                </div>
                <span
                  className={`ml-4 shrink-0 ${
                    cap.supported ? "text-green-400" : "text-nexus-muted"
                  }`}
                >
                  {cap.supported ? "✓ supported" : "✗ unsupported"}
                </span>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Jobs */}
      <Card title={`Recent Jobs (${jobs.length})`}>
        {jobs.length === 0 ? (
          <p className="text-xs text-nexus-muted py-2">No jobs for this engine yet.</p>
        ) : (
          <div className="overflow-hidden rounded border border-nexus-border">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-nexus-border bg-nexus-bg/50">
                  <Th>Job ID</Th>
                  <Th>Type</Th>
                  <Th>Status</Th>
                  <Th>Submitted</Th>
                  <Th>Result</Th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr
                    key={job.id}
                    className="border-b border-nexus-border/50 last:border-0"
                  >
                    <Td>
                      <span className="font-mono text-nexus-muted">
                        {job.id.slice(0, 8)}…
                      </span>
                    </Td>
                    <Td>{job.jobType}</Td>
                    <Td>
                      <StatusBadge status={job.status} size="sm" />
                    </Td>
                    <Td>{new Date(job.submittedAt).toLocaleString()}</Td>
                    <Td>
                      {job.resultRef ? (
                        <span className="text-nexus-accent">{job.resultRef}</span>
                      ) : (
                        <span className="text-nexus-muted">—</span>
                      )}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-nexus-border bg-nexus-surface p-4">
      <h2 className="text-xs font-semibold uppercase tracking-wider text-nexus-muted mb-3">
        {title}
      </h2>
      {children}
    </div>
  );
}

function MetaRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <>
      <dt className="text-nexus-muted">{label}</dt>
      <dd className={`text-nexus-text ${mono ? "font-mono" : ""} break-all`}>
        {value}
      </dd>
    </>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-3 py-2 text-left text-xs font-medium text-nexus-muted">
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return <td className="px-3 py-2 text-xs">{children}</td>;
}
