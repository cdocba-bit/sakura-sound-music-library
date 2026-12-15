import { AlbumChart, ListenerChart, DailyChart } from "./AnalyticsCharts.jsx";
import { useEffect, useState } from "react";
import { hasSupabase, supabase } from "./supabase.js";

export { BulkUpload } from "./BulkUpload.jsx";

export function AccountManager({ users, isOwner, changeRole, deleteUser, deletingUserId, notice }) {
  const [query, setQuery] = useState("");
  const [target, setTarget] = useState(null);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const filtered = users.filter(u => [u.display_name, u.email, u.role].join(" ").toLowerCase().includes(query.toLowerCase().trim()));
  async function reset(event) {
    event.preventDefault(); setMessage("");
    if (password !== confirm) { setMessage("Passwords do not match."); return; }
    setBusy(true);
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/admin-password", { method: "POST", headers: {
        "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}`
      }, body: JSON.stringify({ userId: target.id, password }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Password reset failed.");
      setTarget(null); setPassword(""); setConfirm(""); setMessage("Password updated.");
    } catch (error) { setMessage(error.message); }
    setBusy(false);
  }
  return <div className="content"><div className="welcome-heading"><span className="eyebrow">LIBRARY OWNER</span><h1>Account management</h1><p>Search registered accounts and manage access.</p></div>
    <label className="account-search">Search accounts<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, email or role" /></label>
    {notice && <p role="alert">{notice}</p>}{message && <p role="status">{message}</p>}
    {target && <form className="panel edit-form" onSubmit={reset}><h2>Set password for {target.email}</h2>
      <label>New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={password} onChange={e => setPassword(e.target.value)} /></label>
      <label>Confirm password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} required value={confirm} onChange={e => setConfirm(e.target.value)} /></label>
      <button className="button button-pink" disabled={busy}>Save password</button>
      <button type="button" className="button button-outline" onClick={() => { setTarget(null); setPassword(""); setConfirm(""); setMessage(""); }}>Cancel</button>
    </form>}
    <div className="panel table-panel"><h2>{filtered.length} matching accounts</h2>
      {filtered.map(u => <div className="account-entry" key={u.id}><div><b>{u.display_name || "Music fan"}</b><small>{u.email} · {u.is_owner ? "Owner" : u.role}</small></div>
        {isOwner && !u.is_owner && <div className="button-row">
          <button className="text-button pink-text" onClick={() => changeRole(u)}>{u.role === "admin" ? "Remove admin" : "Make admin"}</button>
          <button className="text-button pink-text" onClick={() => { setTarget(u); setPassword(""); setConfirm(""); setMessage(""); }}>Set password</button>
          <button className="text-button delete-account-button" disabled={deletingUserId === u.id} onClick={() => deleteUser(u)}>Delete</button>
        </div>}</div>)}
    </div></div>;
}

export function Analytics() {
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!hasSupabase) { setError("Connect Supabase to view live analytics."); return; }
    let active = true;
    async function refresh() {
      const { data, error } = await supabase.rpc("library_analytics");
      if (!active) return;
      if (error) setError("Analytics unavailable. Run advanced_features.sql in Supabase.");
      else { setStats(data); setError(""); }
    }
    refresh(); const timer = window.setInterval(refresh, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, []);
  return <div className="content"><div className="welcome-heading"><span className="eyebrow">LIBRARY OWNER WORKSPACE</span>
    <h1>Analytics</h1><p>Listening activity from your connected library.</p></div>
    {error && <p role="alert">{error}</p>}
    {stats && <><div className="stats-grid">
      {[["TOTAL USERS",stats.users],["ONLINE NOW",stats.online],["ACTIVE IN 7 DAYS",stats.active_7d],["TOTAL PLAYS",stats.plays]].map(([label,value]) =>
        <div className="stat-card" key={label}><span>{label}</span><b className="stat-value">{value}</b></div>)}
    </div><p className="inline-help">Online means the app reported activity within the last 2 minutes.</p>
    <div className="analytics-charts"><AlbumChart entries={stats.albums} /><ListenerChart entries={stats.listeners} /></div>
    <DailyChart entries={stats.daily} />
    <p className="inline-help">{stats.plays_7d} plays in the last 7 days.</p></>}
  </div>;
}

export function OwnerOverview({ songs, go }) {
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!hasSupabase) return;
    let active = true;
    async function refresh() {
      const { data, error } = await supabase.rpc("library_analytics");
      if (!active) return;
      if (error) setError("Live listener activity is unavailable. Check advanced_features.sql in Supabase.");
      else { setActivity(data); setError(""); }
    }
    refresh();
    const timer = setInterval(refresh, 60000);
    return () => { active = false; clearInterval(timer); };
  }, []);
  const publicSongs = songs.filter(s => !s.private);
  const albums = new Set(publicSongs.map(s => s.album).filter(a => a && a !== "Unsorted"));
  const artists = new Set(publicSongs.map(s => s.artist).filter(Boolean));
  const unsorted = publicSongs.filter(s => !s.album || s.album === "Unsorted").length;
  return <div className="content owner-overview">
    <div className="welcome-heading"><span className="eyebrow">LIBRARY OWNER WORKSPACE</span>
      <h1>Overview</h1><p>Your catalog and workspace at a glance.</p></div>
    <section className="overview-banner">
      <div><span className="eyebrow">SAKURA SOUND STUDIO</span><h2>Library workspace</h2>
        <p>Manage uploads, organize your catalog and keep your listeners connected.</p>
        <button className="button button-pink" onClick={() => go("upload")}>＋ Upload music</button></div>
      <div className="studio-disc" aria-hidden="true"><span>✿</span></div>
    </section>
    <div className="stats-grid">
      {[["CATALOG SONGS",publicSongs.length],["ALBUMS",albums.size],["ARTISTS",artists.size],["ONLINE NOW",activity?.online ?? "—"]].map(([label,value]) =>
        <div className="stat-card" key={label}><span className="eyebrow">{label}</span><b className="stat-value">{value}</b></div>)}
    </div>
    {error && <p role="alert" className="inline-help">{error}</p>}
    <div className="overview-grid">
      <section className="panel chart-panel"><span className="eyebrow">CATALOG</span><h2>Recently added</h2>
        {publicSongs.length ? publicSongs.slice(0,5).map(s => <div className="account-entry" key={s.id}><div><b>{s.title}</b><small>{s.artist} · {s.album || "Unsorted"}</small></div></div>) : <p className="inline-help">Upload your first track to start the catalog.</p>}
        <button className="button button-outline button-small" onClick={() => go("songs")}>Manage catalog</button>
      </section>
      <section className="panel chart-panel"><span className="eyebrow">WORKSPACE</span><h2>Quick actions</h2>
        <p className="inline-help">{unsorted} catalog song(s) without an album.</p>
        <div className="overview-actions">
          <button className="button button-outline" onClick={() => go("review")}>Review uploads</button>
          <button className="button button-outline" onClick={() => go("accounts")}>Manage accounts</button>
          <button className="button button-outline" onClick={() => go("stats")}>Open analytics</button>
        </div>
        <p className="inline-help">Online counts activity within the last 2 minutes.</p>
      </section>
    </div>
  </div>;
}

export function ListenAssistant({ songs, favorites, history, playSong, userName }) {
  const [mood, setMood] = useState("");
  const [results, setResults] = useState([]);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  async function recommend(event) {
    event.preventDefault(); setBusy(true);
    const publicSongs = songs.filter(s => !s.private);
    const query = mood.toLowerCase().trim();
    const words = query.split(/\W+/).filter(w => w.length > 2);
    const scored = publicSongs.map(s => ({ song: s, score:
      words.reduce((n,w) => n + ([s.title,s.artist,s.album].join(" ").toLowerCase().includes(w) ? 4 : 0), 0)
      + (favorites.includes(s.id) ? 2 : 0) + (history.slice(0,5).includes(s.id) ? 1 : 0) + Math.random()
    })).sort((a,b) => b.score-a.score);
    let picks = scored.slice(0,5).map(x => x.song);
    let source = "Smart mix based on your library and listening activity.";
    if (hasSupabase && publicSongs.length) {
      try {
        const { data } = await supabase.auth.getSession();
        const candidates = scored.slice(0,100).map(x => x.song);
        const response = await fetch("/api/recommend", { method: "POST", headers: {
          "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}`
        }, body: JSON.stringify({ mood: mood.slice(0,200), tracks: candidates.map(({id,title,artist,album}) => ({id,title,artist,album})) }) });
        if (response.ok) {
          const { ids } = await response.json();
          const selected = ids.map(id => candidates.find(s => s.id === id)).filter(Boolean);
          if (selected.length) { picks = selected; source = "AI recommendations from your public catalog."; }
        }
      } catch { /* The local mix remains available. */ }
    }
    setResults(picks); setLabel(source); setBusy(false);
  }
  return <section className="panel listen-assistant"><span className="eyebrow">SAKURA LISTEN ASSISTANT</span>
    <h2>Hi {userName.split(" ")[0]}! What do you want to listen to today?</h2>
    <form onSubmit={recommend}><label><span>Describe a mood, artist, or song</span>
      <input value={mood} maxLength={200} onChange={e => setMood(e.target.value)} placeholder="For example, something relaxing" /></label>
      <button className="button button-pink" disabled={busy || !songs.length}>{busy ? "Finding songs…" : "Find my mix"}</button></form>
    {label && <p className="inline-help">{label}</p>}
    {results.map(s => <div className="account-entry" key={s.id}><div><b>{s.title}</b><small>{s.artist}</small></div>
      <button className="text-button pink-text" onClick={() => playSong(s)}>▶ Play</button></div>)}
  </section>;
}
