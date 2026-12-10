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
import type { JobDoc } from "@/types/job";
import type { JobStatus } from "@/types/job";

const STATUS_FILTERS: Array<{ label: string; value: JobStatus | "all" }> = [
  { label: "All", value: "all" },
  { label: "Running", value: "running" },
  { label: "Queued", value: "queued" },
  { label: "Completed", value: "completed" },
  { label: "Failed", value: "failed" },
];

export default function JobsPage() {
  const [jobs, setJobs] = useState<JobDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<JobStatus | "all">("all");

  useEffect(() => {
    async function load() {
      const db = getClientDb();
      const constraints =
        statusFilter === "all"
          ? [orderBy("submittedAt", "desc"), limit(100)]
          : [
              where("status", "==", statusFilter),
              orderBy("submittedAt", "desc"),
              limit(100),
            ];

      const snap = await getDocs(query(collection(db, "jobs"), ...constraints));
      setJobs(snap.docs.map((d) => d.data() as JobDoc));
      setLoading(false);
    }
    load().catch(console.error);
  }, [statusFilter]);

  return (
    <div className="p-6 max-w-5xl">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-xl font-semibold text-nexus-text">Jobs</h1>
          <p className="mt-0.5 text-sm text-nexus-muted">
            {jobs.length} job{jobs.length !== 1 ? "s" : ""} shown
          </p>
        </div>
        <div className="flex gap-1">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => {
                setLoading(true);
                setStatusFilter(f.value);
              }}
              className={`rounded px-3 py-1.5 text-xs transition-colors ${
                statusFilter === f.value
                  ? "bg-nexus-accent/10 text-nexus-accent"
                  : "text-nexus-muted hover:text-nexus-text"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-10 rounded-lg bg-nexus-surface animate-pulse" />
          ))}
        </div>
      ) : jobs.length === 0 ? (
        <div className="rounded-lg border border-dashed border-nexus-border py-12 text-center">
          <p className="text-sm text-nexus-muted">No jobs found</p>
          <p className="text-xs text-nexus-muted/60 mt-1">
            Jobs appear here when submitted through an engine
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-nexus-border">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-nexus-border bg-nexus-surface/50">
                <Th>Job ID</Th>
                <Th>Engine</Th>
                <Th>Type</Th>
                <Th>Status</Th>
                <Th>Progress</Th>
                <Th>Submitted</Th>
                <Th>Result</Th>
              </tr>
            </thead>
            <tbody>
              {jobs.map((job) => (
                <JobRow key={job.id} job={job} />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function JobRow({ job }: { job: JobDoc }) {
  return (
    <tr className="border-b border-nexus-border/50 last:border-0 hover:bg-nexus-surface/40">
      <Td>
        <div>
          <span className="font-mono text-xs text-nexus-muted">
            {job.id.slice(0, 8)}…
          </span>
          {job.correlationId && (
            <span className="block font-mono text-xs text-nexus-muted/50">
              corr:{job.correlationId.slice(0, 6)}
            </span>
          )}
        </div>
      </Td>
      <Td>{job.engineId}</Td>
      <Td>{job.jobType}</Td>
      <Td>
        <StatusBadge status={job.status} size="sm" />
      </Td>
      <Td>
        {job.progress != null ? (
          <div className="flex items-center gap-2">
            <div className="h-1.5 w-16 overflow-hidden rounded-full bg-nexus-border">
              <div
                className="h-full bg-nexus-accent rounded-full"
                style={{ width: `${job.progress}%` }}
              />
            </div>
            <span className="text-xs text-nexus-muted">{job.progress}%</span>
          </div>
        ) : (
          <span className="text-nexus-muted">—</span>
        )}
      </Td>
      <Td>{new Date(job.submittedAt).toLocaleString()}</Td>
      <Td>
        {job.resultRef ? (
          <span className="text-nexus-accent text-xs truncate max-w-32 block" title={job.resultRef}>
            {job.resultRef}
          </span>
        ) : job.errorMessage ? (
          <span className="text-red-400 text-xs truncate max-w-32 block" title={job.errorMessage}>
            {job.errorMessage}
          </span>
        ) : (
          <span className="text-nexus-muted">—</span>
        )}
      </Td>
    </tr>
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
  return <td className="px-4 py-3 text-xs text-nexus-text">{children}</td>;
}
