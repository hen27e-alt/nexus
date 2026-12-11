import React, { useState } from 'react';
import { serverApi } from '../hooks/useServerApi';
import { usePreferences } from '../preferences/Preferences';

type JobType = 'download' | 'convert' | 'identify';

interface FormState {
  type: JobType;
  url: string;
  format: string;
  quality: string;
}

export function LeonidasJobs() {
  const { preferences } = usePreferences();
  const he = preferences.language === 'he';
  const [form, setForm] = useState<FormState>({ type: 'download', url: '', format: 'mp4', quality: 'best' });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const submit = async () => {
    if (!form.url.trim()) return;
    setSubmitting(true);
    setResult(null);
    try {
      const payload: Record<string, string> = { url: form.url };
      if (form.type === 'convert') { payload.format = form.format; payload.quality = form.quality; }
      await serverApi.jobs.submit({ engineId: 'leonidas', jobType: form.type, payload });
      setResult({ ok: true, message: he ? 'המשימה נשלחה בהצלחה' : 'Job submitted successfully' });
      setForm((f) => ({ ...f, url: '' }));
    } catch (e: any) {
      setResult({ ok: false, message: e.message ?? 'Error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={s.wrapper}>
      <header style={s.header}>
        <div style={s.eyebrow}>NEXUS / LEONIDAS</div>
        <h1 style={s.title}>{he ? 'שליחת משימה ל-LEONIDAS' : 'Submit LEONIDAS Job'}</h1>
        <p style={s.sub}>{he ? 'הורדה, המרה וזיהוי מדיה דרך LEONIDAS Engine' : 'Download, convert and identify media via LEONIDAS Engine'}</p>
      </header>

      <div style={s.card}>
        <div style={s.fieldGroup}>
          <label style={s.label}>{he ? 'סוג משימה' : 'Job type'}</label>
          <div style={s.pills}>
            {(['download', 'convert', 'identify'] as JobType[]).map((t) => (
              <button
                key={t}
                style={{ ...s.pill, ...(form.type === t ? s.pillActive : {}) }}
                onClick={() => setForm((f) => ({ ...f, type: t }))}
              >
                {t === 'download' ? (he ? 'הורדה' : 'Download') : t === 'convert' ? (he ? 'המרה' : 'Convert') : (he ? 'זיהוי מוסיקה' : 'Identify')}
              </button>
            ))}
          </div>
        </div>

        <div style={s.fieldGroup}>
          <label style={s.label}>{he ? 'כתובת URL' : 'URL'}</label>
          <input
            style={s.input}
            placeholder={he ? 'הכנס קישור YouTube, SoundCloud וכו׳' : 'Paste YouTube, SoundCloud URL…'}
            value={form.url}
            onChange={(e) => setForm((f) => ({ ...f, url: e.target.value }))}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
          />
        </div>

        {form.type === 'convert' && (
          <div style={{ ...s.fieldGroup, flexDirection: 'row', gap: 16 }}>
            <div style={s.fieldGroup}>
              <label style={s.label}>{he ? 'פורמט יעד' : 'Target format'}</label>
              <select style={s.select} value={form.format} onChange={(e) => setForm((f) => ({ ...f, format: e.target.value }))}>
                <option value="mp4">MP4</option>
                <option value="mp3">MP3</option>
                <option value="wav">WAV</option>
                <option value="webm">WebM</option>
                <option value="mkv">MKV</option>
              </select>
            </div>
            <div style={s.fieldGroup}>
              <label style={s.label}>{he ? 'איכות' : 'Quality'}</label>
              <select style={s.select} value={form.quality} onChange={(e) => setForm((f) => ({ ...f, quality: e.target.value }))}>
                <option value="best">{he ? 'הטובה ביותר' : 'Best'}</option>
                <option value="1080p">1080p</option>
                <option value="720p">720p</option>
                <option value="480p">480p</option>
                <option value="audio">{he ? 'שמע בלבד' : 'Audio only'}</option>
              </select>
            </div>
          </div>
        )}

        <button style={{ ...s.btn, ...(submitting ? s.btnDisabled : {}) }} onClick={submit} disabled={submitting || !form.url.trim()}>
          {submitting ? (he ? 'שולח…' : 'Submitting…') : (he ? 'שלח משימה' : 'Submit job')}
        </button>

        {result && (
          <div style={{ ...s.result, background: result.ok ? '#052e16' : '#1a0a0a', borderColor: result.ok ? '#166534' : '#3f1414', color: result.ok ? '#86efac' : '#fca5a5' }}>
            {result.ok ? '✓' : '✗'} {result.message}
          </div>
        )}
      </div>

      <div style={s.infoCard}>
        <div style={s.infoTitle}>{he ? 'יכולות LEONIDAS' : 'LEONIDAS Capabilities'}</div>
        <div style={s.infoGrid}>
          {[
            { icon: '↓', label: he ? 'הורדת וידאו/שמע' : 'Video/Audio download', desc: 'yt-dlp' },
            { icon: '⌁', label: he ? 'המרת פורמטים' : 'Format conversion', desc: 'FFmpeg' },
            { icon: '♪', label: he ? 'זיהוי מוסיקה' : 'Music identification', desc: 'AcoustID' },
            { icon: '◷', label: he ? 'עיבוד ברקע' : 'Background processing', desc: 'RQ + Redis' },
          ].map((item) => (
            <div key={item.label} style={s.infoItem}>
              <span style={s.infoIcon}>{item.icon}</span>
              <div>
                <div style={s.infoLabel}>{item.label}</div>
                <div style={s.infoDesc}>{item.desc}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  wrapper: { padding: '32px 40px', maxWidth: 700 },
  header: { marginBottom: 28 },
  eyebrow: { fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#4b5563', textTransform: 'uppercase', marginBottom: 4 },
  title: { fontSize: 24, fontWeight: 700, color: '#f9fafb', marginBottom: 6 },
  sub: { fontSize: 13, color: '#6b7280' },
  card: { background: '#0d1117', border: '1px solid #1f2937', borderRadius: 12, padding: 28, marginBottom: 20 },
  fieldGroup: { display: 'flex', flexDirection: 'column' as const, gap: 8, marginBottom: 20 },
  label: { fontSize: 12, fontWeight: 600, color: '#9ca3af', letterSpacing: '0.06em' },
  pills: { display: 'flex', gap: 8 },
  pill: { padding: '8px 18px', borderRadius: 100, border: '1px solid #1f2937', background: '#111827', color: '#6b7280', fontSize: 13, cursor: 'pointer' },
  pillActive: { background: 'rgba(6,182,212,0.12)', borderColor: 'rgba(6,182,212,0.4)', color: '#06b6d4' },
  input: { padding: '11px 14px', borderRadius: 8, border: '1px solid #1f2937', background: '#060a10', color: '#f9fafb', fontSize: 13, outline: 'none' },
  select: { padding: '10px 12px', borderRadius: 8, border: '1px solid #1f2937', background: '#060a10', color: '#f9fafb', fontSize: 13 },
  btn: { width: '100%', padding: '13px', borderRadius: 9, border: '1px solid rgba(6,182,212,0.4)', background: 'rgba(6,182,212,0.12)', color: '#06b6d4', fontSize: 13, fontWeight: 600, cursor: 'pointer' },
  btnDisabled: { opacity: 0.5, cursor: 'not-allowed' },
  result: { marginTop: 16, padding: '12px 16px', borderRadius: 8, border: '1px solid', fontSize: 13 },
  infoCard: { background: '#0d1117', border: '1px solid #1f2937', borderRadius: 12, padding: 24 },
  infoTitle: { fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: '#4b5563', textTransform: 'uppercase', marginBottom: 16 },
  infoGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 16 },
  infoItem: { display: 'flex', gap: 12, alignItems: 'flex-start' },
  infoIcon: { width: 32, height: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#111827', borderRadius: 8, fontSize: 16, flexShrink: 0 },
  infoLabel: { fontSize: 12, fontWeight: 600, color: '#d1d5db', marginBottom: 2 },
  infoDesc: { fontSize: 11, color: '#4b5563' },
};
