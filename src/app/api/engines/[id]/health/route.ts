import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { checkEngineHealth, persistHealthCheck } from "@/lib/engines/health";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: engineId } = await params;
  return getLatestHealthCheck(engineId);
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: engineId } = await params;

  // Verify caller is authenticated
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

  // Look up engine
  const db = getAdminDb();
  const engineSnap = await db.collection("engines").doc(engineId).get();
  if (!engineSnap.exists) {
    return NextResponse.json({ error: "Engine not found" }, { status: 404 });
  }

  const engineData = engineSnap.data() as { apiBaseUrl?: string; integrationStatus?: string };

  if (engineData.integrationStatus === "planned" || !engineData.apiBaseUrl) {
    return NextResponse.json(
      {
        engineId,
        status: "unconfigured",
        message: "Engine is in planned state — no API URL configured",
        checkedAt: new Date().toISOString(),
      },
      { status: 200 }
    );
  }

  const result = await checkEngineHealth({
    id: engineId,
    apiBaseUrl: engineData.apiBaseUrl,
  });

  // Persist asynchronously (don't block the response)
  persistHealthCheck(result).catch((err) =>
    console.error("Failed to persist health check:", err)
  );

  return NextResponse.json({
    engineId: result.engineId,
    status: result.status,
    latencyMs: result.latencyMs,
    version: result.version,
    checkedAt: result.checkedAt.toISOString(),
    error: result.error,
  });
}

async function getLatestHealthCheck(engineId: string) {
  const db = getAdminDb();
  const snap = await db
    .collection("healthChecks")
    .where("engineId", "==", engineId)
    .orderBy("checkedAt", "desc")
    .limit(1)
    .get();

  if (snap.empty) {
    return NextResponse.json({ engineId, records: [] });
  }

  return NextResponse.json({
    engineId,
    latest: snap.docs[0].data(),
  });
}
