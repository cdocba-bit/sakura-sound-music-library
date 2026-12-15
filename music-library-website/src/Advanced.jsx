import { useEffect, useState } from "react";
import { hasSupabase, supabase } from "./supabase.js";

export function BulkUpload({ onAdded, go }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  function selectFiles(event) {
    setRows(Array.from(event.target.files || []).map(file => ({
      file, title: file.name.replace(/\.[^.]+$/, ""), artist: "", album: "", status: "Ready"
    })));
    setMessage("");
  }
  function edit(index, field, value) {
    setRows(old => old.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }
  async function submit(event) {
    event.preventDefault();
    if (!hasSupabase) { setMessage("Connect Supabase to upload files."); return; }
    setBusy(true); setMessage("");
    let saved = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.status === "Uploaded") continue;
      try {
        const { data: session } = await supabase.auth.getSession();
        const id = session.session?.user?.id;
        if (!id) throw new Error("Sign in again.");
        const path = `${id}/${crypto.randomUUID()}-${row.file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error: uploadError } = await supabase.storage.from("music-files").upload(path, row.file, { upsert: false });
        if (uploadError) throw uploadError;
        const { data, error } = await supabase.from("songs").insert({
          owner_id: null, title: row.title.trim(), artist_name: row.artist.trim(),
          album_title: row.album.trim() || "Singles", file_path: path, visibility: "public"
        }).select().single();
        if (error) { await supabase.storage.from("music-files").remove([path]); throw error; }
        onAdded({ id: data.id, title: data.title, artist: data.artist_name, album: data.album_title,
          file_path: data.file_path, owner_id: data.owner_id, private: false, color: "cover-violet", duration: "--:--" });
        edit(i, "status", "Uploaded"); saved++;
      } catch (error) { edit(i, "status", error.message || "Upload failed"); }
    }
    setBusy(false); setMessage(`${saved} track(s) uploaded in this batch. Failed tracks can be retried.`);
  }
  return <div className="content"><div className="welcome-heading"><span className="eyebrow">LIBRARY OWNER</span><h1>Upload music</h1><p>Select multiple audio files and add their details before uploading.</p></div>
    <form className="panel edit-form" onSubmit={submit}>
      <label className="file-picker">Choose audio files<input type="file" accept="audio/*" multiple disabled={busy} onChange={selectFiles} /></label>
      {rows.map((row, i) => <div className="bulk-row" key={i}><b>{row.file.name}</b><div className="form-grid">
        {["title", "artist", "album"].map(field => <label key={field}>{field[0].toUpperCase()+field.slice(1)}
          <input value={row[field]} required={field !== "album"} disabled={busy || row.status === "Uploaded"} onChange={e => edit(i, field, e.target.value)} /></label>)}
      </div><small>{row.status}</small></div>)}
      <button className="button button-pink" disabled={busy || !rows.some(r => r.status !== "Uploaded")}>{busy ? "Uploading…" : "Upload selected tracks"}</button>
      {message && <p role="status">{message}</p>}
      <button type="button" className="button button-outline" onClick={() => go("songs")}>View music library</button>
    </form></div>;
}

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

export function Analytics({ overview, go }) {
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
    <h1>{overview ? "Overview" : "Analytics"}</h1><p>Listening activity from your connected library.</p></div>
    {error && <p role="alert">{error}</p>}
    {stats && <><div className="stats-grid">
      {[["TOTAL USERS",stats.users],["ONLINE NOW",stats.online],["ACTIVE IN 7 DAYS",stats.active_7d],["TOTAL PLAYS",stats.plays]].map(([label,value]) =>
        <div className="stat-card" key={label}><span>{label}</span><b className="stat-value">{value}</b></div>)}
    </div><p className="inline-help">Online means the app reported activity within the last 2 minutes.</p>
    <div className="admin-dashboard-grid">
      {[["Top albums",stats.albums],["Top listeners",stats.listeners]].map(([title, entries]) => <div className="panel chart-panel" key={title}><h2>{title}</h2>
        {entries.length ? entries.map((entry,i) => <div className="account-entry" key={i}><b>{i+1}. {entry.name}</b><span>{entry.plays} plays</span></div>) : <p>No recorded plays yet.</p>}
      </div>)}
    </div><div className="panel chart-panel"><h2>Daily plays · last 7 days</h2>
      {stats.daily.length ? stats.daily.map(day => <div className="account-entry" key={day.day}><span>{day.day} UTC</span><b>{day.plays} plays</b></div>) : <p>No activity yet.</p>}
      <p className="inline-help">{stats.plays_7d} plays in the last 7 days.</p>
    </div></>}
    {overview && <div className="button-row"><button className="button button-outline" onClick={() => go("stats")}>View analytics</button><button className="button button-pink" onClick={() => go("upload")}>Upload music</button></div>}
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
