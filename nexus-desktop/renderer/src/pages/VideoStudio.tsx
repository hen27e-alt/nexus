import React, { useState, useEffect } from 'react';
import { serverApi } from '../hooks/useServerApi';

type TaskType = 'text_to_video' | 'text_to_image' | 'image_to_video' | 'image_animation' |
  'frame_interpolation' | 'story' | 'scene' | 'production';

interface EngineRoute { engine: string; reason: string; task: string }

const TASK_LABELS: Record<TaskType, string> = {
  text_to_video:      'טקסט לוידאו',
  text_to_image:      'טקסט לתמונה',
  image_to_video:     'תמונה לוידאו',
  image_animation:    'הנפשת תמונה',
  frame_interpolation:'החלקת וידאו',
  story:              'כתיבת סיפור',
  scene:              'כתיבת סצנה',
  production:         'הפקה מלאה',
};

const TASK_ICONS: Record<TaskType, string> = {
  text_to_video: '🎬', text_to_image: '🖼', image_to_video: '📽',
  image_animation: '✨', frame_interpolation: '🔀', story: '📝',
  scene: '🎭', production: '🎥',
};

const ENGINE_COLORS: Record<string, string> = {
  story: '#6366f1', image: '#10b981', video: '#f59e0b', production: '#ec4899',
};

const WORKFLOW_OPTIONS: Record<string, string[]> = {
  text_to_video:  ['video_wan22_5b', 'animatediff_txt2vid', 'ltxvideo_txt2vid'],
  text_to_image:  ['txt2img_sdxl', 'txt2img_sd15'],
  image_to_video: ['i2v_wan22_14b', 'video_wan22_5b'],
  image_animation:['animatediff_txt2vid'],
};

export function VideoStudio() {
  const [task, setTask] = useState<TaskType>('text_to_video');
  const [prompt, setPrompt] = useState('');
  const [workflow, setWorkflow] = useState('');
  const [quality, setQuality] = useState<'draft' | 'standard' | 'high'>('standard');
  const [width, setWidth] = useState(768);
  const [height, setHeight] = useState(432);
  const [frames, setFrames] = useState(49);
  const [submitting, setSubmitting] = useState(false);
  const [route, setRoute] = useState<EngineRoute | null>(null);
  const [jobs, setJobs] = useState<any[]>([]);
  const [routingTable, setRoutingTable] = useState<any>(null);
  const [error, setError] = useState('');

  const zulaBase = 'http://127.0.0.1:4100';

  useEffect(() => {
    // load routing table
    fetch(`${zulaBase}/api/v1/routing`).then(r => r.json()).then(setRoutingTable).catch(() => {});
    // load recent jobs
    fetch(`${zulaBase}/api/v1/jobs`).then(r => r.json()).then(d => setJobs(d.jobs || [])).catch(() => {});
  }, []);

  useEffect(() => {
    if (!task) return;
    fetch(`${zulaBase}/api/v1/routing/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ task }),
    }).then(r => r.json()).then(setRoute).catch(() => {});
    // reset workflow when task changes
    const wfs = WORKFLOW_OPTIONS[task];
    setWorkflow(wfs?.[0] ?? '');
  }, [task]);

  const submit = async () => {
    if (!prompt.trim()) { setError('נא להזין תיאור'); return; }
    setError('');
    setSubmitting(true);
    try {
      const input: Record<string, unknown> = { task, prompt, quality };
      if (workflow) input.workflow = workflow;
      if (['text_to_video', 'image_to_video', 'animatediff_txt2vid'].includes(task)) {
        input.width = width; input.height = height; input.frames = frames;
      }
      const res = await fetch(`${zulaBase}/api/v1/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ engine: route?.engine ?? 'video', input }),
      });
      const job = await res.json();
      setJobs(prev => [job, ...prev.slice(0, 19)]);
      setPrompt('');
    } catch (e: any) {
      setError(e.message || 'שגיאה בשליחה');
    } finally {
      setSubmitting(false);
    }
  };

  const refreshJobs = () => {
    fetch(`${zulaBase}/api/v1/jobs`).then(r => r.json()).then(d => setJobs(d.jobs || [])).catch(() => {});
  };

  const engineColor = route ? ENGINE_COLORS[route.engine] ?? '#888' : '#888';

  return (
    <div style={{ padding: '24px', direction: 'rtl', maxWidth: 900, margin: '0 auto' }}>
      <h2 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>🎬 אולפן הפקה — ZULA</h2>
      <p style={{ color: '#888', marginBottom: 24, fontSize: 13 }}>
        בסיסי → Groq (חינם) | תמונה/וידאו → ComfyUI
      </p>

      {/* Task selector */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 20 }}>
        {(Object.keys(TASK_LABELS) as TaskType[]).map(t => (
          <button key={t} onClick={() => setTask(t)} style={{
            padding: '8px 14px', borderRadius: 8, border: 'none', cursor: 'pointer',
            background: task === t ? '#6366f1' : '#1e1e2e',
            color: task === t ? '#fff' : '#aaa',
            fontSize: 13, fontWeight: task === t ? 600 : 400,
          }}>
            {TASK_ICONS[t]} {TASK_LABELS[t]}
          </button>
        ))}
      </div>

      {/* Engine routing badge */}
      {route && (
        <div style={{
          display: 'inline-flex', alignItems: 'center', gap: 8,
          padding: '6px 12px', borderRadius: 20,
          background: engineColor + '22', border: `1px solid ${engineColor}44`,
          marginBottom: 16, fontSize: 12,
        }}>
          <span style={{ width: 8, height: 8, borderRadius: '50%', background: engineColor, display: 'inline-block' }} />
          <span style={{ color: engineColor, fontWeight: 600 }}>→ {route.engine} engine</span>
          <span style={{ color: '#666' }}>{route.reason}</span>
        </div>
      )}

      {/* Prompt input */}
      <textarea
        placeholder={task === 'story' || task === 'scene' ? 'כתוב תיאור קצר...' : 'תאר את הסצנה: מיקום, תאורה, מהות...'}
        value={prompt}
        onChange={e => setPrompt(e.target.value)}
        rows={4}
        style={{
          width: '100%', borderRadius: 10, border: '1px solid #2a2a3e',
          background: '#0d0d1a', color: '#fff', padding: '12px 14px',
          fontSize: 14, resize: 'vertical', boxSizing: 'border-box',
          fontFamily: 'inherit', direction: 'rtl',
        }}
      />

      {/* Advanced options */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginTop: 12 }}>
        {/* Workflow */}
        {WORKFLOW_OPTIONS[task]?.length > 0 && (
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span style={{ color: '#888' }}>Workflow</span>
            <select value={workflow} onChange={e => setWorkflow(e.target.value)} style={selectStyle}>
              {WORKFLOW_OPTIONS[task].map(w => <option key={w} value={w}>{w}</option>)}
            </select>
          </label>
        )}
        {/* Quality */}
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          <span style={{ color: '#888' }}>איכות</span>
          <select value={quality} onChange={e => setQuality(e.target.value as any)} style={selectStyle}>
            <option value="draft">מהיר (draft)</option>
            <option value="standard">רגיל (standard)</option>
            <option value="high">גבוה (high)</option>
          </select>
        </label>
        {/* Video dimensions */}
        {['text_to_video', 'image_to_video', 'image_animation'].includes(task) && (<>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span style={{ color: '#888' }}>רוחב</span>
            <select value={width} onChange={e => setWidth(+e.target.value)} style={selectStyle}>
              {[512, 640, 768, 1024, 1280].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span style={{ color: '#888' }}>גובה</span>
            <select value={height} onChange={e => setHeight(+e.target.value)} style={selectStyle}>
              {[288, 320, 432, 512, 576, 720].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            <span style={{ color: '#888' }}>פריימים</span>
            <select value={frames} onChange={e => setFrames(+e.target.value)} style={selectStyle}>
              {[25, 33, 49, 65, 81, 97].map(v => <option key={v} value={v}>{v}</option>)}
            </select>
          </label>
        </>)}
      </div>

      {error && <div style={{ color: '#f87171', marginTop: 10, fontSize: 13 }}>{error}</div>}

      <button
        onClick={submit}
        disabled={submitting || !prompt.trim()}
        style={{
          marginTop: 16, padding: '12px 32px', borderRadius: 10,
          background: submitting ? '#333' : '#6366f1',
          color: '#fff', border: 'none', cursor: submitting ? 'not-allowed' : 'pointer',
          fontSize: 15, fontWeight: 600,
        }}
      >
        {submitting ? '⏳ שולח...' : '▶ צור עכשיו'}
      </button>

      {/* Jobs list */}
      <div style={{ marginTop: 32 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <h3 style={{ fontSize: 16, fontWeight: 600 }}>משימות אחרונות</h3>
          <button onClick={refreshJobs} style={{ background: 'none', border: 'none', color: '#6366f1', cursor: 'pointer', fontSize: 13 }}>
            ↺ רענן
          </button>
        </div>
        {jobs.length === 0 ? (
          <div style={{ color: '#555', fontSize: 13, textAlign: 'center', padding: 24 }}>אין משימות עדיין</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {jobs.slice(0, 10).map(job => (
              <div key={job.id} style={{
                background: '#0d0d1a', border: '1px solid #1e1e2e',
                borderRadius: 10, padding: '12px 16px',
                display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              }}>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#ccc' }}>
                    {job.input?.task ?? job.engine} — {job.input?.prompt?.slice(0, 60) ?? ''}
                  </div>
                  <div style={{ fontSize: 11, color: '#555', marginTop: 2 }}>
                    {new Date(job.created_at).toLocaleString('he-IL')}
                  </div>
                </div>
                <StatusBadge status={job.status} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Routing reference */}
      {routingTable && (
        <details style={{ marginTop: 32 }}>
          <summary style={{ cursor: 'pointer', color: '#666', fontSize: 13 }}>📋 טבלת ניתוב</summary>
          <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {Object.entries(routingTable.routing ?? {}).map(([engine, info]: any) => (
              <div key={engine} style={{ background: '#0d0d1a', borderRadius: 8, padding: '10px 14px', fontSize: 12 }}>
                <div style={{ color: ENGINE_COLORS[engine] ?? '#fff', fontWeight: 600, marginBottom: 4 }}>
                  {engine} engine — {info.provider}
                </div>
                <div style={{ color: '#666' }}>{info.tasks?.join(', ')}</div>
                {info.note && <div style={{ color: '#f59e0b', marginTop: 2 }}>⚠ {info.note}</div>}
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    pending: '#f59e0b', running: '#6366f1', done: '#10b981', failed: '#ef4444',
  };
  return (
    <span style={{
      padding: '4px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
      background: (colors[status] ?? '#888') + '22',
      color: colors[status] ?? '#888',
    }}>
      {status === 'pending' ? '⏳' : status === 'running' ? '⚙' : status === 'done' ? '✓' : '✗'} {status}
    </span>
  );
}

const selectStyle: React.CSSProperties = {
  background: '#0d0d1a', color: '#ccc', border: '1px solid #2a2a3e',
  borderRadius: 6, padding: '6px 10px', fontSize: 12,
};
