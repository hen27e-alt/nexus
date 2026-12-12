import { useState, useEffect, useCallback } from 'react';

const ZULA = 'http://127.0.0.1:4100';
const API_SECRET = 'Zula@Nexus#2026!';

interface FilmProject { id: string; title: string; genre: string; logline: string; status: string; language: string; created_at: string; }
interface FilmCharacter { id: string; name: string; role: string; description: string; appearance: string; }
interface Scene { id: string; act_number: number; scene_number: number; location: string; interior_exterior: string; time_of_day: string; action: string; }
interface Frame { id: string; shot_number: number; camera_angle: string; camera_movement: string; description: string; image_url?: string; comfy_prompt?: string; }

type View = 'projects' | 'screenplay' | 'characters' | 'storyboard' | 'agents';

const GENRE_LABELS: Record<string, string> = {
  drama: 'דרמה', comedy: 'קומדיה', thriller: 'מתח', horror: 'אימה',
  romance: 'רומן', action: 'אקשן', sci_fi: 'מדע בדיוני', fantasy: 'פנטזיה',
  documentary: 'דוקומנטרי', animation: 'אנימציה', musical: 'מוזיקלי', mystery: 'מסתורין', adventure: 'הרפתקה',
};

const STATUS_HE: Record<string, string> = {
  concept: 'קונספט', development: 'פיתוח', pre_production: 'טרום-הפקה',
  production: 'הפקה', post_production: 'פוסט', completed: 'הושלם', archived: 'ארכיון',
};

const CAMERA_ANGLE_HE: Record<string, string> = {
  extreme_wide: 'רחב קיצוני', wide: 'רחב', medium: 'בינוני', close_up: 'קרוב', extreme_close_up: 'קרוב קיצוני',
  overhead: 'מלמעלה', low_angle: 'מלמטה', high_angle: 'מלמעלה', dutch_angle: 'הטיה', pov: 'נקודת מבט',
};

function zulaFetch(path: string, options?: RequestInit) {
  return fetch(`${ZULA}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${API_SECRET}`, ...(options?.headers ?? {}) },
  });
}

export function FilmStudio() {
  const [view, setView] = useState<View>('projects');
  const [projects, setProjects] = useState<FilmProject[]>([]);
  const [selectedProject, setSelectedProject] = useState<FilmProject | null>(null);
  const [characters, setCharacters] = useState<FilmCharacter[]>([]);
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [agentStatus, setAgentStatus] = useState<{ groq_configured: boolean; agents: { id: string; name: string; status: string }[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // New project form
  const [newTitle, setNewTitle] = useState('');
  const [newGenre, setNewGenre] = useState('drama');
  const [newLogline, setNewLogline] = useState('');

  // Agent form
  const [agentConcept, setAgentConcept] = useState('');
  const [agentDuration, setAgentDuration] = useState(10);
  const [agentRunning, setAgentRunning] = useState('');

  const toast = (msg: string, isErr = false) => {
    if (isErr) setError(msg); else setSuccess(msg);
    setTimeout(() => { setError(null); setSuccess(null); }, 4000);
  };

  const loadProjects = useCallback(async () => {
    try {
      const r = await zulaFetch('/api/v1/film/projects');
      if (r.ok) setProjects((await r.json()).projects ?? []);
    } catch { toast('לא ניתן להתחבר ל-ZULA. ודא שהשרת רץ על פורט 4100', true); }
  }, []);

  const loadProjectData = useCallback(async (p: FilmProject) => {
    setLoading(true);
    try {
      const [cr, sr, fr] = await Promise.all([
        zulaFetch(`/api/v1/film/projects/${p.id}/characters`),
        zulaFetch(`/api/v1/film/projects/${p.id}/scenes`),
        zulaFetch(`/api/v1/film/projects/${p.id}/storyboard`),
      ]);
      if (cr.ok) setCharacters((await cr.json()).characters ?? []);
      if (sr.ok) setScenes((await sr.json()).scenes ?? []);
      if (fr.ok) setFrames((await fr.json()).frames ?? []);
    } catch { toast('שגיאה בטעינת הפרויקט', true); }
    setLoading(false);
  }, []);

  useEffect(() => { loadProjects(); }, [loadProjects]);

  useEffect(() => {
    if (view === 'agents') {
      zulaFetch('/api/v1/agents/status').then(r => r.ok ? r.json() : null).then(d => { if (d) setAgentStatus(d); }).catch(() => {});
    }
  }, [view]);

  const selectProject = (p: FilmProject) => { setSelectedProject(p); loadProjectData(p); setView('screenplay'); };

  const createProject = async () => {
    if (!newTitle || !newLogline) return toast('נדרש כותרת ולוגליין', true);
    setLoading(true);
    try {
      const r = await zulaFetch('/api/v1/film/projects', { method: 'POST', body: JSON.stringify({ title: newTitle, genre: newGenre, logline: newLogline }) });
      if (r.ok) { const p = await r.json(); toast(`פרויקט "${p.title}" נוצר`); setNewTitle(''); setNewLogline(''); loadProjects(); }
      else toast('שגיאה ביצירת פרויקט', true);
    } catch { toast('שגיאת רשת', true); }
    setLoading(false);
  };

  const runAgent = async (agentName: string) => {
    if (!selectedProject) return toast('בחר פרויקט תחילה', true);
    if (!agentConcept && agentName === 'screenplay') return toast('נדרש תיאור קונספט', true);
    setAgentRunning(agentName);
    try {
      let url = '', body = {};
      if (agentName === 'screenplay') {
        url = '/api/v1/agents/screenplay';
        body = { project_id: selectedProject.id, concept: agentConcept, genre: selectedProject.genre, target_duration_min: agentDuration, language: 'he' };
      } else if (agentName === 'characters') {
        const synopsis = scenes.map(s => s.action).join('. ');
        url = '/api/v1/agents/characters';
        body = { project_id: selectedProject.id, screenplay_summary: synopsis || selectedProject.logline, genre: selectedProject.genre };
      } else if (agentName === 'storyboard-all') {
        url = '/api/v1/agents/pipeline/storyboard-all';
        body = { project_id: selectedProject.id, style: 'cinematic' };
      }
      const r = await zulaFetch(url, { method: 'POST', body: JSON.stringify(body) });
      const data = await r.json();
      if (r.ok) {
        toast(`הסוכן סיים. ${data.tokens_used ? `${data.tokens_used} tokens` : ''}`);
        loadProjectData(selectedProject);
      } else toast(data.error ?? 'שגיאת סוכן', true);
    } catch (e) { toast((e as Error).message, true); }
    setAgentRunning('');
  };

  // ---- Render -------------------------------------------------------
  return (
    <div style={{ display: 'flex', height: '100%', background: '#0a0a0f', color: '#e8e0d0', fontFamily: 'system-ui, sans-serif', direction: 'rtl' }}>

      {/* Sidebar */}
      <div style={{ width: 220, background: '#111118', borderLeft: '1px solid #222', display: 'flex', flexDirection: 'column', padding: '16px 0' }}>
        <div style={{ padding: '0 16px 20px', fontSize: 20, fontWeight: 700, color: '#d4af37', letterSpacing: 1 }}>
          🎬 ZULA STUDIO
        </div>
        {(['projects', 'screenplay', 'characters', 'storyboard', 'agents'] as View[]).map(v => {
          const labels: Record<View, string> = { projects: '📁 פרויקטים', screenplay: '📝 תסריט', characters: '🎭 דמויות', storyboard: '🎞️ סטוריבורד', agents: '🤖 סוכנים' };
          return (
            <button key={v} onClick={() => setView(v)}
              style={{ background: view === v ? '#1a1a28' : 'transparent', border: 'none', color: view === v ? '#d4af37' : '#888', padding: '10px 16px', textAlign: 'right', cursor: 'pointer', fontSize: 14, fontWeight: view === v ? 600 : 400, borderRight: view === v ? '3px solid #d4af37' : '3px solid transparent' }}>
              {labels[v]}
            </button>
          );
        })}

        {selectedProject && (
          <div style={{ marginTop: 'auto', padding: '12px 16px', borderTop: '1px solid #222', fontSize: 12, color: '#666' }}>
            <div style={{ color: '#aaa', marginBottom: 4, fontWeight: 600 }}>פרויקט פעיל</div>
            <div style={{ color: '#d4af37' }}>{selectedProject.title}</div>
            <div>{GENRE_LABELS[selectedProject.genre] ?? selectedProject.genre}</div>
          </div>
        )}
      </div>

      {/* Main */}
      <div style={{ flex: 1, overflow: 'auto', padding: 24 }}>

        {/* Toast */}
        {(error || success) && (
          <div style={{ padding: '10px 16px', borderRadius: 6, marginBottom: 16, background: error ? '#2a0a0a' : '#0a2a1a', border: `1px solid ${error ? '#c0392b' : '#27ae60'}`, color: error ? '#e74c3c' : '#2ecc71', fontSize: 14 }}>
            {error ?? success}
          </div>
        )}

        {/* PROJECTS VIEW */}
        {view === 'projects' && (
          <div>
            <h2 style={{ margin: '0 0 20px', color: '#d4af37', fontWeight: 700, fontSize: 22 }}>פרויקטי סרטים</h2>

            {/* Create form */}
            <div style={{ background: '#111118', border: '1px solid #222', borderRadius: 8, padding: 20, marginBottom: 24 }}>
              <h3 style={{ margin: '0 0 16px', color: '#ccc', fontSize: 15 }}>+ פרויקט חדש</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 12 }}>
                <input value={newTitle} onChange={e => setNewTitle(e.target.value)} placeholder="כותרת הסרט"
                  style={inputStyle} />
                <select value={newGenre} onChange={e => setNewGenre(e.target.value)} style={inputStyle}>
                  {Object.entries(GENRE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </div>
              <textarea value={newLogline} onChange={e => setNewLogline(e.target.value)} placeholder="לוגליין — תיאור קצר של הסרט במשפט אחד..."
                style={{ ...inputStyle, width: '100%', height: 60, resize: 'vertical', boxSizing: 'border-box' }} />
              <button onClick={createProject} disabled={loading}
                style={{ ...btnStyle, marginTop: 12, background: '#d4af37', color: '#000', fontWeight: 700 }}>
                {loading ? '...' : 'צור פרויקט'}
              </button>
            </div>

            {/* Project list */}
            <div style={{ display: 'grid', gap: 12 }}>
              {projects.length === 0 && <div style={{ color: '#555', textAlign: 'center', padding: 40 }}>אין פרויקטים עדיין</div>}
              {projects.map(p => (
                <div key={p.id} onClick={() => selectProject(p)}
                  style={{ background: '#111118', border: `1px solid ${selectedProject?.id === p.id ? '#d4af37' : '#222'}`, borderRadius: 8, padding: 16, cursor: 'pointer', transition: 'border-color .2s' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: 16, color: '#e8e0d0' }}>{p.title}</span>
                    <span style={{ fontSize: 11, background: '#1a1a28', color: '#d4af37', padding: '2px 8px', borderRadius: 12 }}>
                      {STATUS_HE[p.status] ?? p.status}
                    </span>
                  </div>
                  <div style={{ color: '#888', fontSize: 13, marginTop: 4 }}>{GENRE_LABELS[p.genre] ?? p.genre} · {p.logline}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* SCREENPLAY VIEW */}
        {view === 'screenplay' && (
          <div>
            <h2 style={{ margin: '0 0 4px', color: '#d4af37', fontSize: 22, fontWeight: 700 }}>
              {selectedProject ? `תסריט — ${selectedProject.title}` : 'תסריט'}
            </h2>
            {!selectedProject ? (
              <div style={{ color: '#555', textAlign: 'center', padding: 60 }}>בחר פרויקט מדף הפרויקטים</div>
            ) : (
              <div>
                <div style={{ background: '#111118', border: '1px solid #222', borderRadius: 8, padding: 20, marginBottom: 20 }}>
                  <h3 style={{ margin: '0 0 12px', color: '#ccc', fontSize: 14 }}>✍️ יצירת תסריט אוטומטית</h3>
                  <textarea value={agentConcept} onChange={e => setAgentConcept(e.target.value)}
                    placeholder="תאר את הקונספט, העלילה, האווירה..."
                    style={{ ...inputStyle, width: '100%', height: 80, resize: 'vertical', boxSizing: 'border-box', marginBottom: 10 }} />
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <span style={{ color: '#888', fontSize: 13 }}>משך (דקות):</span>
                    <input type="number" value={agentDuration} onChange={e => setAgentDuration(Number(e.target.value))} min={1} max={120}
                      style={{ ...inputStyle, width: 70 }} />
                    <button onClick={() => runAgent('screenplay')} disabled={!!agentRunning}
                      style={{ ...btnStyle, background: '#d4af37', color: '#000', fontWeight: 700 }}>
                      {agentRunning === 'screenplay' ? '⏳ כותב...' : '🎬 כתוב תסריט'}
                    </button>
                  </div>
                </div>

                {loading && <div style={{ color: '#888', marginBottom: 16 }}>⏳ טוען...</div>}

                {scenes.length === 0 && !loading && (
                  <div style={{ color: '#555', textAlign: 'center', padding: 40 }}>
                    אין סצינות עדיין. השתמש בסוכן הכתיבה למעלה.
                  </div>
                )}

                {[1, 2, 3].map(act => {
                  const actScenes = scenes.filter(s => s.act_number === act);
                  if (!actScenes.length) return null;
                  return (
                    <div key={act} style={{ marginBottom: 24 }}>
                      <h3 style={{ color: '#d4af37', margin: '0 0 12px', fontSize: 16, borderBottom: '1px solid #222', paddingBottom: 8 }}>
                        מערכה {act}
                      </h3>
                      {actScenes.map(s => (
                        <div key={s.id} style={{ background: '#111118', border: '1px solid #222', borderRadius: 6, padding: 14, marginBottom: 10 }}>
                          <div style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 8 }}>
                            <span style={{ background: '#1a1a28', color: '#d4af37', padding: '2px 8px', borderRadius: 4, fontSize: 12, fontWeight: 700 }}>
                              {s.scene_number}
                            </span>
                            <span style={{ fontWeight: 600, color: '#ccc', fontSize: 13 }}>
                              {s.interior_exterior}. {s.location} — {s.time_of_day}
                            </span>
                          </div>
                          <p style={{ margin: 0, color: '#aaa', fontSize: 13, lineHeight: 1.6 }}>{s.action}</p>
                        </div>
                      ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CHARACTERS VIEW */}
        {view === 'characters' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ margin: 0, color: '#d4af37', fontSize: 22, fontWeight: 700 }}>דמויות</h2>
              {selectedProject && (
                <button onClick={() => runAgent('characters')} disabled={!!agentRunning}
                  style={{ ...btnStyle, background: '#d4af37', color: '#000', fontWeight: 700 }}>
                  {agentRunning === 'characters' ? '⏳ יוצר...' : '🎭 צור דמויות אוטומטית'}
                </button>
              )}
            </div>
            {!selectedProject ? (
              <div style={{ color: '#555', textAlign: 'center', padding: 60 }}>בחר פרויקט תחילה</div>
            ) : characters.length === 0 ? (
              <div style={{ color: '#555', textAlign: 'center', padding: 60 }}>אין דמויות. לחץ "צור דמויות אוטומטית" ⬆️</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 16 }}>
                {characters.map(c => (
                  <div key={c.id} style={{ background: '#111118', border: '1px solid #222', borderRadius: 8, padding: 16 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                      <span style={{ fontWeight: 700, fontSize: 16, color: '#e8e0d0' }}>{c.name}</span>
                      <span style={{ fontSize: 11, background: '#1a1a28', color: c.role === 'protagonist' ? '#d4af37' : c.role === 'antagonist' ? '#c0392b' : '#888', padding: '2px 8px', borderRadius: 12 }}>
                        {c.role === 'protagonist' ? 'גיבור' : c.role === 'antagonist' ? 'אנטגוניסט' : 'משני'}
                      </span>
                    </div>
                    <p style={{ margin: '0 0 8px', color: '#999', fontSize: 13 }}>{c.description}</p>
                    <p style={{ margin: 0, color: '#777', fontSize: 12, fontStyle: 'italic' }}>{c.appearance}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* STORYBOARD VIEW */}
        {view === 'storyboard' && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
              <h2 style={{ margin: 0, color: '#d4af37', fontSize: 22, fontWeight: 700 }}>סטוריבורד</h2>
              {selectedProject && (
                <button onClick={() => runAgent('storyboard-all')} disabled={!!agentRunning}
                  style={{ ...btnStyle, background: '#d4af37', color: '#000', fontWeight: 700 }}>
                  {agentRunning === 'storyboard-all' ? '⏳ יוצר...' : '🎞️ צור סטוריבורד לכל הסצינות'}
                </button>
              )}
            </div>
            {!selectedProject ? (
              <div style={{ color: '#555', textAlign: 'center', padding: 60 }}>בחר פרויקט תחילה</div>
            ) : frames.length === 0 ? (
              <div style={{ color: '#555', textAlign: 'center', padding: 60 }}>
                אין פריימים. ודא שיש סצינות ואז לחץ "צור סטוריבורד" ⬆️
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 16 }}>
                {frames.map(f => (
                  <div key={f.id} style={{ background: '#111118', border: '1px solid #222', borderRadius: 8, overflow: 'hidden' }}>
                    {f.image_url ? (
                      <img src={f.image_url} alt={f.description} style={{ width: '100%', height: 150, objectFit: 'cover' }} />
                    ) : (
                      <div style={{ width: '100%', height: 150, background: '#0d0d1a', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                        <span style={{ fontSize: 40 }}>🎬</span>
                      </div>
                    )}
                    <div style={{ padding: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
                        <span style={{ fontWeight: 700, color: '#d4af37', fontSize: 13 }}>שוט {f.shot_number}</span>
                        <span style={{ fontSize: 11, color: '#888' }}>{CAMERA_ANGLE_HE[f.camera_angle] ?? f.camera_angle}</span>
                      </div>
                      <p style={{ margin: '0 0 6px', color: '#ccc', fontSize: 13 }}>{f.description}</p>
                      {f.comfy_prompt && (
                        <details style={{ marginTop: 6 }}>
                          <summary style={{ color: '#666', fontSize: 11, cursor: 'pointer' }}>ComfyUI Prompt</summary>
                          <p style={{ margin: '4px 0 0', color: '#555', fontSize: 11, fontFamily: 'monospace', direction: 'ltr' }}>{f.comfy_prompt}</p>
                        </details>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* AGENTS VIEW */}
        {view === 'agents' && (
          <div>
            <h2 style={{ margin: '0 0 20px', color: '#d4af37', fontSize: 22, fontWeight: 700 }}>צוות ייצור AI</h2>
            {!agentStatus ? (
              <div style={{ color: '#555', textAlign: 'center', padding: 60 }}>⏳ טוען מצב סוכנים...</div>
            ) : (
              <>
                <div style={{ background: '#111118', border: `1px solid ${agentStatus.groq_configured ? '#27ae60' : '#c0392b'}`, borderRadius: 8, padding: 16, marginBottom: 20 }}>
                  <div style={{ fontWeight: 700, color: agentStatus.groq_configured ? '#2ecc71' : '#e74c3c', marginBottom: 4 }}>
                    {agentStatus.groq_configured ? '✅ Groq API מחובר' : '⚠️ Groq API לא מוגדר'}
                  </div>
                  {!agentStatus.groq_configured && (
                    <div style={{ color: '#888', fontSize: 13 }}>
                      כדי להפעיל את הסוכנים:
                      <br />1. קבל מפתח API חינמי ב-console.groq.com
                      <br />2. הוסף ל-<code style={{ background: '#0a0a0f', padding: '0 4px', borderRadius: 3 }}>C:\zula\engines\story-engine\.env</code>
                      <br /><code style={{ background: '#0a0a0f', padding: '0 4px', borderRadius: 3 }}>GROQ_API_KEY=gsk_...</code>
                      <br />3. הוסף גם ל-<code style={{ background: '#0a0a0f', padding: '0 4px', borderRadius: 3 }}>C:\zula\apps\api\.env</code>
                    </div>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 16 }}>
                  {agentStatus.agents.map(a => (
                    <div key={a.id} style={{ background: '#111118', border: '1px solid #222', borderRadius: 8, padding: 16 }}>
                      <div style={{ fontWeight: 700, color: '#e8e0d0', marginBottom: 4 }}>{a.name}</div>
                      <div style={{ fontSize: 12, color: a.status === 'ready' ? '#2ecc71' : '#e74c3c' }}>
                        {a.status === 'ready' ? '✅ פעיל' : '⚠️ ממתין למפתח API'}
                      </div>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 24, background: '#111118', border: '1px solid #222', borderRadius: 8, padding: 16 }}>
                  <h3 style={{ margin: '0 0 12px', color: '#ccc', fontSize: 14 }}>📋 כלי ComfyUI זמינים</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8 }}>
                    {['txt2img_sd15 — תמונה SD 1.5', 'txt2img_sdxl — תמונה SDXL', 'animatediff_txt2vid — אנימציה', 'ltxvideo_txt2vid — וידאו LTX', 'video_wan22_5b — וידאו Wan 5B', 'i2v_wan22_14b — תמונה→וידאו', 'image_edit_qwen — עריכת תמונה', 'frame_interpolation — שיפור פריימים'].map(w => (
                      <div key={w} style={{ background: '#0d0d1a', padding: '6px 10px', borderRadius: 4, fontSize: 12, color: '#888' }}>{w}</div>
                    ))}
                  </div>
                  <div style={{ marginTop: 10, fontSize: 12, color: '#555' }}>
                    נתיב ComfyUI: D:\ComfyUI_windows_portable_nvidia\ComfyUI_windows_portable
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

const inputStyle: React.CSSProperties = {
  background: '#0d0d1a', border: '1px solid #2a2a3a', borderRadius: 6,
  color: '#e8e0d0', padding: '8px 12px', fontSize: 14, outline: 'none', width: '100%', boxSizing: 'border-box',
};

const btnStyle: React.CSSProperties = {
  border: 'none', borderRadius: 6, padding: '8px 16px', fontSize: 14, cursor: 'pointer', transition: 'opacity .2s',
};
