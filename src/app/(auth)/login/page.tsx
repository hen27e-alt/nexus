"use client";

import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/context";

export default function LoginPage() {
  const { signIn } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirect = searchParams.get("redirect") ?? "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await signIn(email, password);
      // Set a session cookie so middleware can protect routes
      document.cookie = `nexus-auth-token=1; path=/; SameSite=Strict`;
      router.push(redirect);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message.replace("Firebase: ", "").replace(/ \(auth\/.*\)/, "")
          : "Sign in failed"
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-nexus-bg px-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="mb-8 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-nexus-accent text-black font-bold text-lg">
            N
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-widest text-nexus-text">
              NEXUS
            </h1>
            <p className="text-xs text-nexus-muted">Central Operations Platform</p>
          </div>
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          className="space-y-4 rounded-lg border border-nexus-border bg-nexus-surface p-6"
        >
          <div>
            <label
              htmlFor="email"
              className="block text-xs font-medium text-nexus-muted mb-1.5"
            >
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded bg-nexus-bg border border-nexus-border px-3 py-2 text-sm text-nexus-text placeholder-nexus-muted focus:border-nexus-accent focus:outline-none transition-colors"
              placeholder="operator@nexus.local"
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="block text-xs font-medium text-nexus-muted mb-1.5"
            >
              Password
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded bg-nexus-bg border border-nexus-border px-3 py-2 text-sm text-nexus-text placeholder-nexus-muted focus:border-nexus-accent focus:outline-none transition-colors"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-900/20 rounded px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded bg-nexus-accent px-4 py-2 text-sm font-medium text-black hover:bg-nexus-accent-dark disabled:opacity-60 transition-colors"
          >
            {loading ? "Signing in…" : "Sign in"}
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-nexus-muted">
          NEXUS v0.1 — Restricted access
        </p>
      </div>
    </div>
  );
}
