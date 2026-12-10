import { NextRequest, NextResponse } from "next/server";
import { getAdminAuth } from "@/lib/firebase/admin";
import { createJob, submitToEngine } from "@/lib/jobs/tracker";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: engineId } = await params;

  // Verify authentication
  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let uid: string;
  try {
    const auth = getAdminAuth();
    const decoded = await auth.verifyIdToken(authHeader.slice(7));
    uid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  let body: { jobType?: string; payload?: Record<string, unknown>; priority?: string };
  try {
    body = await req.json() as typeof body;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!body.jobType) {
    return NextResponse.json({ error: "jobType is required" }, { status: 400 });
  }

  // Create job record
  const job = await createJob({
    engineId,
    jobType: body.jobType,
    payload: body.payload ?? {},
    requestedBy: uid,
    priority: (body.priority as "low" | "normal" | "high") ?? "normal",
  });

  // Submit to engine asynchronously
  submitToEngine(job.id).catch((err) =>
    console.error(`Failed to submit job ${job.id} to engine:`, err)
  );

  return NextResponse.json(
    {
      nexusJobId: job.id,
      engineId,
      status: job.status,
      correlationId: job.correlationId,
      submittedAt: job.submittedAt.toISOString(),
    },
    { status: 202 }
  );
}
