import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { createLeonidasAdapter, LEONIDAS_ENGINE_ID } from "@/lib/engines/adapters/leonidas";
import { StandardEngineAdapter } from "@/lib/engines/adapter";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: engineId } = await params;

  // Verify authentication
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const auth = getAdminAuth();
    await auth.verifyIdToken(authHeader.slice(7));
  } catch {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  const db = getAdminDb();
  const engineSnap = await db.collection("engines").doc(engineId).get();
  if (!engineSnap.exists) {
    return NextResponse.json({ error: "Engine not found" }, { status: 404 });
  }

  const engineData = engineSnap.data() as {
    apiBaseUrl?: string;
    integrationStatus?: string;
    capabilities?: unknown[];
  };

  if (engineData.integrationStatus === "planned" || !engineData.apiBaseUrl) {
    return NextResponse.json({
      engineId,
      source: "registry",
      capabilities: engineData.capabilities ?? [],
      message: "Engine is planned — returning registry capabilities only",
    });
  }

  try {
    const adapter =
      engineId === LEONIDAS_ENGINE_ID
        ? createLeonidasAdapter(engineData.apiBaseUrl)
        : new StandardEngineAdapter({
            engineId,
            baseUrl: engineData.apiBaseUrl,
            authToken: process.env[`NEXUS_ENGINE_SECRET_${engineId.toUpperCase()}`],
          });

    const caps = await adapter.getCapabilities();
    return NextResponse.json({ ...caps, source: "live" });
  } catch (err) {
    return NextResponse.json(
      {
        error: "Failed to reach engine",
        message: err instanceof Error ? err.message : String(err),
        source: "error",
      },
      { status: 502 }
    );
  }
}
