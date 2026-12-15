import { useState } from "react";
import { hasSupabase, supabase } from "./supabase.js";
import { moodOptions, suggestAudioMood } from "./listening.js";

export function MoodPicker({ value = [], onChange, disabled = false }) {
  return <fieldset className="mood-picker" disabled={disabled}><legend>Track moods</legend>
    <div className="mood-options">{moodOptions.map(m => <label key={m}>
      <input type="checkbox" checked={value.includes(m)} onChange={e => onChange(e.target.checked ? [...value,m] : value.filter(v => v !== m))} />{m}
    </label>)}</div></fieldset>;
}

export function CatalogManager({ songs, go, saveSong, deleteSong, playSong }) {
  const [expanded, setExpanded] = useState(new Set());
  const [editing, setEditing] = useState(null);
  const [values, setValues] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [excerpt, setExcerpt] = useState("");
  const groups = new Map();
  for (const song of songs.filter(s => !s.private)) {
    const name = song.artist?.trim() || "Unknown artist", key = name.toLowerCase();
    if (!groups.has(key)) groups.set(key, { name, songs: [] });
    groups.get(key).songs.push(song);
  }
  function toggle(key) {
    setExpanded(old => { const next = new Set(old); next.has(key) ? next.delete(key) : next.add(key); return next; });
  }
  function edit(song) {
    setEditing(song); setValues({ title: song.title, artist: song.artist, album: song.album,
      moods: song.moods || [], moodSource: song.moodSource || "unreviewed" }); setMessage(""); setExcerpt("");
  }
  async function suggest() {
    if (!editing.file_path || !hasSupabase) { setMessage("An uploaded audio file is required."); return; }
    setBusy(true); setMessage("Analyzing a short excerpt…");
    try {
      const { data, error } = await supabase.storage.from("music-files").createSignedUrl(editing.file_path, 120);
      if (error) throw error;
      const response = await fetch(data.signedUrl);
      if (!response.ok) throw new Error("Could not read audio.");
      if (Number(response.headers.get("content-length")) > 40 * 1024 * 1024) throw new Error("Audio exceeds 40 MB.");
      const result = await suggestAudioMood(await response.blob());
      if (result.mood) {
        setValues(v => ({ ...v, moods: [...new Set([...v.moods, result.mood])], moodSource: "audio suggestion" }));
        setMessage(`Suggested ${result.mood}. Listen and review before saving.`);
      } else setMessage("Audio features were inconclusive. Choose a mood after listening.");
    } catch (e) { setMessage(e.message || "Audio analysis unavailable."); }
    finally { setBusy(false); }
  }
  async function suggestLyrics() {
    setBusy(true); setMessage("Checking the excerpt with AI…");
    try {
      const { data } = await supabase.auth.getSession();
      const response = await fetch("/api/mood", { method: "POST", signal: AbortSignal.timeout(20000), headers: {
        "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token || ""}`
      }, body: JSON.stringify({ excerpt }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "AI unavailable.");
      if (result.moods?.length) {
        setValues(v => ({ ...v, moods: result.moods, moodSource: "AI suggestion" }));
        setMessage(`AI suggests: ${result.moods.join(", ")}. Review before saving.`);
      } else setMessage("AI was unsure. Choose a mood after listening.");
    } catch (e) { setMessage(e.message || "AI unavailable."); }
    finally { setBusy(false); }
  }
  async function submit(e) {
    e.preventDefault();
    if (await saveSong(editing.id, values)) { setEditing(null); setMessage(""); }
  }
  return <div className="content"><div className="page-title-row"><div><span className="eyebrow">LIBRARY OWNER</span>
    <h1>Music library</h1><p>Browse by artist and manage tracks directly.</p></div>
    <button className="button button-pink button-small" onClick={() => go("upload")}>＋ Upload music</button></div>
    {message && <p role="status" className="form-notice">{message}</p>}
    {editing && <form className="panel edit-form" onSubmit={submit}><h2>Edit track</h2>
      {["title","artist","album"].map(field => <label key={field}>{field[0].toUpperCase()+field.slice(1)}
        <input required value={values[field]} onChange={e => setValues({ ...values, [field]: e.target.value })} /></label>)}
      <MoodPicker value={values.moods} disabled={busy} onChange={moods => setValues({ ...values, moods, moodSource: "reviewed" })} />
      <p className="inline-help">Choose moods after listening. Audio suggestions estimate energy and calmness and can be wrong about lyrics.</p>
      <details className="ai-mood-details"><summary>Suggest mood from lyrics with AI</summary>
        <label>Authorized lyric excerpt<textarea value={excerpt} maxLength={1500} onChange={e => setExcerpt(e.target.value)} placeholder="Paste an excerpt you have permission to share" /></label>
        <p className="inline-help">This sends the excerpt to OpenAI when you request a suggestion. API usage may cost money.</p>
        <button type="button" className="button button-outline" disabled={busy || excerpt.trim().length < 20 || !hasSupabase} onClick={suggestLyrics}>Ask AI for mood</button>
      </details>
      <div className="button-row"><button className="button button-outline" type="button" disabled={busy} onClick={suggest}>Suggest audio mood</button>
        <button className="button button-pink" disabled={busy}>Save changes</button>
        <button className="button button-outline" type="button" disabled={busy} onClick={() => { setEditing(null); setMessage(""); }}>Cancel</button></div>
    </form>}
    <div className="panel catalog-panel">{[...groups.entries()].sort((a,b) => a[1].name.localeCompare(b[1].name)).map(([key,group]) =>
      <section className="catalog-group" key={key}>
        <button className="catalog-heading" aria-expanded={expanded.has(key)} onClick={() => toggle(key)}>
          <span>{expanded.has(key) ? "▾" : "▸"} &nbsp;{group.name}</span><small>{group.songs.length} tracks</small>
        </button>
        {expanded.has(key) && group.songs.map(song => <div className="catalog-track" key={song.id}>
          <div><b>{song.title}</b><small>{song.album || "Unsorted"} · {(song.moods || []).join(", ") || "Mood unreviewed"}</small></div>
          <div className="button-row">
            <button className="text-button" onClick={() => playSong(song, { queue: group.songs })}>▶ Play</button>
            <button className="text-button" onClick={() => edit(song)}>Edit</button>
            <button className="text-button delete-account-button" onClick={async () => { if (await deleteSong(song.id)) { if (editing?.id === song.id) setEditing(null); setMessage("Track deleted."); } }}>Delete</button>
          </div>
        </div>)}
      </section>)}
      {!groups.size && <p className="inline-help">No public tracks uploaded yet.</p>}
    </div>
  </div>;
}
