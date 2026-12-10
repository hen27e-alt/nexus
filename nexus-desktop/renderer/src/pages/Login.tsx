import React, { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { DEV_MODE } from '../firebase';
import { usePreferences } from '../preferences/Preferences';

export function Login() {
  const { login, error } = useAuth();
  const { preferences } = usePreferences();
  const he = preferences.language === 'he';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try { await login(email, password); }
    catch { /* Auth context owns the visible error. */ }
    finally { setLoading(false); }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-brand">
          <div className="brand-mark login-mark">N</div>
          <div className="login-wordmark">NEXUS</div>
          <div className="login-caption">OPERATING ENVIRONMENT</div>
        </div>
        <div className="login-intro">
          <h1>{he ? 'ברוך הבא' : 'Welcome back'}</h1>
          <p>{he ? 'התחבר לסביבת העבודה שלך.' : 'Sign in to your workspace.'}</p>
        </div>
        {DEV_MODE && <div className="dev-banner">{he ? 'מצב פיתוח — התחברות כמנהל זמינה' : 'DEV MODE — admin sign-in is enabled'}</div>}
        <form onSubmit={handleSubmit} className="login-form">
          {!DEV_MODE && <>
            <label>{he ? 'כתובת דוא״ל' : 'Email address'}</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" autoFocus />
            <label>{he ? 'סיסמה' : 'Password'}</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
          </>}
          {error && <div className="login-error">{error}</div>}
          <button type="submit" disabled={loading}>{loading ? (he ? 'מתחבר…' : 'Signing in…') : (he ? 'כניסה למערכת' : 'Sign in')}</button>
        </form>
        <div className="login-foot">{he ? 'סביבת עבודה מאובטחת' : 'Secure workspace'} <span>•</span> NEXUS 0.1.0</div>
      </div>
    </div>
  );
}
