import React from 'react';

type Status = 'online' | 'offline' | 'degraded' | 'unconfigured' | 'planned' | 'active' | 'inactive' | string;

const STATUS_COLORS: Record<Status, string> = {
  online: '#22c55e',
  active: '#22c55e',
  degraded: '#f59e0b',
  offline: '#ef4444',
  unconfigured: '#6b7280',
  planned: '#6b7280',
  inactive: '#6b7280',
};

const STATUS_LABELS: Record<Status, string> = {
  online: 'Online',
  active: 'Active',
  degraded: 'Degraded',
  offline: 'Offline',
  unconfigured: 'Not configured',
  planned: 'Planned',
  inactive: 'Inactive',
};

export function StatusBadge({ status }: { status: Status }) {
  const color = STATUS_COLORS[status] ?? '#6b7280';
  const label = STATUS_LABELS[status] ?? status;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        fontSize: '12px',
        fontWeight: 500,
        color,
      }}
    >
      <span
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          backgroundColor: color,
          flexShrink: 0,
          boxShadow: status === 'online' || status === 'active'
            ? `0 0 6px ${color}88`
            : undefined,
        }}
      />
      {label}
    </span>
  );
}
