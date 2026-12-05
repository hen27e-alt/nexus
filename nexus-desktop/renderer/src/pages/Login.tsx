import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { DEV_MODE } from '../firebase';

export function Login() {
  const { login, error } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await login(email, password);
    } catch {
      // error shown via context
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={styles.wrapper}>
      <div style={styles.card}>
        <div style={styles.logo}>
          <span style={styles.logoText}>NEXUS</span>
          <span style={styles.logoSub}>Platform</span>
        </div>

        {DEV_MODE && (
          <div style={styles.devBanner}>
            DEV MODE — click Sign In to auto-login as admin
          </div>
        )}

        <form onSubmit={handleSubmit} style={styles.form}>
          {!DEV_MODE && (
            <>
              <label style={styles.label}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                style={styles.input}
                required
                autoFocus
              />
              <label style={styles.label}>Password</label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                style={styles.input}
                required
              />
            </>
          )}

          {error && <div style={styles.errorMsg}>{error}</div>}

          <button type="submit" disabled={loading} style={styles.button}>
            {loading ? 'Signing in…' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100vh',
    background: '#0a0f1e',
  },
  card: {
    background: '#111827',
    border: '1px solid #1f2937',
    borderRadius: 10,
    padding: '36px 40px',
    width: 340,
    boxShadow: '0 20px 60px rgba(0,0,0,.5)',
  },
  logo: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    marginBottom: 28,
  },
  logoText: {
    fontSize: 28,
    fontWeight: 700,
    letterSpacing: '0.15em',
    color: '#06b6d4',
  },
  logoSub: {
    fontSize: 11,
    letterSpacing: '0.3em',
    color: '#6b7280',
    textTransform: 'uppercase',
    marginTop: 2,
  },
  devBanner: {
    background: '#1c2d1c',
    border: '1px solid #2d4a2d',
    borderRadius: 6,
    padding: '8px 12px',
    fontSize: 12,
    color: '#86efac',
    marginBottom: 20,
    textAlign: 'center',
  },
  form: {
    display: 'flex',
    flexDirection: 'column',
    gap: 10,
  },
  label: {
    fontSize: 12,
    color: '#9ca3af',
    marginBottom: 2,
  },
  input: {
    background: '#0a0f1e',
    border: '1px solid #374151',
    borderRadius: 6,
    padding: '9px 12px',
    color: '#f3f4f6',
    fontSize: 14,
    outline: 'none',
  },
  errorMsg: {
    background: '#1f0c0c',
    border: '1px solid #7f1d1d',
    borderRadius: 6,
    padding: '8px 12px',
    fontSize: 12,
    color: '#fca5a5',
  },
  button: {
    background: '#06b6d4',
    color: '#fff',
    border: 'none',
    borderRadius: 6,
    padding: '10px 0',
    fontSize: 14,
    fontWeight: 600,
    cursor: 'pointer',
    marginTop: 6,
    letterSpacing: '0.03em',
  },
};
