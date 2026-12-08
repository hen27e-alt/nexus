import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  Timestamp,
} from "firebase/firestore";
import { getClientDb } from "@/lib/firebase/client";
import type {
  EngineRegistration,
  EngineRegistrationDoc,
  EngineStatus,
} from "@/types/engine";

const ENGINES_COLLECTION = "engines";

function docToEngine(id: string, data: EngineRegistrationDoc): EngineRegistration {
  return {
    ...data,
    id,
    lastHealthCheck: data.lastHealthCheck ? new Date(data.lastHealthCheck) : null,
    createdAt: new Date(data.createdAt),
    updatedAt: new Date(data.updatedAt),
  };
}

export async function getAllEngines(): Promise<EngineRegistration[]> {
  const db = getClientDb();
  const snap = await getDocs(
    query(collection(db, ENGINES_COLLECTION), orderBy("name", "asc"))
  );
  return snap.docs.map((d) => docToEngine(d.id, d.data() as EngineRegistrationDoc));
}

export async function getEngine(id: string): Promise<EngineRegistration | null> {
  const db = getClientDb();
  const snap = await getDoc(doc(db, ENGINES_COLLECTION, id));
  if (!snap.exists()) return null;
  return docToEngine(snap.id, snap.data() as EngineRegistrationDoc);
}

export async function getActiveEngines(): Promise<EngineRegistration[]> {
  const db = getClientDb();
  const snap = await getDocs(
    query(
      collection(db, ENGINES_COLLECTION),
      where("integrationStatus", "!=", "planned"),
      orderBy("integrationStatus"),
      orderBy("name")
    )
  );
  return snap.docs.map((d) => docToEngine(d.id, d.data() as EngineRegistrationDoc));
}

export async function registerEngine(
  engine: Omit<EngineRegistration, "id" | "createdAt" | "updatedAt">
): Promise<string> {
  const db = getClientDb();
  const id = engine.name.toLowerCase().replace(/[^a-z0-9]/g, "-");
  const now = new Date().toISOString();

  const docData: EngineRegistrationDoc = {
    ...engine,
    id,
    lastHealthCheck: engine.lastHealthCheck?.toISOString() ?? null,
    createdAt: now,
    updatedAt: now,
  };

  await setDoc(doc(db, ENGINES_COLLECTION, id), docData);
  return id;
}

export async function updateEngineStatus(
  engineId: string,
  status: EngineStatus,
  healthCheckResult?: {
    success: boolean;
    latencyMs: number;
  }
): Promise<void> {
  const db = getClientDb();
  const updates: Partial<EngineRegistrationDoc> = {
    operationalStatus: status,
    updatedAt: new Date().toISOString(),
  };

  if (healthCheckResult !== undefined) {
    updates.lastHealthCheck = new Date().toISOString();
    updates.lastHealthCheckSuccess = healthCheckResult.success;
    updates.healthCheckLatencyMs = healthCheckResult.latencyMs;
  }

  await updateDoc(doc(db, ENGINES_COLLECTION, engineId), updates);
}

export async function deleteEngine(engineId: string): Promise<void> {
  const db = getClientDb();
  await deleteDoc(doc(db, ENGINES_COLLECTION, engineId));
}
