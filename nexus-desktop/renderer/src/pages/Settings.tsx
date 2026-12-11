import React from 'react';
import { usePreferences, type Accent, type Density, type Language, type LandingPage, type Theme } from '../preferences/Preferences';

export function Settings() {
  const { preferences, update, reset } = usePreferences();
  const he = preferences.language === 'he';

  return (
    <div className="page-shell settings-page">
      <header className="page-heading">
        <div>
          <div className="eyebrow">NEXUS / WORKSPACE</div>
          <h1>{he ? 'הגדרות מערכת' : 'System settings'}</h1>
          <p>{he ? 'סביבת עבודה שמותאמת בדיוק לאופן שבו אתה עובד.' : 'A workspace configured around the way you work.'}</p>
        </div>
        <button className="button button-quiet" onClick={reset}>{he ? 'איפוס העדפות' : 'Reset preferences'}</button>
      </header>

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="section-index">01</span>
          <div><h2>{he ? 'שפה ואזור' : 'Language & region'}</h2><p>{he ? 'שפת הממשק וכיוון התצוגה.' : 'Interface language and reading direction.'}</p></div>
        </div>
        <div className="settings-row">
          <div><strong>{he ? 'שפת ממשק' : 'Interface language'}</strong><span>{he ? 'עברית תפעיל תצוגת ימין לשמאל.' : 'Hebrew automatically enables right-to-left layout.'}</span></div>
          <select value={preferences.language} onChange={(e) => update('language', e.target.value as Language)}>
            <option value="he">עברית</option><option value="en">English</option>
          </select>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="section-index">02</span>
          <div><h2>{he ? 'מראה ותצוגה' : 'Appearance'}</h2><p>{he ? 'בחירת שפה חזותית, צבע וצפיפות.' : 'Choose the visual tone, accent and density.'}</p></div>
        </div>
        <div className="settings-row">
          <div><strong>{he ? 'ערכת נושא' : 'Theme'}</strong><span>{he ? 'הגדרת רקע המערכת.' : 'Application surface appearance.'}</span></div>
          <select value={preferences.theme} onChange={(e) => update('theme', e.target.value as Theme)}>
            <option value="dark">{he ? 'שחור / כהה' : 'Dark'}</option><option value="light">{he ? 'בהיר' : 'Light'}</option><option value="system">{he ? 'לפי המערכת' : 'System'}</option>
          </select>
        </div>
        <div className="settings-row">
          <div><strong>{he ? 'צבע הדגשה' : 'Accent color'}</strong><span>{he ? 'צבע פעולות, קישורים ומצבי בחירה.' : 'Actions, links and selected states.'}</span></div>
          <div className="accent-options">
            {(['cyan', 'violet', 'blue'] as Accent[]).map((accent) => <button key={accent} aria-label={accent} title={accent} className={`accent-swatch ${accent} ${preferences.accent === accent ? 'selected' : ''}`} onClick={() => update('accent', accent)} />)}
          </div>
        </div>
        <div className="settings-row">
          <div><strong>{he ? 'צפיפות ממשק' : 'Interface density'}</strong><span>{he ? 'מרווחים נוחים או תצוגה קומפקטית.' : 'Comfortable spacing or a compact layout.'}</span></div>
          <select value={preferences.density} onChange={(e) => update('density', e.target.value as Density)}>
            <option value="comfortable">{he ? 'מרווחת' : 'Comfortable'}</option><option value="compact">{he ? 'קומפקטית' : 'Compact'}</option>
          </select>
        </div>
      </section>

      <section className="settings-section">
        <div className="settings-section-heading">
          <span className="section-index">03</span>
          <div><h2>{he ? 'התנהגות סביבת העבודה' : 'Workspace behavior'}</h2><p>{he ? 'המסך שיוצג עם פתיחת NEXUS.' : 'Choose the first screen shown when NEXUS opens.'}</p></div>
        </div>
        <div className="settings-row">
          <div><strong>{he ? 'מסך פתיחה' : 'Default landing page'}</strong><span>{he ? 'העדפה זו נשמרת במחשב הנוכחי.' : 'This preference is saved on this device.'}</span></div>
          <select value={preferences.landingPage} onChange={(e) => update('landingPage', e.target.value as LandingPage)}>
            <option value="home">{he ? 'סקירה כללית' : 'Overview'}</option>
            <option value="engines">{he ? 'מנועים' : 'Engines'}</option>
            <option value="jobs">{he ? 'משימות' : 'Jobs'}</option>
            <option value="channels">{he ? 'ערוצים' : 'Channels'}</option>
            <option value="network">{he ? 'רשת ביתית' : 'Home Network'}</option>
          </select>
        </div>
      </section>

      <div className="settings-note"><span className="note-mark">i</span><span>{he ? 'העדפות המראה והשפה נשמרות במחשב הזה ואינן כוללות סיסמאות או מפתחות גישה. הגדרות שרת, אבטחה ומשאבי NODE יוצגו לאחר חיבור לממשקי הניהול המאובטחים שלהן.' : 'Appearance and language preferences are stored on this device and never include passwords or API keys. Server, security and NODE controls will appear when their secure management APIs are available.'}</span></div>
    </div>
  );
}

export function EngineIntegrations() {
  const { preferences } = usePreferences();
  const he = preferences.language === 'he';

  const engines = [
    { id: 'leonidas', name: 'LEONIDAS', port: 8700, envKey: 'NEXUS_ENGINE_SECRET_LEONIDAS', urlKey: 'NEXUS_LEONIDAS_URL', desc: he ? 'מנוע מדיה ראשי — Python/FastAPI' : 'Primary media engine — Python/FastAPI' },
    { id: 'zoula', name: 'ZOULA', port: 4100, envKey: 'NEXUS_ENGINE_SECRET_ZOULA', urlKey: 'NEXUS_ZOULA_URL', desc: he ? 'סטודיו הפקה יצירתי — Fastify' : 'Creative production studio — Fastify' },
    { id: 'home-inspector', name: 'HOME INSPECTOR', port: 8800, envKey: 'NEXUS_ENGINE_SECRET_HOME_INSPECTOR', urlKey: 'NEXUS_HOME_INSPECTOR_URL', desc: he ? 'סריקת רשת ביתית — Node.js' : 'Home network scanner — Node.js' },
  ];

  return (
    <div className="page-shell settings-page">
      <header className="page-heading">
        <div>
          <div className="eyebrow">NEXUS / SETTINGS</div>
          <h1>{he ? 'ניהול חיבורים' : 'Integration Manager'}</h1>
          <p>{he ? 'הגדרת כתובות ומפתחות לכל מנוע. הערכים מוגדרים בקובץ .env של NEXUS Server.' : 'Configure URLs and tokens for each engine. Values are set in NEXUS Server .env file.'}</p>
        </div>
      </header>

      {engines.map((e) => (
        <section key={e.id} className="settings-section">
          <div className="settings-section-heading">
            <span className="section-index" style={{ fontFamily: 'monospace', fontSize: 11 }}>{e.id}</span>
            <div><h2>{e.name}</h2><p>{e.desc}</p></div>
          </div>
          <div className="settings-row">
            <div><strong>{he ? 'כתובת ברירת מחדל' : 'Default URL'}</strong><span style={{ fontFamily: 'monospace', fontSize: 11 }}>http://127.0.0.1:{e.port}</span></div>
            <code style={{ fontSize: 11, color: '#56d8e8', background: '#0d1117', padding: '4px 8px', borderRadius: 4 }}>{e.urlKey}</code>
          </div>
          <div className="settings-row">
            <div><strong>{he ? 'מפתח אימות' : 'Auth token'}</strong><span>{he ? 'הגדר בקובץ nexus-server/.env' : 'Set in nexus-server/.env file'}</span></div>
            <code style={{ fontSize: 11, color: '#56d8e8', background: '#0d1117', padding: '4px 8px', borderRadius: 4 }}>{e.envKey}</code>
          </div>
        </section>
      ))}

      <div className="settings-note">
        <span className="note-mark">i</span>
        <span>
          {he
            ? 'לעולם אל תשמור מפתחות גישה בקוד המקור. הגדר אותם תמיד בקובץ .env שאינו עולה ל-Git.'
            : 'Never commit API keys to source code. Always configure them in .env which is gitignored.'}
        </span>
      </div>
    </div>
  );
}
