import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";
import { syncJobStatus } from "@/lib/jobs/tracker";
import type { JobDoc } from "@/types/job";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; jobId: string }> }
) {
  const { id: engineId, jobId } = await params;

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
  const jobSnap = await db.collection("jobs").doc(jobId).get();
  if (!jobSnap.exists) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  const job = jobSnap.data() as JobDoc;
  if (job.engineId !== engineId) {
    return NextResponse.json({ error: "Job does not belong to this engine" }, { status: 404 });
  }

  // If job is active, sync status from engine
  if (["pending", "queued", "running"].includes(job.status)) {
    const updatedStatus = await syncJobStatus(jobId).catch(() => job.status);
    const updated = await db.collection("jobs").doc(jobId).get();
    return NextResponse.json(updated.data());
  }

  return NextResponse.json(job);
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; jobId: string }> }
) {
  const { id: engineId, jobId } = await params;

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
  await db.collection("jobs").doc(jobId).update({
    status: "cancelled",
    cancelledAt: new Date().toISOString(),
  });

  return NextResponse.json({ success: true, jobId, status: "cancelled" });
}
