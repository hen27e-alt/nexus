"use client";

import { useEffect, useState } from "react";
import {
  collection,
  getDocs,
  query,
  orderBy,
  limit,
  where,
} from "firebase/firestore";
import { getClientDb } from "@/lib/firebase/client";
import { StatusBadge } from "@/components/ui/StatusBadge";
import type { EngineRegistrationDoc } from "@/types/engine";
import type { JobDoc } from "@/types/job";
import Link from "next/link";

export default function DashboardPage() {
  const [engines, setEngines] = useState<EngineRegistrationDoc[]>([]);
  const [recentJobs, setRecentJobs] = useState<JobDoc[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      const db = getClientDb();
      const [engineSnap, jobSnap] = await Promise.all([
        getDocs(query(collection(db, "engines"), orderBy("name"))),
        getDocs(
          query(
            collection(db, "jobs"),
            orderBy("submittedAt", "desc"),
            limit(10)
          )
        ),
      ]);
      setEngines(engineSnap.docs.map((d) => d.data() as EngineRegistrationDoc));
      setRecentJobs(jobSnap.docs.map((d) => d.data() as JobDoc));
      setLoading(false);
    }
    load().catch(console.error);
  }, []);

  const onlineCount = engines.filter((e) => e.operationalStatus === "online").length;
  const activeJobCount = recentJobs.filter((j) =>
    ["pending", "queued", "running"].includes(j.status)
  ).length;

  const lastCheck = engines
    .flatMap((e) => (e.lastHealthCheck ? [new Date(e.lastHealthCheck)] : []))
    .sort((a, b) => b.getTime() - a.getTime())[0];

  return (
    <div className="p-6 max-w-5xl">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-nexus-text">Platform Overview</h1>
        <p className="mt-0.5 text-sm text-nexus-muted">
          NEXUS Central Operations Platform
        </p>
      </div>

      {/* Stat tiles */}
      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Registered Engines" value={engines.length} />
        <StatTile
          label="Online"
          value={onlineCount}
          accent={onlineCount > 0}
        />
        <StatTile label="Active Jobs" value={activeJobCount} />
        <StatTile
          label="Last Check"
          value={
            lastCheck
              ? lastCheck.toLocaleTimeString()
              : "—"
          }
          small
        />
      </div>

      {/* Engines */}
      <section className="mb-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-nexus-text">Engines</h2>
          <Link
            href="/engines"
            className="text-xs text-nexus-accent hover:underline"
          >
            View all →
          </Link>
        </div>

        {loading ? (
          <Skeleton />
        ) : engines.length === 0 ? (
          <EmptyState
            message="No engines registered"
            hint="Seed the registry to get started"
          />
        ) : (
          <div className="space-y-2">
            {engines.map((engine) => (
              <Link
                key={engine.id}
                href={`/engines/${engine.id}`}
                className="flex items-center justify-between rounded-lg border border-nexus-border bg-nexus-surface px-4 py-3 hover:border-nexus-accent/40 transition-colors"
              >
                <div>
                  <p className="text-sm font-medium text-nexus-text">
                    {engine.name}
                  </p>
                  <p className="text-xs text-nexus-muted">{engine.description}</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-nexus-muted">
                    v{engine.version}
                  </span>
                  <StatusBadge status={engine.operationalStatus} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Recent Jobs */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-nexus-text">Recent Jobs</h2>
          <Link
            href="/jobs"
            className="text-xs text-nexus-accent hover:underline"
          >
            View all →
          </Link>
        </div>

        {loading ? (
          <Skeleton />
        ) : recentJobs.length === 0 ? (
          <EmptyState message="No jobs yet" hint="Submit a job through an engine" />
        ) : (
          <div className="overflow-hidden rounded-lg border border-nexus-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-nexus-border bg-nexus-surface/50">
                  <Th>Job ID</Th>
                  <Th>Engine</Th>
                  <Th>Type</Th>
                  <Th>Status</Th>
                  <Th>Submitted</Th>
                </tr>
              </thead>
              <tbody>
                {recentJobs.map((job) => (
                  <tr
                    key={job.id}
                    className="border-b border-nexus-border/50 last:border-0 hover:bg-nexus-surface/40"
                  >
                    <Td>
                      <span className="font-mono text-xs text-nexus-muted">
                        {job.id.slice(0, 8)}…
                      </span>
                    </Td>
                    <Td>{job.engineId}</Td>
                    <Td>{job.jobType}</Td>
                    <Td>
                      <StatusBadge status={job.status} size="sm" />
                    </Td>
                    <Td>
                      {new Date(job.submittedAt).toLocaleString()}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

function StatTile({
  label,
  value,
  accent = false,
  small = false,
}: {
  label: string;
  value: string | number;
  accent?: boolean;
  small?: boolean;
}) {
  return (
    <div className="rounded-lg border border-nexus-border bg-nexus-surface px-4 py-3">
      <p className="text-xs text-nexus-muted">{label}</p>
      <p
        className={`mt-1 font-semibold ${
          small ? "text-base" : "text-2xl"
        } ${accent ? "text-nexus-accent" : "text-nexus-text"}`}
      >
        {value}
      </p>
    </div>
  );
}

function Skeleton() {
  return (
    <div className="space-y-2">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="h-14 rounded-lg bg-nexus-surface/60 animate-pulse"
        />
      ))}
    </div>
  );
}

function EmptyState({ message, hint }: { message: string; hint: string }) {
  return (
    <div className="rounded-lg border border-dashed border-nexus-border py-8 text-center">
      <p className="text-sm text-nexus-muted">{message}</p>
      <p className="mt-1 text-xs text-nexus-muted/60">{hint}</p>
    </div>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return (
    <th className="px-4 py-2.5 text-left text-xs font-medium text-nexus-muted">
      {children}
    </th>
  );
}

function Td({ children }: { children: React.ReactNode }) {
  return (
    <td className="px-4 py-2.5 text-xs text-nexus-text">{children}</td>
  );
}
