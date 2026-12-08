import type { EngineStatus, IntegrationStatus } from "@/types/engine";
import type { JobStatus } from "@/types/job";

type AnyStatus = EngineStatus | IntegrationStatus | JobStatus;

const STATUS_STYLES: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  online:        { bg: "bg-green-900/30",  text: "text-green-400",  dot: "bg-green-400",  label: "Online" },
  offline:       { bg: "bg-red-900/30",    text: "text-red-400",    dot: "bg-red-400",    label: "Offline" },
  degraded:      { bg: "bg-yellow-900/30", text: "text-yellow-400", dot: "bg-yellow-400", label: "Degraded" },
  starting:      { bg: "bg-blue-900/30",   text: "text-blue-400",   dot: "bg-blue-400",   label: "Starting" },
  stopped:       { bg: "bg-gray-800/50",   text: "text-gray-400",   dot: "bg-gray-400",   label: "Stopped" },
  unknown:       { bg: "bg-gray-800/50",   text: "text-gray-500",   dot: "bg-gray-500",   label: "Unknown" },
  unconfigured:  { bg: "bg-gray-800/50",   text: "text-gray-500",   dot: "bg-gray-500",   label: "Unconfigured" },
  active:        { bg: "bg-green-900/30",  text: "text-green-400",  dot: "bg-green-400",  label: "Active" },
  inactive:      { bg: "bg-gray-800/50",   text: "text-gray-400",   dot: "bg-gray-400",   label: "Inactive" },
  planned:       { bg: "bg-purple-900/30", text: "text-purple-400", dot: "bg-purple-400", label: "Planned" },
  deprecated:    { bg: "bg-orange-900/30", text: "text-orange-400", dot: "bg-orange-400", label: "Deprecated" },
  pending:       { bg: "bg-blue-900/30",   text: "text-blue-400",   dot: "bg-blue-400",   label: "Pending" },
  queued:        { bg: "bg-cyan-900/30",   text: "text-cyan-400",   dot: "bg-cyan-400",   label: "Queued" },
  running:       { bg: "bg-yellow-900/30", text: "text-yellow-400", dot: "bg-yellow-400", label: "Running" },
  completed:     { bg: "bg-green-900/30",  text: "text-green-400",  dot: "bg-green-400",  label: "Completed" },
  failed:        { bg: "bg-red-900/30",    text: "text-red-400",    dot: "bg-red-400",    label: "Failed" },
  cancelled:     { bg: "bg-gray-800/50",   text: "text-gray-400",   dot: "bg-gray-400",   label: "Cancelled" },
};

interface StatusBadgeProps {
  status: AnyStatus;
  showDot?: boolean;
  size?: "sm" | "md";
}

export function StatusBadge({ status, showDot = true, size = "md" }: StatusBadgeProps) {
  const style = STATUS_STYLES[status] ?? STATUS_STYLES.unknown;
  const textSize = size === "sm" ? "text-xs" : "text-xs";
  const padding = size === "sm" ? "px-1.5 py-0.5" : "px-2 py-1";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md font-medium ${textSize} ${padding} ${style.bg} ${style.text}`}
    >
      {showDot && (
        <span
          className={`h-1.5 w-1.5 rounded-full ${style.dot} ${
            status === "online" || status === "running"
              ? "animate-pulse"
              : ""
          }`}
        />
      )}
      {style.label}
    </span>
  );
}
