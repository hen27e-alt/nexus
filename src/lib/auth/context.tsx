"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { doc, getDoc } from "firebase/firestore";
import { getClientAuth, getClientDb } from "@/lib/firebase/client";
import type { NexusUser, NexusUserDoc } from "@/types/user";

interface AuthContextValue {
  user: User | null;
  nexusUser: NexusUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [nexusUser, setNexusUser] = useState<NexusUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getClientAuth();
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);

      if (firebaseUser) {
        // Fetch NEXUS user profile
        const db = getClientDb();
        const snap = await getDoc(doc(db, "users", firebaseUser.uid));
        if (snap.exists()) {
          const data = snap.data() as NexusUserDoc;
          setNexusUser({
            ...data,
            createdAt: new Date(data.createdAt),
            lastLoginAt: data.lastLoginAt ? new Date(data.lastLoginAt) : null,
          });
        } else {
          // First-time user — treat as admin if no users exist yet
          setNexusUser(null);
        }
      } else {
        setNexusUser(null);
      }

      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  async function signIn(email: string, password: string) {
    const auth = getClientAuth();
    await signInWithEmailAndPassword(auth, email, password);
  }

  async function signOut() {
    const auth = getClientAuth();
    await firebaseSignOut(auth);
  }

  return (
    <AuthContext.Provider value={{ user, nexusUser, loading, signIn, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
