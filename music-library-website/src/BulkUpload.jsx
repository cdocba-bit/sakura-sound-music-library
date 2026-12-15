import { MoodPicker } from "./CatalogManager.jsx";
import { suggestAudioMood } from "./listening.js";
import { useRef, useState } from "react";
import { hasSupabase, supabase } from "./supabase.js";
import { filenameDetails, readMusicDetails } from "./musicMetadata.js";

export function BulkUpload({ onAdded, go, personal = false }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [message, setMessage] = useState("");
  const selection = useRef(0);
  const [autoLookup, setAutoLookup] = useState(true);
  async function lookupAlbums(items) {
    setBusy(true); setMessage("Looking up missing albums…");
    let found = 0, missed = 0;
    try {
      const { data } = await supabase.auth.getSession();
      const token = data.session?.access_token;
      if (!token) throw new Error("Sign in again to look up albums.");
      for (let i = 0; i < items.length; i++) {
        const row = items[i];
        if (row.album || !row.title.trim() || !row.artist.trim() || row.status === "Uploaded") continue;
        try {
          let response;
          for (let attempt = 0; attempt < 3; attempt++) {
            response = await fetch("/api/metadata", { method: "POST", signal: AbortSignal.timeout(22000), headers: {
              "Content-Type": "application/json", Authorization: `Bearer ${token}`
            }, body: JSON.stringify({ title: row.title, artist: row.artist }) });
            if (response.status !== 429) break;
            await new Promise(resolve => setTimeout(resolve, 1600));
          }
          const result = await response.json();
          if (!response.ok) throw new Error(result.error || "Lookup unavailable.");
          if (result.suggestion?.album) {
            setRows(old => old.map((r, n) => n === i && !r.album ? { ...r, album: result.suggestion.album, status: `Suggested by ${result.suggestion.source}` } : r));
            found++;
          } else {
            missed++;
            setRows(old => old.map((r, n) => n === i ? { ...r, status: "No match found. Enter album if known." } : r));
          }
        } catch (error) {
          missed++;
          setRows(old => old.map((r, n) => n === i ? { ...r, status: error.message || "Lookup unavailable." } : r));
        }
        await new Promise(resolve => setTimeout(resolve, 1200));
      }
      setMessage(`Found ${found} album suggestion(s). ${missed} could not be matched. Review before uploading.`);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function selectFiles(event) {
    const files = Array.from(event.target.files || []);
    const version = ++selection.current;
    const initial = files.map(file => ({ file, ...filenameDetails(file.name), status: "Reading tags…" }));
    setRows(initial); setReading(true); setMessage("");
    const details = new Array(files.length);
    // Read a few files at a time and display each result as soon as it is ready.
    let cursor = 0;
    async function worker() {
      while (cursor < files.length && selection.current === version) {
        const i = cursor++;
        details[i] = { file: files[i], ...await readMusicDetails(files[i]), status: "Ready" };
        if (selection.current === version) setRows(old => old.map((r, n) => n === i ? details[i] : r));
      }
    }
    await Promise.all(Array.from({ length: Math.min(3, files.length) }, worker));
    if (selection.current === version) {
      setReading(false);
      if (!personal && autoLookup && details.some(r => r && !r.album && r.title && r.artist)) await lookupAlbums(details);
    }
  }
  function edit(index, field, value) {
    setRows(old => old.map((row, i) => i === index ? { ...row, [field]: value } : row));
  }
  function findAlbums() { return lookupAlbums(rows); }
  async function analyzeRow(index) {
    setBusy(true); setMessage("Analyzing audio…");
    try {
      const result = await suggestAudioMood(rows[index].file);
      if (result.mood) {
        setRows(old => old.map((r,i) => i === index ? { ...r, moods: [...new Set([...(r.moods || []), result.mood])], moodSource: "audio suggestion" } : r));
        setMessage(`Suggested ${result.mood}. Review by listening before uploading.`);
      } else setMessage("Audio features were inconclusive. Choose a mood after listening.");
    } catch (e) { setMessage(e.message || "Could not analyze this file."); }
    finally { setBusy(false); }
  }
  async function analyzeAll() {
    setBusy(true); let suggested = 0, skipped = 0;
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].status === "Uploaded" || rows[i].moods?.length) continue;
      try {
        const result = await suggestAudioMood(rows[i].file);
        if (result.mood) {
          const mood = result.mood;
          setRows(old => old.map((r,n) => n === i ? { ...r, moods: [mood], moodSource: "audio suggestion" } : r));
          suggested++;
        } else skipped++;
      } catch { skipped++; }
    }
    setBusy(false); setMessage(`Suggested moods for ${suggested} track(s); ${skipped} need review. Listen and adjust the tags before uploading.`);
  }
  async function submit(event) {
    event.preventDefault();
    if (!hasSupabase) { setMessage("Connect Supabase to upload files."); return; }
    setBusy(true); setMessage("");
    let saved = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      if (row.status === "Uploaded") continue;
      if (!row.title.trim() || !row.artist.trim()) { edit(i, "status", "Enter a title and artist."); continue; }
      try {
        const { data: session } = await supabase.auth.getSession();
        const id = session.session?.user?.id;
        if (!id) throw new Error("Sign in again.");
        const path = `${id}/${crypto.randomUUID()}-${row.file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const { error: uploadError } = await supabase.storage.from("music-files").upload(path, row.file, { upsert: false });
        if (uploadError) throw uploadError;
        const { data, error } = await supabase.from("songs").insert({
          owner_id: personal ? id : null, title: row.title.trim(), artist_name: row.artist.trim(),
          album_title: row.album.trim() || "Unsorted", file_path: path, visibility: personal ? "private" : "public",
          mood_tags: row.moods || [], mood_source: row.moodSource || "unreviewed"
        }).select().single();
        if (error) { await supabase.storage.from("music-files").remove([path]); throw error; }
        onAdded({ id: data.id, title: data.title, artist: data.artist_name, album: data.album_title,
          file_path: data.file_path, owner_id: data.owner_id, moods: data.mood_tags || [], moodSource: data.mood_source, private: personal, color: "cover-violet", duration: "--:--" });
        edit(i, "status", "Uploaded"); saved++;
      } catch (error) { edit(i, "status", error.message || "Upload failed"); }
    }
    setBusy(false); setMessage(`${saved} track(s) uploaded. Failed tracks can be retried.`);
  }
  return <div className="content"><div className="welcome-heading"><span className="eyebrow">{personal ? "YOUR MUSIC SPACE" : "LIBRARY OWNER"}</span>
    <h1>{personal ? "Upload personal music" : "Upload music"}</h1><p>Select several files. Song details are read from tags and filenames when available.</p></div>
    <form className="panel edit-form" onSubmit={submit}>
      {!personal && <label className="lookup-option"><input type="checkbox" checked={autoLookup} disabled={busy || reading} onChange={e => setAutoLookup(e.target.checked)} /> Automatically suggest missing albums online</label>}
      {!personal && <small className="inline-help">Online lookup sends song titles and artists to iTunes Search and, if needed, MusicBrainz. Review suggestions before uploading.</small>}
      <label className="file-picker">Choose audio files<input type="file" accept="audio/*,.m4a,.mp4" multiple disabled={busy || reading} onChange={selectFiles} /></label>
      {rows.length > 0 && <button type="button" className="button button-outline" disabled={busy || reading} onClick={analyzeAll}>Suggest audio moods for untagged tracks</button>}
      {rows.map((row, i) => <div className="bulk-row" key={i}><b>{row.file.name}</b><div className="form-grid">
        {["title", "artist", "album"].map(field => <label key={field}>{field[0].toUpperCase()+field.slice(1)}
          <input value={row[field]} required={field !== "album"} disabled={busy || reading || row.status === "Uploaded"} onChange={e => edit(i, field, e.target.value)} /></label>)}
      </div><MoodPicker value={row.moods || []} disabled={busy || reading || row.status === "Uploaded"} onChange={moods => setRows(old => old.map((r,n) => n === i ? { ...r, moods, moodSource: "reviewed" } : r))} />
        <button type="button" className="text-button pink-text" disabled={busy || reading || row.status === "Uploaded"} onClick={() => analyzeRow(i)}>Suggest audio mood</button>
        <small>{row.status}</small><p className="track-preview">{row.artist || "Unknown artist"} — {row.title || "Untitled"} · {row.album || "Album pending"}</p></div>)}
      {!personal && rows.length > 0 && <><button className="button button-outline" type="button" disabled={busy || reading} onClick={findAlbums}>Find missing albums online</button>
        <small>Review suggested album names before uploading. You can edit any field.</small></>}
      <button className="button button-pink" disabled={busy || reading || !rows.some(r => r.status !== "Uploaded")}>{busy ? "Working…" : "Upload selected tracks"}</button>
      {message && <p role="status">{message}</p>}
      <button type="button" className="button button-outline" onClick={() => go(personal ? "library" : "songs")}>Back to library</button>
    </form></div>;
}
