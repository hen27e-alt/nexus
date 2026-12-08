import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/lib/auth/context";

export const metadata: Metadata = {
  title: {
    template: "%s — NEXUS",
    default: "NEXUS",
  },
  description: "NEXUS — Central Operations Platform",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="bg-nexus-bg text-nexus-text antialiased">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
