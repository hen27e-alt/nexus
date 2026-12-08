#!/usr/bin/env tsx
/**
 * Seed script: imports engine definitions into Firestore.
 * Run once after setting up Firebase credentials.
 *
 * Usage:
 *   FIREBASE_PROJECT_ID=nexus-2f4bc \
 *   FIREBASE_CLIENT_EMAIL=... \
 *   FIREBASE_PRIVATE_KEY=... \
 *   npx tsx scripts/seed-engines.ts
 */

import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import engines from "../data/seed/engines.json";

initializeApp({
  credential: cert({
    projectId: process.env.FIREBASE_PROJECT_ID ?? "nexus-2f4bc",
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL!,
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"),
  }),
});

const db = getFirestore();

async function seed() {
  console.log(`Seeding ${engines.length} engines…`);
  for (const engine of engines) {
    await db.collection("engines").doc(engine.id).set(engine, { merge: true });
    console.log(`  ✓ ${engine.name} (${engine.id})`);
  }
  console.log("Done.");
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
