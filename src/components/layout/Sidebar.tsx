"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth/context";

const NAV_ITEMS = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: "⬛",
  },
  {
    href: "/engines",
    label: "Engines",
    icon: "⚙",
  },
  {
    href: "/jobs",
    label: "Jobs",
    icon: "▶",
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { nexusUser, signOut } = useAuth();

  return (
    <aside className="flex h-screen w-56 flex-col border-r border-nexus-border bg-nexus-surface">
      {/* Logo */}
      <div className="flex items-center gap-2 border-b border-nexus-border px-4 py-4">
        <div className="flex h-7 w-7 items-center justify-center rounded bg-nexus-accent text-black font-bold text-sm">
          N
        </div>
        <span className="text-sm font-semibold tracking-widest text-nexus-text">
          NEXUS
        </span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5 px-2 py-3">
        {NAV_ITEMS.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-2.5 rounded px-3 py-2 text-sm transition-colors ${
                isActive
                  ? "bg-nexus-accent/10 text-nexus-accent font-medium"
                  : "text-nexus-muted hover:bg-nexus-border/40 hover:text-nexus-text"
              }`}
            >
              <span className="text-xs">{item.icon}</span>
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* User footer */}
      <div className="border-t border-nexus-border p-3">
        <div className="mb-2 px-1">
          <p className="text-xs font-medium text-nexus-text truncate">
            {nexusUser?.email ?? "—"}
          </p>
          <p className="text-xs text-nexus-muted capitalize">
            {nexusUser?.role ?? "—"}
          </p>
        </div>
        <button
          onClick={signOut}
          className="w-full rounded px-3 py-1.5 text-left text-xs text-nexus-muted hover:bg-nexus-border/40 hover:text-nexus-text transition-colors"
        >
          Sign out
        </button>
      </div>
    </aside>
  );
}
