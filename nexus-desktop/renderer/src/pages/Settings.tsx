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
