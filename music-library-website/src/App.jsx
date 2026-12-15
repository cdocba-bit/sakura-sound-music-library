import { CatalogManager } from "./CatalogManager.jsx";
import { shuffled, moodOptions, requestedMood } from "./listening.js";
import { BulkUpload, AccountManager, Analytics, OwnerOverview, ListenAssistant } from "./Advanced.jsx";
import { useEffect, useMemo, useRef, useState } from "react";
import { hasSupabase, supabase } from "./supabase.js";

const seedSongs = [
  { id: "s1", title: "Blinding Lights", artist: "The Weeknd", album: "After Hours", duration: "3:20", color: "cover-red", plays: 842, year: 2019 },
  { id: "s2", title: "Shape of You", artist: "Ed Sheeran", album: "÷ (Divide)", duration: "3:53", color: "cover-coral", plays: 716, year: 2017 },
  { id: "s3", title: "Levitating", artist: "Dua Lipa", album: "Future Nostalgia", duration: "3:23", color: "cover-lilac", plays: 604, year: 2020 },
  { id: "s4", title: "Someone Like You", artist: "Adele", album: "21", duration: "4:45", color: "cover-blue", plays: 489, year: 2011 },
  { id: "s5", title: "As It Was", artist: "Harry Styles", album: "Harry's House", duration: "2:47", color: "cover-yellow", plays: 451, year: 2022 },
  { id: "s6", title: "good 4 u", artist: "Olivia Rodrigo", album: "SOUR", duration: "2:58", color: "cover-green", plays: 390, year: 2021 },
  { id: "s7", title: "Watermelon Sugar", artist: "Harry Styles", album: "Fine Line", duration: "2:54", color: "cover-pink", plays: 332, year: 2019 },
  { id: "s8", title: "Stay", artist: "The Kid LAROI, Justin Bieber", album: "F*CK LOVE 3: OVER YOU", duration: "2:21", color: "cover-violet", plays: 298, year: 2021 },
];

const navUser = [
  ["home", "Home", "⌂"], ["search", "Search & Browse", "⌕"], ["library", "My Library", "▤"],
  ["playlists", "Playlists", "♫"], ["favorites", "Favorites", "♡"], ["history", "Listening History", "◷"], ["settings", "Profile & Settings", "⚙"], ["artists", "Artists", "♙"], ["albums", "Albums", "▣"],
];
const navAdmin = [
  ["overview", "Overview", "◫"], ["songs", "Music library", "♫"], ["upload", "Upload music", "↑"],
  ["review", "Upload review", "◉"], ["stats", "Analytics", "▥"], ["accounts", "Account management", "♙"],
];

function readStore(key, fallback) {
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) : fallback; }
  catch { return fallback; }
}
function writeStore(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* demo storage can be unavailable */ }
}
function Cover({ song, size = "normal" }) {
  return <div className={"cover " + (song?.color || "cover-pink") + " cover-" + size} aria-label={song?.title + " original artwork"}>
    <span className="cover-orbit" /><span className="cover-orbit cover-orbit-two" />
    <span className="cover-mark">{song?.title?.slice(0, 1) || "S"}</span>
  </div>;
}
function Brand({ compact = false }) {
  return <div className={"brand " + (compact ? "brand-compact" : "")}><span className="brand-mark">✿</span><span><strong>Sakura Sound</strong><small>MUSIC LIBRARY</small></span></div>;
}
function Icon({ children }) { return <span className="nav-icon" aria-hidden="true">{children}</span>; }

export default function App() {
  const [account, setAccount] = useState(() => readStore("sakura-session", null));
  const [page, setPage] = useState(() => readStore("sakura-session", null) ? "home" : "landing");
  const [authMode, setAuthMode] = useState("login");
  const [toast, setToast] = useState("");
  const [songs, setSongs] = useState(() => hasSupabase ? [] : readStore("sakura-songs", seedSongs));
  const [favorites, setFavorites] = useState(() => hasSupabase ? [] : readStore("sakura-favorites", ["s1", "s3", "s5"]));
  const [playlists, setPlaylists] = useState(() => hasSupabase ? [] : readStore("sakura-playlists", [
    { id: "p1", name: "Evening Drive", songs: ["s1", "s3", "s5"] },
    { id: "p2", name: "Soft Focus", songs: ["s4", "s2"] },
  ]));
  const [history, setHistory] = useState(() => hasSupabase ? [] : readStore("sakura-history", ["s1", "s2", "s3"]));
  const [currentSong, setCurrentSong] = useState(() => hasSupabase ? null : seedSongs[0]);
  const [audioUrl, setAudioUrl] = useState("");
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(() => {
    const savedVolume = Number(readStore("sakura-volume", 0.7));
    return Number.isFinite(savedVolume) ? Math.min(1, Math.max(0, savedVolume)) : 0.7;
  });
  const [progress, setProgress] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const audioRef = useRef(null);
  const queueRef = useRef([]);
  const queueIndex = useRef(-1);
  const playRequest = useRef(0);
  const [search, setSearch] = useState("");
  const [newPlaylist, setNewPlaylist] = useState("");
  const [profile, setProfile] = useState(() => readStore("sakura-profile", { name: "Alex Morgan", email: "alex@example.com" }));
  const [adminInvites, setAdminInvites] = useState(() => readStore("sakura-invites", [
    { name: "Tessa Reid", email: "tessa@musiclibrary.com", role: "Catalog Admin", status: "Invite pending" },
  ]));
  const [registeredUsers, setRegisteredUsers] = useState([]);
  const [deletingUserId, setDeletingUserId] = useState("");
  const [playbackStats, setPlaybackStats] = useState({ total: 0, top: [] });
  const [notice, setNotice] = useState("");
  const isAdmin = account?.role === "admin";
  const isMock = !hasSupabase;

  useEffect(() => {
    if (!hasSupabase || !account?.id) return undefined;
    function touch() {
      if (document.visibilityState === "visible") supabase.rpc("touch_listener_presence").then(() => {});
    }
    touch();
    const timer = window.setInterval(touch, 45000);
    document.addEventListener("visibilitychange", touch);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", touch); };
  }, [account?.id]);

  useEffect(() => { if (!hasSupabase) writeStore("sakura-songs", songs); }, [songs]);
  useEffect(() => { if (!hasSupabase) writeStore("sakura-favorites", favorites); }, [favorites]);
  useEffect(() => { if (!hasSupabase) writeStore("sakura-playlists", playlists); }, [playlists]);
  useEffect(() => { if (!hasSupabase) writeStore("sakura-history", history); }, [history]);
  useEffect(() => { writeStore("sakura-invites", adminInvites); }, [adminInvites]);
  useEffect(() => { writeStore("sakura-profile", profile); }, [profile]);
  useEffect(() => { writeStore("sakura-volume", volume); }, [volume]);

  useEffect(() => {
    if (!hasSupabase || account?.role !== "admin" || page !== "accounts") return undefined;
    let active = true;
    supabase.from("profiles").select("id, display_name, email, role, is_owner, created_at, email_confirmed_at")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setNotice(`Could not load registered accounts: ${error.message}`);
        else setRegisteredUsers(data || []);
      });
    return () => { active = false; };
  }, [account?.id, account?.role, page]);

  useEffect(() => {
    if (!hasSupabase || account?.role !== "admin" || !["overview", "stats"].includes(page)) return undefined;
    let active = true;
    supabase.from("listening_events").select("song_id").order("played_at", { ascending: false }).limit(5000)
      .then(({ data, error }) => {
        if (!active) return;
        if (error) { setNotice(`Could not load listening statistics: ${error.message}`); return; }
        const counts = new Map();
        (data || []).forEach((event) => counts.set(event.song_id, (counts.get(event.song_id) || 0) + 1));
        const top = [...counts.entries()].map(([id, plays]) => ({ song: songs.find((song) => song.id === id), plays }))
          .filter((entry) => entry.song).sort((a, b) => b.plays - a.plays).slice(0, 5);
        setPlaybackStats({ total: data?.length || 0, top });
      });
    return () => { active = false; };
  }, [account?.id, account?.role, page, songs]);

  useEffect(() => {
    if (!hasSupabase) return undefined;
    let active = true;
    supabase.from("songs").select("id, owner_id, title, artist_name, album_title, file_path, visibility, created_at, mood_tags, mood_source")
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) { setNotice(`Could not load songs: ${error.message}`); return; }
        setSongs((data || []).map((row) => ({
          id: row.id, title: row.title, artist: row.artist_name, album: row.album_title,
          duration: "--:--", color: "cover-violet", plays: 0,
          year: new Date(row.created_at).getFullYear(), private: row.visibility === "private",
          owner_id: row.owner_id, file_path: row.file_path, moods: row.mood_tags || [], moodSource: row.mood_source,
        })));
      });
    return () => { active = false; };
  }, [account?.id, account?.role]);

  useEffect(() => {
    if (!hasSupabase || !account?.id) return undefined;
    let active = true;
    Promise.all([
      supabase.from("user_favorites").select("song_id").eq("user_id", account.id),
      supabase.from("user_playlists").select("id, name, song_ids, created_at").eq("user_id", account.id).order("created_at", { ascending: false }),
      supabase.from("listening_events").select("song_id").eq("user_id", account.id).order("played_at", { ascending: false }).limit(100),
    ]).then(([favoriteResult, playlistResult, historyResult]) => {
      if (!active) return;
      const failed = favoriteResult.error || playlistResult.error || historyResult.error;
      if (failed) { setNotice(`Could not load your saved music: ${failed.message}`); return; }
      setFavorites((favoriteResult.data || []).map((row) => row.song_id));
      setPlaylists((playlistResult.data || []).map((row) => ({ id: row.id, name: row.name, songs: row.song_ids || [] })));
      setHistory((historyResult.data || []).map((row) => row.song_id));
    });
    return () => { active = false; };
  }, [account?.id]);

  useEffect(() => {
    if (!hasSupabase) return undefined;
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active && data.session) loadSupabaseAccount(data.session.user);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (session?.user && (event === "INITIAL_SESSION" || event === "SIGNED_IN" || event === "USER_UPDATED")) {
        const user = session.user;
        window.setTimeout(() => { if (active) loadSupabaseAccount(user); }, 0);
      } else if (event === "SIGNED_OUT") {
        loadedAccountId.current = null; setAccount(null); setPage("landing");
      }
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!playing || hasSupabase) return undefined;
    const timer = window.setInterval(() => setProgress((p) => p >= 100 ? 0 : p + 0.15), 1000);
    return () => window.clearInterval(timer);
  }, [playing]);

  useEffect(() => {
    if (!hasSupabase || !audioRef.current) return;
    audioRef.current.volume = volume;
    if (!playing) { audioRef.current.pause(); return; }
    if (!audioUrl) return;
    audioRef.current.play().catch(() => { setPlaying(false); setNotice("Your browser could not play this audio file. Try another supported audio format."); });
  }, [audioUrl, playing, volume]);

  const loadedAccountId = useRef(null);
  async function loadSupabaseAccount(authUser) {
    const { data } = await supabase.from("profiles").select("display_name, role, is_owner").eq("id", authUser.id).maybeSingle();
    const next = { id: authUser.id, email: authUser.email, name: data?.display_name || authUser.user_metadata?.full_name || "Music fan", role: data?.role || "user", is_owner: Boolean(data?.is_owner) };
    const isNewAccount = loadedAccountId.current !== next.id;
    loadedAccountId.current = next.id;
    setAccount(next); setProfile({ name: next.name, email: next.email });
    if (isNewAccount) {
      let saved = "";
      try { saved = sessionStorage.getItem("sakura-page-" + next.id) || ""; } catch {}
      const allowed = (next.role === "admin" ? navAdmin : navUser).map(item => item[0]);
      if (next.role !== "admin") allowed.push("player", "upload", "editProfile", "changePassword", "playlistEditor", "albums");
      else allowed.push("player");
      setPage(allowed.includes(saved) ? saved : next.role === "admin" ? "overview" : "home");
    }
  }

  function notify(message) {
    setToast(message);
    window.setTimeout(() => setToast(""), 2800);
  }
  useEffect(() => {
    if (account?.id && !["landing", "auth"].includes(page)) {
      try { sessionStorage.setItem("sakura-page-" + account.id, page); } catch {}
    }
  }, [account?.id, page]);
  function go(next) { setNotice(""); if (next === "search") setSearch(""); setPage(next); window.scrollTo({ top: 0, behavior: "auto" }); }
  function openAuth(mode) { setAuthMode(mode); setNotice(""); setPage("auth"); }
  function seekProgress(value) {
    setProgress(value);
    if (audioRef.current && Number.isFinite(audioRef.current.duration)) audioRef.current.currentTime = audioRef.current.duration * value / 100;
  }
  function playRandomSong() {
    const queue = shuffled(songs);
    if (queue.length) playSong(queue[0], { queue });
  }
  function playAdjacent(direction, automatic = false) {
    const queue = queueRef.current;
    const index = queueIndex.current + direction;
    if (!queue.length || index < 0 || index >= queue.length) {
      if (automatic) { setPlaying(false); setProgress(100); }
      return;
    }
    playSong(queue[index], { keepQueue: true, index, stay: automatic });
  }
  function signOut() {
    loadedAccountId.current = null; ++playRequest.current;
    queueRef.current = []; queueIndex.current = -1;
    setAudioUrl(""); setCurrentSong(null);
    if (hasSupabase) supabase.auth.signOut();
    sessionStorage.removeItem("sakura-session"); localStorage.removeItem("sakura-session");
    setAccount(null); setPage("landing"); setPlaying(false); notify("You are signed out.");
  }
  function setSession(next) {
    setAccount(next); sessionStorage.setItem("sakura-session", JSON.stringify(next));
    if (isMock) localStorage.setItem("sakura-session", JSON.stringify(next));
    go(next.role === "admin" ? "overview" : "home");
  }

  async function submitAuth(event) {
    event.preventDefault(); setNotice("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "").trim().toLowerCase();
    const password = String(form.get("password") || "");
    const name = String(form.get("name") || "").trim();
    const confirm = String(form.get("confirm") || "");
    const requestedRole = authMode === "admin" ? "admin" : "user";
    if (authMode === "signup" && password !== confirm) { setNotice("Your passwords do not match."); return; }
    if (hasSupabase) {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name } } });
        if (error) { setNotice(error.message); return; }
        setNotice("Account created. Check your email if confirmation is enabled, then sign in.");
        setAuthMode("login"); return;
      }
      if (authMode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        setNotice(error ? error.message : "If the email is registered, a password reset link has been sent."); return;
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) { setNotice(error.message); return; }
      const { data: roleInfo } = await supabase.from("profiles").select("display_name, role, is_owner").eq("id", data.user.id).maybeSingle();
      if (!roleInfo) { await supabase.auth.signOut(); setNotice("Could not load your account profile. Try signing in again."); return; }
      const role = roleInfo.role || "user";
      if (requestedRole === "admin" && role !== "admin") { await supabase.auth.signOut(); setNotice("This account does not have administrator access."); return; }
      setSession({ id: data.user.id, email, name: roleInfo?.display_name || name || "Music fan", role, is_owner: Boolean(roleInfo?.is_owner) });
      return;
    }
    if (authMode === "forgot") { setNotice("Demo mode: reset links are simulated. Add Supabase settings for real email recovery."); return; }
    if (authMode === "signup") {
      const mock = readStore("sakura-demo-users", []);
      if (mock.some((item) => item.email === email)) { setNotice("That email already has a demo account. Please sign in."); return; }
      mock.push({ email, name }); writeStore("sakura-demo-users", mock);
      setProfile({ name, email }); setSession({ email, name, role: "user" }); notify("Welcome to Sakura Sound!"); return;
    }
    if (email === "owner@sakurasound.demo" && password === "demo123") {
      setSession({ email, name: "Alex Morgan", role: "admin" }); return;
    }
    const known = readStore("sakura-demo-users", []).find((item) => item.email === email);
    if (!known) { setNotice("Create a demo account first, or use alex@example.com for the sample user login."); return; }
    setProfile({ name: known.name, email }); setSession({ email, name: known.name, role: "user" });
  }

  async function playSong(song, options = {}) {
    if (!song) return;
    const request = ++playRequest.current;
    if (hasSupabase) {
      if (!song.file_path) { setNotice("This song has no uploaded audio file."); return; }
      const { data, error } = await supabase.storage.from("music-files").createSignedUrl(song.file_path, 3600);
      if (request !== playRequest.current) return;
      if (error) { setNotice(`Could not open this audio file: ${error.message}`); setPlaying(false); return; }
      if (audioRef.current && audioUrl === data.signedUrl) {
        audioRef.current.currentTime = 0;
        audioRef.current.play().catch(() => {});
      }
      setAudioUrl(data.signedUrl);
      if (account?.id) supabase.from("listening_events").insert({ user_id: account.id, song_id: song.id }).then(({ error: eventError }) => {
        if (eventError) setNotice(`Could not save listening history: ${eventError.message}`);
      });
    }
    if (!options.keepQueue) {
      const source = options.queue?.length ? options.queue : songs;
      const unique = [...new Map(source.map(s => [s.id, s])).values()];
      const at = unique.findIndex(s => s.id === song.id);
      queueRef.current = at >= 0 ? unique : [song];
      queueIndex.current = at >= 0 ? at : 0;
    } else queueIndex.current = options.index;
    setCurrentSong(song); setElapsedSeconds(0); setProgress(0); setPlaying(true);
    setHistory(previous => [song.id, ...previous.filter(id => id !== song.id)].slice(0, 100));
    if (!options.stay) go("player");
  }
  async function toggleFavorite(id) {
    const alreadyFavorite = favorites.includes(id);
    if (hasSupabase) {
      const result = alreadyFavorite
        ? await supabase.from("user_favorites").delete().eq("user_id", account.id).eq("song_id", id)
        : await supabase.from("user_favorites").insert({ user_id: account.id, song_id: id });
      if (result.error) { setNotice(`Could not update favorite: ${result.error.message}`); return; }
    }
    setFavorites((previous) => alreadyFavorite ? previous.filter((x) => x !== id) : [id, ...previous]);
    notify(alreadyFavorite ? "Removed from favorites." : "Added to favorites.");
  }
  async function createPlaylist(event) {
    event.preventDefault(); const name = newPlaylist.trim(); if (!name) return;
    if (hasSupabase) {
      const { data, error } = await supabase.from("user_playlists").insert({ user_id: account.id, name, song_ids: [] }).select("id, name, song_ids").single();
      if (error) { setNotice(`Could not create playlist: ${error.message}`); return; }
      setPlaylists((previous) => [{ id: data.id, name: data.name, songs: data.song_ids || [] }, ...previous]);
    } else setPlaylists((previous) => [...previous, { id: "p" + Date.now(), name, songs: [] }]);
    setNewPlaylist(""); notify("Playlist created.");
  }
  async function updatePlaylistSongs(playlistId, songIds) {
    if (hasSupabase) {
      const { error } = await supabase.from("user_playlists").update({ song_ids: songIds }).eq("id", playlistId).eq("user_id", account.id);
      if (error) { setNotice(`Could not update playlist: ${error.message}`); return; }
    }
    setPlaylists((old) => old.map((playlist) => playlist.id === playlistId ? { ...playlist, songs: songIds } : playlist));
  }
  async function deletePlaylist(playlistId) {
    if (!window.confirm("Delete this playlist?")) return;
    if (hasSupabase) {
      const { error } = await supabase.from("user_playlists").delete().eq("id", playlistId).eq("user_id", account.id);
      if (error) { setNotice(`Could not delete playlist: ${error.message}`); return; }
    }
    setPlaylists((old) => old.filter((playlist) => playlist.id !== playlistId));
    notify("Playlist deleted.");
  }
  async function uploadSong(event, admin = false) {
    event.preventDefault(); setNotice("");
    const formElement = event.currentTarget; const form = new FormData(formElement); const file = form.get("file");
    const title = String(form.get("title") || file?.name?.replace(/\.[^.]+$/, "") || "New song").trim();
    const artist = String(form.get("artist") || (admin ? "New artist" : profile.name)).trim();
    const album = String(form.get("album") || "Personal uploads").trim();
    let newSong = { id: "u" + Date.now(), title, artist, album, duration: "--:--", color: "cover-violet", plays: 0, year: new Date().getFullYear(), private: !admin };
    if (hasSupabase) {
      if (!file || !file.name) { setNotice("Choose an audio file first."); return; }
      const filePath = (account?.id || "library") + "/" + Date.now() + "-" + file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const { error: uploadError } = await supabase.storage.from("music-files").upload(filePath, file, { upsert: false });
      if (uploadError) { setNotice(uploadError.message); return; }
      const { data, error } = await supabase.from("songs").insert({ owner_id: admin ? null : account?.id, title, artist_name: artist, album_title: album, file_path: filePath, visibility: admin ? "public" : "private" }).select().single();
      if (error) {
        await supabase.storage.from("music-files").remove([filePath]);
        setNotice(error.message); return;
      }
      newSong = { ...newSong, id: data.id, file_path: data.file_path, owner_id: data.owner_id };
    } else if (!file || !file.name) { setNotice("Choose a sample file to simulate the upload."); return; }
    setSongs((previous) => [newSong, ...previous]);
    formElement.reset(); notify(hasSupabase ? "Song and audio file saved to the library." : "Song details added. Playback remains simulated in this version."); go(admin ? "songs" : "library");
  }
  async function saveProfile(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const next = { name: String(form.get("name") || "").trim(), email: String(form.get("email") || "").trim() };
    setProfile(next);
    if (hasSupabase && account?.id) {
      const { error } = await supabase.from("profiles").update({ display_name: next.name }).eq("id", account.id);
      if (error) { setNotice(error.message); return; }
      if (next.email !== account.email) {
        const { error: emailError } = await supabase.auth.updateUser({ email: next.email });
        if (emailError) { setNotice(emailError.message); return; }
        setNotice("Your name is saved. Confirm the email change using the message sent to your new address.");
        go("settings"); return;
      }
    }
    setAccount((old) => old ? { ...old, name: next.name, email: next.email } : old);
    if (!hasSupabase) writeStore("sakura-session", { ...account, name: next.name, email: next.email });
    notify("Profile updated."); go("settings");
  }
  async function savePassword(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || ""); const confirm = String(form.get("confirm") || "");
    if (password.length < 8) { setNotice("Use at least 8 characters."); return; }
    if (password !== confirm) { setNotice("Your new passwords do not match."); return; }
    if (hasSupabase) { const { error } = await supabase.auth.updateUser({ password }); if (error) { setNotice(error.message); return; } }
    setNotice(""); notify(hasSupabase ? "Password changed." : "Demo mode: password change is simulated."); go("settings");
  }
  async function changeCatalogRole(user) {
    if (!hasSupabase || !account?.is_owner) return;
    const makeAdmin = user.role !== "admin";
    const action = makeAdmin ? "give administrator access to" : "remove administrator access from";
    if (!window.confirm(`Are you sure you want to ${action} ${user.email}?`)) return;
    const { error } = await supabase.rpc("set_catalog_admin", { target_user_id: user.id, make_admin: makeAdmin });
    if (error) { setNotice(`Could not change account access: ${error.message}`); return; }
    setRegisteredUsers((items) => items.map((item) => item.id === user.id ? { ...item, role: makeAdmin ? "admin" : "user" } : item));
    notify(makeAdmin ? "Administrator access granted." : "Administrator access removed.");
  }
  async function deleteRegisteredUser(user) {
    if (!hasSupabase || !account?.is_owner || !user || user.is_owner) return;
    const confirmed = window.confirm(`Permanently delete ${user.email || user.display_name || "this account"}? Their profile, playlists, favorites, and listening history will also be removed. This cannot be undone.`);
    if (!confirmed) return;
    setDeletingUserId(user.id);
    const { error } = await supabase.rpc("delete_library_account", { target_user_id: user.id });
    setDeletingUserId("");
    if (error) { setNotice(`Could not delete account: ${error.message}`); return; }
    setRegisteredUsers((items) => items.filter((item) => item.id !== user.id));
    notify("Account deleted.");
  }
  function addInvite(event) {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    const invite = { name: String(form.get("name") || "").trim(), email: String(form.get("email") || "").trim(), role: String(form.get("role") || "Catalog Admin"), status: "Invite pending" };
    if (!invite.name || !invite.email) { setNotice("Enter a name and email address."); return; }
    setAdminInvites((previous) => [{ ...invite, created: new Date().toLocaleDateString() }, ...previous]);
    go("accounts");
    setNotice(hasSupabase ? "Invite saved as pending. Sending real admin invitations needs a secure server function." : "Demo invite added. No real email was sent.");
  }
  async function saveSong(songId, values) {
    if (hasSupabase) {
      const { error } = await supabase.from("songs").update({ title: values.title, artist_name: values.artist, album_title: values.album,
        ...(values.moods ? { mood_tags: values.moods, mood_source: values.moodSource || "reviewed" } : {}) }).eq("id", songId);
      if (error) { setNotice(`Could not save song: ${error.message}`); return false; }
    }
    setSongs((items) => items.map((song) => song.id === songId ? { ...song, ...values } : song));
    setNotice(""); notify("Song details saved."); return true;
  }
  async function deleteSong(songId) {
    const song = songs.find((item) => item.id === songId);
    if (!song || !window.confirm(`Permanently remove “${song.title}” and its uploaded audio file?`)) return false;
    if (hasSupabase) {
      if (song.file_path) {
        const { error: fileError } = await supabase.storage.from("music-files").remove([song.file_path]);
        if (fileError) { setNotice(`Could not remove audio file: ${fileError.message}`); return false; }
      }
      const { error } = await supabase.from("songs").delete().eq("id", songId);
      if (error) { setNotice(`Could not remove song: ${error.message}`); return false; }
    }
    setSongs((items) => items.filter((item) => item.id !== songId));
    setFavorites((items) => items.filter((id) => id !== songId));
    setHistory((items) => items.filter((id) => id !== songId));
    setPlaylists((items) => items.map((list) => ({ ...list, songs: list.songs.filter((id) => id !== songId) })));
    queueRef.current = []; queueIndex.current = -1;
    setCurrentSong((current) => current?.id === songId ? null : current);
    if (currentSong?.id === songId) { setAudioUrl(""); setPlaying(false); }
    setNotice(""); notify(hasSupabase ? "Song and audio file removed from the library." : "Song removed from this browser's demo catalog.");
    return true;
  }
  function revokeInvite(email) {
    const invitation = adminInvites.find((item) => item.email === email && item.status === "Invite pending");
    if (!invitation || !window.confirm(`Remove the demo invitation for ${invitation.email}?`)) return;
    setAdminInvites((items) => items.filter((item) => item.email !== email));
    notify("Pending demo invitation removed. No real admin account was changed.");
  }
  function addAdminSong(event) { uploadSong(event, true); }

  const displayedSongs = useMemo(() => {
    if (!search.trim()) return songs;
    const q = search.toLowerCase();
    return songs.filter((song) => [song.title, song.artist, song.album].join(" ").toLowerCase().includes(q));
  }, [songs, search]);
  const albums = useMemo(() => [...new Map(songs.map((song) => [JSON.stringify([song.artist?.toLowerCase(), song.album?.toLowerCase()]), song])).values()], [songs]);
  const userName = account?.name || profile.name || "Music fan";

  if (page === "landing") return <Landing songs={songs} onLogin={() => openAuth("login")} onSignup={() => openAuth("signup")} onAdmin={() => openAuth("login")} onBrowse={() => openAuth("login")} />;
  if (page === "auth") return <AuthPage mode={authMode} setMode={setAuthMode} submit={submitAuth} notice={notice} setNotice={setNotice} onBack={() => go("landing")} />;

  return <div className="app-shell">
    {hasSupabase && <audio ref={audioRef} src={audioUrl || undefined} style={{ display: "none" }} onTimeUpdate={(event) => { const audio = event.currentTarget; setElapsedSeconds(audio.currentTime || 0); if (audio.duration) setProgress(audio.currentTime / audio.duration * 100); }} onLoadedMetadata={(event) => { const seconds = Math.floor(event.currentTarget.duration || 0); if (currentSong && seconds) setCurrentSong((song) => song ? { ...song, duration: formatTime(seconds) } : song); }} onEnded={() => playAdjacent(1, true)} onError={() => { setPlaying(false); setNotice("The audio file could not be loaded. Check that it is a supported audio file and still exists in Supabase Storage."); }} />}
    <aside className="sidebar">
      <Brand />
      <div className="sidebar-label">{isAdmin ? "ADMIN CONSOLE" : "YOUR SPACE"}</div>
      <nav>{(isAdmin ? navAdmin : navUser).map(([key, label, icon]) => <button key={key} className={"nav-item " + (page === key ? "active" : "")} onClick={() => go(key)}><Icon>{icon}</Icon><span>{label}</span></button>)}</nav>
      <div className="sidebar-bottom">
        <div className="demo-badge">{isMock ? "DEMO MODE · LOCAL DATA" : "CONNECTED LIBRARY"}</div>
        <button className="nav-item switch-item" onClick={signOut}><Icon>↗</Icon><span>Sign out</span></button>
        <div className="sidebar-user"><span className="avatar">{userName.slice(0, 1).toUpperCase()}</span><span><b>{userName}</b><small>{isAdmin ? "Library Owner" : "Listener"}</small></span></div>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="topbar-tag">Good music, good mood.</div><label className="global-search"><span>⌕</span><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search songs, artists, albums" onFocus={() => !isAdmin && page !== "search" && go("search")} /></label><button className="avatar top-avatar" onClick={() => go(isAdmin ? "accounts" : "settings")}>{userName.slice(0, 1).toUpperCase()}</button></header>
      <div className="demo-banner"><span>{isMock ? "Demo build" : "Connected library"}</span> {isMock ? "This local preview uses sample data. Connect Supabase before presenting it." : "Accounts, songs, uploads, playlists, favorites, listening history, playback, and play statistics use Supabase. The Library Owner manages admin access after registration."}</div>
      {isAdmin && page !== "player" ? <AdminPage playSong={playSong} onMoodSaved={(id, moods, moodSource) => setSongs(old => old.map(s => s.id === id ? { ...s, moods, moodSource } : s))} onAdded={(song) => setSongs(old => [song, ...old])} page={page} songs={songs} invites={adminInvites} registeredUsers={registeredUsers} deletingUserId={deletingUserId} playbackStats={playbackStats} isOwner={Boolean(account?.is_owner)} changeCatalogRole={changeCatalogRole} deleteRegisteredUser={deleteRegisteredUser} go={go} notify={notify} notice={notice} setNotice={setNotice} addSong={addAdminSong} addInvite={addInvite} saveSong={saveSong} deleteSong={deleteSong} revokeInvite={revokeInvite} /> : <UserPage onAdded={(song) => setSongs(old => [song, ...old])} connected={hasSupabase} page={page} songs={songs} displayedSongs={displayedSongs} albums={albums} favorites={favorites} playlists={playlists} setPlaylists={setPlaylists} updatePlaylistSongs={updatePlaylistSongs} deletePlaylist={deletePlaylist} history={history} profile={profile} userName={userName} currentSong={currentSong} playing={playing} progress={progress} elapsedSeconds={elapsedSeconds} volume={volume} setVolume={setVolume} search={search} setSearch={setSearch} go={go} playSong={playSong} playRandomSong={playRandomSong} playAdjacent={playAdjacent} toggleFavorite={toggleFavorite} setPlaying={setPlaying} setProgress={seekProgress} newPlaylist={newPlaylist} setNewPlaylist={setNewPlaylist} createPlaylist={createPlaylist} uploadSong={uploadSong} saveProfile={saveProfile} savePassword={savePassword} notice={notice} setNotice={setNotice} notify={notify} signOut={signOut} />}
      {currentSong && <PlayerBar song={currentSong} playing={playing} setPlaying={setPlaying} progress={progress} elapsedSeconds={elapsedSeconds} setProgress={seekProgress} volume={volume} setVolume={setVolume} onPrevious={() => playAdjacent(-1)} onNext={() => playAdjacent(1)} go={() => go("player")} />}
      {isAdmin && <nav className="mobile-nav admin-mobile-nav">{navAdmin.map(([key,label,icon]) => <button key={key} className={page === key ? "active" : ""} onClick={() => go(key)}><Icon>{icon}</Icon><small>{label.split(" ")[0]}</small></button>)}</nav>}
      {!isAdmin && <nav className="mobile-nav">{navUser.slice(0, 5).map(([key, label, icon]) => <button key={key} className={page === key ? "active" : ""} onClick={() => go(key)}><Icon>{icon}</Icon><small>{label.split(" ")[0]}</small></button>)}</nav>}
    </main>
    {toast && <div className="toast">✓ &nbsp;{toast}</div>}
  </div>;
}

function Landing({ songs, onLogin, onSignup, onAdmin, onBrowse }) {
  const featuredSongs = songs.slice(0, 5);
  const heroSong = featuredSongs[0];
  return <div className="landing">
    <header className="landing-header"><Brand compact /><nav><button className="text-button" onClick={onLogin}>Log in</button><button className="button button-pink button-small" onClick={onSignup}>Create account</button></nav></header>
    <section className="landing-hero"><div className="hero-copy"><span className="eyebrow"><i /> YOUR MUSIC, YOUR MOOD</span><h1>Find the feeling<br />in every <em>song.</em></h1><p>A personal library for the songs you love. Save favorites, build playlists, and keep your music close.</p><div className="hero-actions"><button className="button button-pink" onClick={onSignup}>Create your account <span>→</span></button><button className="button button-outline" onClick={onBrowse}>Explore the library</button></div><div className="hero-note"><span className="mini-avatars"><b>A</b><b>M</b><b>J</b></span><span>Made for the music you keep coming back to.</span></div></div>
      <div className="hero-art"><div className="hero-glow" /><div className="hero-disc"><div /><span>✿</span></div><div className="floating-card floating-one">{heroSong ? <><Cover song={heroSong} size="small"/><span><b>{heroSong.title}</b><small>{heroSong.artist}</small></span></> : <span><b>Your library</b><small>Sign in to get started</small></span>}<button onClick={onBrowse}>▶</button></div><div className="floating-card floating-two"><span className="wave-bars"><i/><i/><i/><i/><i/><i/><i/></span><span><b>Your next favorite</b><small>is one click away</small></span></div><div className="hero-spark spark-one">✦</div><div className="hero-spark spark-two">✧</div></div>
    </section>
    <section className="landing-library"><div className="section-heading"><div><span className="eyebrow">SHARED LIBRARY</span><h2>Songs added by the Library Owner.</h2></div><button className="text-button pink-text" onClick={onBrowse}>Sign in to listen →</button></div>{featuredSongs.length ? <div className="landing-covers">{featuredSongs.map((song) => <button className="landing-song" key={song.id} onClick={onBrowse}><Cover song={song} /><b>{song.title}</b><small>{song.artist}</small></button>)}</div> : <EmptyState title="The catalog is ready" text="Public songs will appear here when the Library Owner uploads them." />}</section>
    <footer className="landing-footer"><span>© Sakura Sound · Music Library</span><span>Sign in to listen and save your music.</span></footer>
  </div>;
}

function AuthPage({ mode, setMode, submit, notice, setNotice, onBack }) {
  const [showPassword, setShowPassword] = useState(false);
  const title = mode === "signup" ? "Create your account" : mode === "forgot" ? "Reset your password" : mode === "admin" ? "Admin sign in" : "Welcome back";
  const description = mode === "signup" ? "Add your details and start building your library." : mode === "forgot" ? "We’ll send a reset link if we find that email." : mode === "admin" ? "Sign in to manage the music library." : "Your next favorite song is waiting.";
  return <div className="auth-page"><button className="auth-back" onClick={onBack}>← Back to Sakura Sound</button><div className="auth-card"><Brand compact /><div className="auth-title"><span className="eyebrow">{mode === "admin" ? "LIBRARY OWNER" : "YOUR MUSIC SPACE"}</span><h1>{title}</h1><p>{description}</p></div>
    <form onSubmit={submit} className="form-stack">
      {mode === "signup" && <label>Full name<input name="name" placeholder="Alex Morgan" autoComplete="name" required /></label>}
      <label>Email address<input name="email" placeholder="alex@example.com" type="email" autoComplete="email" required /></label>
      {mode !== "forgot" && <label>Password<div className="password-field"><input name="password" type={showPassword ? "text" : "password"} placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : undefined} required /><button type="button" onClick={() => setShowPassword(!showPassword)}>{showPassword ? "Hide" : "Show"}</button></div></label>}
      {mode === "signup" && <label>Confirm password<input name="confirm" type={showPassword ? "text" : "password"} placeholder="Enter password again" autoComplete="new-password" minLength="8" required /></label>}
      {mode === "login" && <button type="button" className="text-button forgot-link" onClick={() => { setMode("forgot"); setNotice(""); }}>Forgot password?</button>}
      {notice && <div className="form-notice">{notice}</div>}
      <button className="button button-pink button-full" type="submit">{mode === "signup" ? "Create account" : mode === "forgot" ? "Send reset link" : mode === "admin" ? "Sign in to Admin" : "Sign in"}</button>
    </form>
    {mode === "login" && !hasSupabase && <div className="demo-hint"><b>Local admin demo</b><span>owner@sakurasound.demo</span><span>Password: demo123</span></div>}
    <div className="auth-switch">{mode === "signup" ? <>Already have an account? <button onClick={() => setMode("login")}>Log in</button></> : mode === "forgot" ? <>Remembered it? <button onClick={() => setMode("login")}>Back to sign in</button></> : mode === "admin" ? <>Listener account? <button onClick={() => setMode("login")}>User sign in</button></> : <>New to Sakura Sound? <button onClick={() => setMode("signup")}>Create account</button></>}</div>
    {!hasSupabase && <p className="auth-footnote">This first build uses local demo data. Passwords are not saved in demo mode.</p>}
  </div></div>;
}

function PageTitle({ eyebrow, title, subtitle, action }) { return <div className="page-title-row"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>{action}</div>; }
function SongRow({ song, index, favorite, onFavorite, onPlay, admin = false, onEdit }) {
  return <div className="song-row"><span className="song-index">{String(index + 1).padStart(2, "0")}</span><button className="song-art-button" onClick={() => onPlay(song)}><Cover song={song} size="tiny" /></button><div className="song-main"><b>{song.title}</b><small>{song.artist}</small></div><span className="song-album">{song.album}</span><span className="song-duration">{song.duration}</span>{admin ? <button className="icon-button" onClick={() => onEdit(song)} title="Edit song">✎</button> : <button className={"icon-button favorite-button " + (favorite ? "is-favorite" : "")} onClick={() => onFavorite(song.id)} title={favorite ? "Remove favorite" : "Add favorite"}>{favorite ? "♥" : "♡"}</button>}<button className="play-row" onClick={() => onPlay(song)}>▶</button></div>;
}
function SongCards({ songs, playSong, toggleFavorite, favorites, limit }) {
  return <div className="song-cards">{songs.slice(0, limit || songs.length).map((song) => <article className="song-card" key={song.id}><button className="cover-wrap" onClick={() => playSong(song)}><Cover song={song} /><span className="cover-play">▶</span></button><div className="song-card-meta"><div><b>{song.title}</b><small>{song.artist}</small></div><button className={"icon-button favorite-button " + (favorites.includes(song.id) ? "is-favorite" : "")} onClick={() => toggleFavorite(song.id)}>{favorites.includes(song.id) ? "♥" : "♡"}</button></div></article>)}</div>;
}

function UserPage(props) {
  const { connected, page, songs, displayedSongs, albums, favorites, playlists, history, profile, userName, currentSong, playing, progress, elapsedSeconds, volume, setVolume, search, setSearch, go, playSong: startSong, playRandomSong, playAdjacent, toggleFavorite, setPlaying, setProgress, newPlaylist, setNewPlaylist, createPlaylist, updatePlaylistSongs, deletePlaylist, uploadSong, saveProfile, savePassword, notice, setNotice, notify } = props;
  const [editingSong, setEditingSong] = useState(null);
  const [newTitle, setNewTitle] = useState("");
  const [selectedArtist, setSelectedArtist] = useState(null);
  const [selectedAlbum, setSelectedAlbum] = useState(null);
  const [searchFilter, setSearchFilter] = useState("All");
  function shuffleCollection(collection) {
    const queue = shuffled(collection);
    if (queue.length) startSong(queue[0], { queue });
  }
  function playSong(song) {
    let queue = songs;
    if (page === "favorites") queue = songs.filter(s => favorites.includes(s.id));
    if (page === "history") queue = [...new Set(history)].map(id => songs.find(s => s.id === id)).filter(Boolean);
    if (page === "playlists" && editingSong) queue = editingSong.songs.map(id => songs.find(s => s.id === id)).filter(Boolean);
    if (page === "artists" && selectedArtist) queue = songs.filter(s => s.artist?.toLowerCase() === selectedArtist);
    if (page === "albums" && selectedAlbum) queue = songs.filter(s => JSON.stringify([s.artist, s.album]) === selectedAlbum);
    if (page === "search") queue = displayedSongs;
    startSong(song, { queue });
  }
  const isFiltered = search.trim().length > 0;
  const personalSongs = songs.filter((song) => song.private);
  const favoriteSongs = songs.filter((song) => favorites.includes(song.id));
  const historySongs = [...new Set(history)].map((id) => songs.find((song) => song.id === id)).filter(Boolean);
  const availablePlaylistSongs = (list) => [...new Set(list.songs)].map((id) => songs.find((song) => song.id === id)).filter(Boolean);
  const recentSongs = [...new Map(historySongs.map((song) => [song.id, song])).values()];
  const filtered = isFiltered ? displayedSongs : songs;
  function savePlaylist(event) { createPlaylist(event); }
  async function addToPlaylist(songId, playlistId) {
    const selectedPlaylist = playlists.find((playlist) => playlist.id === playlistId);
    if (!selectedPlaylist) return;
    const songIds = [...new Set([...selectedPlaylist.songs, songId])];
    await updatePlaylistSongs(playlistId, songIds);
    setEditingSong({ ...selectedPlaylist, songs: songIds });
    notify("Added to playlist.");
  }
  const title = isFiltered ? "Search results" : ({home:"Good evening",search:"Search & Browse",library:"My Library",playlists:"Your playlists",favorites:"Favorites",history:"Listening history",settings:"Profile & Settings",editProfile:"Edit profile",changePassword:"Change password",upload:"Upload personal music",player:"Now playing",playlistEditor:"Playlist editor"}[page] || "Music Library");
  if (page === "upload") return <BulkUpload personal onAdded={props.onAdded} go={go} />;
  if (page === "editProfile") return <div className="content"><PageTitle eyebrow="ACCOUNT SETTINGS" title="Edit profile" subtitle="Update your name and email address." /><form className="panel edit-form" onSubmit={saveProfile}><div className="profile-form-header"><span className="avatar avatar-large">{userName.slice(0,1)}</span><div><b>{userName}</b><small>Listener account</small></div></div><label>Display name<input name="name" defaultValue={profile.name} required /></label><label>Email address<input name="email" type="email" defaultValue={profile.email} required /></label><p className="inline-help">If you change your email, you may need to confirm the new address.</p>{notice && <div className="form-notice">{notice}</div>}<div className="button-row"><button className="button button-pink" type="submit">Save profile</button><button className="button button-outline" type="button" onClick={() => go("settings")}>Cancel</button></div></form></div>;
  if (page === "changePassword") return <div className="content"><PageTitle eyebrow="ACCOUNT SETTINGS" title="Change password" subtitle="Keep your account secure." /><form className="panel edit-form" onSubmit={savePassword}><label>Current password<input type="password" autoComplete="current-password" required /></label><label>New password<input name="password" type="password" minLength="8" autoComplete="new-password" required /></label><label>Confirm new password<input name="confirm" type="password" minLength="8" autoComplete="new-password" required /></label><p className="inline-help">Use at least 8 characters. Your password is never shown in the interface.</p>{notice && <div className="form-notice">{notice}</div>}<div className="button-row"><button className="button button-pink" type="submit">Save new password</button><button className="button button-outline" type="button" onClick={() => go("settings")}>Cancel</button></div></form></div>;
  if (page === "settings") return <div className="content"><PageTitle eyebrow="YOUR ACCOUNT" title="Profile & Settings" subtitle="Manage your profile and account preferences." /><div className="settings-grid"><div className="panel profile-summary"><span className="avatar avatar-xl">{userName.slice(0,1)}</span><div><h2>{userName}</h2><p>{profile.email}</p><button className="button button-outline button-small" onClick={() => go("editProfile")}>Edit profile</button></div></div><div className="panel settings-panel"><h2>Account settings</h2><p className="inline-help">Your personal uploads, favorites, playlists, and listening history are saved to your account.</p><SettingRow label="Password & security" value="Change password" onClick={() => go("changePassword")} /><button className="button button-outline signout-button" onClick={props.signOut}>Sign out</button></div></div></div>;
  if (page === "player") return <div className="content player-page"><PageTitle eyebrow="NOW PLAYING" title="Your music, in the moment." subtitle={connected ? "Playing audio stored in your library." : "Playback is simulated in this demo."} />{notice && <div className="form-notice" role="alert">{notice}</div>}<div className="panel now-playing"><Cover song={currentSong} size="large" /><div className="now-playing-info"><span className="eyebrow">SAKURA SOUND RADIO</span><h2>{currentSong?.title || "Select a song"}</h2><p>{currentSong?.artist} · {currentSong?.album}</p><input className="progress-range" type="range" min="0" max="100" value={progress} onChange={(e) => setProgress(Number(e.target.value))} /><div className="progress-times"><span>{formatTime(elapsedSeconds)}</span><span>{currentSong?.duration || "0:00"}</span></div><div className="player-controls"><button onClick={() => playAdjacent(-1)} aria-label="Previous song">⏮</button><button className="big-play" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play"}>{playing ? "Ⅱ" : "▶"}</button><button onClick={() => playAdjacent(1)} aria-label="Next song">⏭</button></div><p className="inline-help">{connected ? "Audio plays from your Supabase music storage." : "No audio file is played in demo mode."}</p></div></div><section className="section-block"><SectionHeading title="Recently played" action="View history" onAction={() => go("history")} /><SongRows songs={recentSongs} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} /></section></div>;
  if (page === "playlistEditor") return <div className="content"><PageTitle eyebrow="PLAYLISTS" title="Create a playlist" subtitle="Give your music a name and add songs." /><form className="panel edit-form" onSubmit={savePlaylist}><label>Playlist name<input value={newPlaylist} onChange={(e) => setNewPlaylist(e.target.value)} placeholder="Evening Drive" required /></label><button className="button button-pink" type="submit">Create playlist</button></form></div>;
  if (page === "artists") {
    const groups = new Map();
    for (const song of songs) {
      const name = (song.artist || "Unknown artist").trim();
      const key = name.toLocaleLowerCase();
      if (!groups.has(key)) groups.set(key, { name, songs: [] });
      groups.get(key).songs.push(song);
    }
    const artists = [...groups.values()].sort((a,b) => a.name.localeCompare(b.name));
    const selected = artists.find(a => a.name.toLocaleLowerCase() === selectedArtist);
    return <div className="content"><PageTitle eyebrow="YOUR COLLECTION" title="Artists" subtitle="Songs are grouped by artist automatically." />
      {selected ? <><button className="button button-outline" onClick={() => setSelectedArtist(null)}>← All artists</button>
        <SectionHeading title={selected.name} />
        {[...new Set(selected.songs.map(song => song.album || "Unsorted"))].map(album => <section className="section-block" key={album}>
          <SectionHeading title={album} /><SongRows songs={selected.songs.filter(song => (song.album || "Unsorted") === album)} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} />
        </section>)}</>
      : <div className="album-grid">{artists.map(artist => <button className="album-card" key={artist.name}
          onClick={() => setSelectedArtist(artist.name.toLocaleLowerCase())}><Cover song={artist.songs[0]} /><b>{artist.name}</b><small>{artist.songs.length} songs</small></button>)}</div>}
    </div>;
  }
  if (page === "search") {
    const q = search.trim().toLowerCase();
    const matches = songs.filter(s => [s.title,s.artist,s.album].some(v => String(v || "").toLowerCase().includes(q)));
    const artistGroups = [...new Map(matches.map(s => [s.artist?.toLowerCase(), s])).values()];
    const albumGroups = [...new Map(matches.map(s => [JSON.stringify([s.artist,s.album]), s])).values()];
    return <div className="content"><PageTitle eyebrow="DISCOVER" title={q ? "Search results" : "Search & Browse"} subtitle="Find songs by title, artist, or album." />
      <label className="search-large"><span>⌕</span><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search songs, artists, albums" /></label>
      <div className="filter-chips">{["All","Artists","Albums"].map(f => <button key={f} className={"chip " + (searchFilter === f ? "active" : "")} onClick={() => setSearchFilter(f)}>{f}</button>)}</div>
      {searchFilter === "Artists" ? <div className="album-grid">{artistGroups.map(s => <button className="album-card" key={s.artist} onClick={() => { setSelectedArtist(s.artist.toLowerCase()); go("artists"); }}><Cover song={s} /><b>{s.artist}</b><small>Artist</small></button>)}</div>
       : searchFilter === "Albums" ? <div className="album-grid">{albumGroups.map(s => <button className="album-card" key={JSON.stringify([s.artist,s.album])} onClick={() => { setSelectedAlbum(JSON.stringify([s.artist,s.album])); go("albums"); }}><Cover song={s} /><b>{s.album}</b><small>{s.artist}</small></button>)}</div>
       : <SongRows songs={matches} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} emptyText="Try another title, artist, or album." />}
    </div>;
  }
  if (page === "library") return <div className="content"><PageTitle eyebrow="YOUR MUSIC" title="My Library" subtitle="Your saved songs and private uploads." action={<button className="button button-pink button-small" onClick={() => go("upload")}>＋ Upload music</button>} /><div className="stat-strip"><MiniStat value={songs.length} label="Songs" /><MiniStat value={albums.length} label="Albums" /><MiniStat value={favorites.length} label="Favorites" /></div><SectionHeading title="Artists" action="Browse artists" onAction={() => go("artists")} /><SectionHeading title="Albums" action="Browse albums" onAction={() => go("albums")} /><SectionHeading title="Personal uploads" /><SongRows songs={personalSongs} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} emptyText="Your uploads will appear here." /><SectionHeading title="All songs" /><SongRows songs={songs} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} /></div>;
  if (page === "playlists") return <div className="content"><PageTitle eyebrow="YOUR COLLECTION" title="Your playlists" subtitle="Your playlists are saved to your account." action={<button className="button button-pink button-small" onClick={() => go("playlistEditor")}>＋ New playlist</button>} />{playlists.length ? <div className="playlist-grid">{playlists.map((list, i) => <button className="playlist-card" key={list.id} onClick={() => { setNewTitle(list.name); setEditingSong(list); }}><div className={"playlist-mosaic mosaic-" + (i % 4)}><Cover song={availablePlaylistSongs(list)[0]} size="small" /></div><b>{list.name}</b><small>{availablePlaylistSongs(list).length} songs · Your playlist</small></button>)}</div> : <EmptyState title="No playlists yet" text="Create a playlist, then add songs from your library." />}{editingSong && <div className="panel playlist-detail"><div className="section-heading"><div><span className="eyebrow">PLAYLIST</span><h2>{newTitle}</h2></div><div className="button-row"><button className="text-button pink-text" onClick={async () => { await deletePlaylist(editingSong.id); setEditingSong(null); }}>Delete playlist</button><button className="text-button" onClick={() => setEditingSong(null)}>Close</button></div></div><SongRows songs={availablePlaylistSongs(editingSong)} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} emptyText="Add a song from Search & Browse." /><div className="add-to-playlist"><select id="playlist-add-select"><option value="">Choose a song to add…</option>{songs.filter((song) => !editingSong.songs.includes(song.id)).map((song) => <option value={song.id} key={song.id}>{song.title} — {song.artist}</option>)}</select><button className="button button-outline button-small" onClick={() => { const id = document.getElementById("playlist-add-select").value; if (id) addToPlaylist(id, editingSong.id); }}>Add song</button></div></div>}</div>;
  if (page === "favorites") return <div className="content"><PageTitle eyebrow="YOUR COLLECTION" title="Favorites" subtitle="The songs you want to keep close." action={<button className="button button-outline" disabled={!favoriteSongs.length} onClick={() => shuffleCollection(favoriteSongs)}>Shuffle favorites</button>} /><SongRows songs={favoriteSongs} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} emptyText="Tap the heart on a song to save it here." /></div>;
  if (page === "history") return <div className="content"><PageTitle eyebrow="YOUR LISTENING" title="Listening history" subtitle="Your recent listening, all in one place." /><SongRows songs={historySongs} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} emptyText="Play a song to start your history." /></div>;
  if (page === "home") return <div className="content"><section className="welcome-heading"><span className="eyebrow">YOUR LIBRARY, YOUR MOOD</span><h1>Good evening, {userName.split(" ")[0]} <span className="wave">✿</span></h1><p>Pick up where you left off, or find a song for right now.</p></section><ListenAssistant songs={songs} favorites={favorites} history={history} playSong={startSong} userName={userName} /><section className="hero-listen"><div><span className="eyebrow">YOUR SOUNDTRACK</span><h2>A soundtrack for<br />right now.</h2><p>Discover songs in your shared library and keep your music organized.</p><button className="button button-pink" onClick={() => songs.length ? playRandomSong() : go("search")}>{songs.length ? "▶  Play something" : "Browse the library"}</button></div><div className="hero-album-stack">{songs.length ? <><Cover song={songs[0]} size="hero" /><Cover song={songs[2] || songs[0]} size="hero-back" /></> : <div className="mix-art"><span>♫</span><span>✿</span></div>}</div></section><section className="section-block"><SectionHeading title="Recently played" action="See history" onAction={() => go("history")} />{recentSongs.length ? <SongCards songs={recentSongs} playSong={playSong} toggleFavorite={toggleFavorite} favorites={favorites} limit={5} /> : songs.length ? <SongCards songs={songs} playSong={playSong} toggleFavorite={toggleFavorite} favorites={favorites} limit={5} /> : <EmptyState title="No songs yet" text="The library owner’s uploads will appear here." />}</section><section className="section-block"><SectionHeading title="Your playlists" action="View playlists" onAction={() => go("playlists")} />{playlists.length ? <div className="playlist-grid">{playlists.slice(0,4).map((list) => <button className="playlist-card" key={list.id} onClick={() => go("playlists")}><div className="playlist-mosaic"><Cover song={availablePlaylistSongs(list)[0] || songs[0]} size="small" /></div><b>{list.name}</b><small>{availablePlaylistSongs(list).length} songs</small></button>)}</div> : <EmptyState title="No playlists yet" text="Create a playlist and add songs from your library." />}</section></div>;
  if (page === "albums" && selectedAlbum) {
    const tracks = songs.filter(s => JSON.stringify([s.artist,s.album]) === selectedAlbum);
    return <div className="content"><button className="button button-outline" onClick={() => setSelectedAlbum(null)}>← All albums</button>
      <PageTitle eyebrow="ALBUM" title={tracks[0]?.album || "Album"} subtitle={tracks[0]?.artist} action={<button className="button button-outline" disabled={!tracks.length} onClick={() => shuffleCollection(tracks)}>Shuffle album</button>} />
      <SongRows songs={tracks} playSong={playSong} favorites={favorites} toggleFavorite={toggleFavorite} />
    </div>;
  }
  return <div className="content"><PageTitle eyebrow="DISCOVER" title={title} subtitle="Browse songs, albums, and artists from your library." />{page === "albums" ? <div className="album-grid">{albums.map((song) => <button key={JSON.stringify([song.artist, song.album])} className="album-card" onClick={() => setSelectedAlbum(JSON.stringify([song.artist, song.album]))}><Cover song={song} /><b>{song.album}</b><small>{song.artist}</small></button>)}</div> : <><SectionHeading title="Popular songs" /><SongCards songs={filtered} playSong={playSong} toggleFavorite={toggleFavorite} favorites={favorites} /></>}</div>;
}

function AdminPage({ playSong, onMoodSaved, onAdded, page, songs, invites, registeredUsers, deletingUserId, playbackStats, isOwner, changeCatalogRole, deleteRegisteredUser, go, notify, notice, setNotice, addSong, addInvite, saveSong: persistSong, deleteSong, revokeInvite }) {
  const [editSong, setEditSong] = useState(null);
  const [editValues, setEditValues] = useState({ title: "", artist: "", album: "" });
  const [inviteNote, setInviteNote] = useState("");
  function startEdit(song) { setEditSong(song.id); setEditValues({ title: song.title, artist: song.artist, album: song.album }); }
  async function saveSong(event) { event.preventDefault(); if (await persistSong(editSong, editValues)) setEditSong(null); }
  const duplicateSongs = songs.filter((song, index) => songs.slice(index + 1).some((other) => other.title.trim().toLowerCase() === song.title.trim().toLowerCase() && other.artist.trim().toLowerCase() === song.artist.trim().toLowerCase()));
  if (page === "upload") return <BulkUpload onAdded={onAdded} go={go} />;
  if (page === "overview") return <OwnerOverview songs={songs} go={go} />;
  if (page === "stats") return <Analytics />;
  if (page === "accounts" && hasSupabase) return <AccountManager users={registeredUsers} isOwner={isOwner} changeRole={changeCatalogRole} deleteUser={deleteRegisteredUser} deletingUserId={deletingUserId} notice={notice} />;
  const title = ({overview:"Overview",songs:"Music library",upload:"Upload & Organize",review:"Upload review",stats:"Listening statistics",accounts:"Account management",invite:"Create administrator invite"}[page] || "Admin dashboard");
  if (page === "upload") return <div className="content"><PageTitle eyebrow="LIBRARY OWNER" title="Upload & Organize" subtitle="Add a track to the shared library." /><form className="panel upload-panel" onSubmit={addSong}><div className="upload-icon">↑</div><h2>Choose a track file</h2><label className="file-picker">Select audio file<input type="file" name="file" accept="audio/*" required /></label><div className="form-grid"><label>Song title<input name="title" placeholder="Track title" required /></label><label>Artist<input name="artist" placeholder="Artist name" required /></label><label className="wide-field">Album<input name="album" placeholder="Album name" /></label></div>{notice && <div className="form-notice">{notice}</div>}<button className="button button-pink" type="submit">Upload track</button><p className="inline-help">Audio files and song details are saved to the shared Supabase library.</p></form></div>;
  if (page === "accounts" && hasSupabase) return <div className="content"><PageTitle eyebrow="LIBRARY OWNER" title="Registered accounts" subtitle="New sign-ups appear here. Ask a trusted person to create an account, then manage their access below." /><div className="stat-strip"><MiniStat value={registeredUsers.length} label="Registered accounts" /><MiniStat value={registeredUsers.filter((user) => user.role === "user").length} label="Listener accounts" /><MiniStat value={registeredUsers.filter((user) => user.role === "admin").length} label="Admin accounts" /></div>{notice && <div className="form-notice">{notice}</div>}<div className="panel table-panel"><div className="table-title-row"><h2>Most recent registrations</h2><span className="status-pill status-ok">Live database</span></div><div className="admin-table-head"><span>Name</span><span>Email</span><span>Role</span><span>Joined / access</span></div>{registeredUsers.length ? registeredUsers.map((user) => <div className="admin-table-row" key={user.id}><span>{user.display_name || "Music fan"}</span><span>{user.email || "—"}</span><span>{user.is_owner ? "Library Owner" : user.role === "admin" ? "Catalog Admin" : "Listener"}</span><span className="registered-status"><span>{user.created_at ? new Date(user.created_at).toLocaleDateString() : "—"} · {user.email_confirmed_at ? "Verified" : "Unverified"}</span>{isOwner && !user.is_owner && <span className="registered-actions"><button className="text-button pink-text" onClick={() => changeCatalogRole(user)}>{user.role === "admin" ? "Remove admin" : "Make admin"}</button><button className="text-button delete-account-button" disabled={deletingUserId === user.id} onClick={() => deleteRegisteredUser(user)}>{deletingUserId === user.id ? "Deleting…" : "Delete account"}</button></span>}</span></div>) : <p className="inline-help">No registrations are in the database yet. Create a user account to see it listed here.</p>}</div><p className="inline-help">Only the Library Owner can delete accounts. Deletion is permanent; accounts with uploaded songs must have those songs removed first.</p></div>;
  if (page === "accounts" || page === "invite") return <div className="content"><PageTitle eyebrow="LIBRARY OWNER" title={title} subtitle={page === "accounts" ? "Invite trusted admins and review account status." : "Send an invite; new admins set their own password."} action={page === "accounts" && <button className="button button-pink button-small" onClick={() => { setNotice(""); go("invite"); }}>＋ Add administrator</button>} />{page === "invite" ? <form className="panel edit-form" onSubmit={(e) => { setInviteNote(""); addInvite(e); }}><label>Full name<input name="name" placeholder="Jordan Lee" required /></label><label>Email address<input name="email" type="email" placeholder="jordan@example.com" required /></label><label>Access role<select name="role"><option>Catalog Admin</option></select></label><div className="permission-note"><b>Catalog Admin access</b><span>Can upload, organize, edit music, review duplicates, and view listening statistics.</span><small>Only a Library Owner can manage admin accounts.</small></div>{notice && <div className="form-notice">{notice}</div>}<div className="button-row"><button className="button button-pink" type="submit">Send admin invitation</button><button className="button button-outline" type="button" onClick={() => go("accounts")}>Cancel</button></div><p className="inline-help">Demo mode shows the invite flow but does not send an email.</p></form> : <><div className="stat-strip"><MiniStat value={invites.length + 1} label="Admin accounts" /><MiniStat value={invites.filter((item) => item.status === "Invite pending").length} label="Invites pending" /><MiniStat value="Owner" label="Your role" /></div><div className="panel table-panel"><div className="table-title-row"><h2>Administrator accounts</h2><span className="status-pill status-ok">Invite-only</span></div><div className="admin-table-head"><span>Name</span><span>Email</span><span>Role</span><span>Status / action</span></div><div className="admin-table-row"><span>Alex Morgan</span><span>owner@sakurasound.demo</span><span>Library Owner</span><span className="status-pill status-ok">Active</span></div>{invites.map((invite, index) => <div className="admin-table-row" key={invite.email || index}><span>{invite.name}</span><span>{invite.email}</span><span>{invite.role}</span><span className="admin-status-actions"><span className="status-pill status-pending">{invite.status}</span>{invite.status === "Invite pending" && <button className="text-button revoke-button" onClick={() => revokeInvite(invite.email)}>Revoke</button>}</span></div>)}<p className="inline-help">Revoke removes a pending demo invitation only. Active real accounts need a secure server function to change access.</p></div></>}</div>;
  if (page === "songs") return <><CatalogManager songs={songs} go={go} saveSong={persistSong} deleteSong={deleteSong} playSong={playSong} />
    {notice && <div className="form-notice" role="alert">{notice}</div>}</>;
  if (page === "review") return <div className="content"><PageTitle eyebrow="LIBRARY OWNER" title="Upload review" subtitle="Check the real catalog for matching song titles and artists." /><div className="panel table-panel"><h2>Possible duplicates</h2>{duplicateSongs.length ? duplicateSongs.map((song) => <div className="admin-table-row" key={song.id}><span>{song.title}</span><span>{song.artist}</span><span>{song.album}</span><span><button className="text-button pink-text" onClick={() => deleteSong(song.id)}>Remove duplicate</button></span></div>) : <EmptyState title="No matching duplicates" text="The current catalog has no songs with the same title and artist." />}</div></div>;
  if (page === "stats") return <div className="content"><PageTitle eyebrow="LIBRARY OWNER" title="Listening statistics" subtitle="Counts come from song play events recorded in the database." /><div className="stat-strip"><MiniStat value={playbackStats.total} label="Recorded play starts" /><MiniStat value={playbackStats.top.length} label="Songs played" /><MiniStat value={songs.length} label="Songs in catalog" /></div><div className="panel chart-panel"><h2>Most played songs</h2>{playbackStats.top.length ? playbackStats.top.map((entry, index) => <div className="bar-song" key={entry.song.id}><span>{index + 1}</span><div><b>{entry.song.title}</b><small>{entry.song.artist}</small><i style={{ width: `${Math.max(8, entry.plays / playbackStats.top[0].plays * 100)}%` }} /></div><strong>{entry.plays}</strong></div>) : <EmptyState title="No plays recorded yet" text="Play a song from a listener account and its play will appear here." />}</div></div>;
  return <div className="content"><section className="welcome-heading"><span className="eyebrow">LIBRARY OWNER WORKSPACE</span><h1>Overview</h1><p>A live view of your music library.</p></section><div className="stats-grid"><StatCard label="TOTAL SONGS" value={songs.length} note="Saved in the catalog" icon="♫" /><StatCard label="ALBUMS" value={new Set(songs.map((song) => song.album)).size} note="From uploaded tracks" icon="▣" /><StatCard label="ARTISTS" value={new Set(songs.map((song) => song.artist)).size} note="In your catalog" icon="♙" /><StatCard label="PLAY STARTS" value={playbackStats.total} note="Recorded from listeners" icon="▥" /></div><div className="admin-dashboard-grid"><div className="panel chart-panel"><div className="section-heading"><div><span className="eyebrow">REAL PLAY ACTIVITY</span><h2>Most played songs</h2></div><button className="text-button pink-text" onClick={() => go("stats")}>View stats →</button></div>{playbackStats.top.length ? playbackStats.top.slice(0,4).map((entry,index)=><div className="top-song" key={entry.song.id}><span>{String(index+1).padStart(2,"0")}</span><Cover song={entry.song} size="tiny" /><div><b>{entry.song.title}</b><small>{entry.song.artist}</small></div><strong>{entry.plays}</strong></div>) : <EmptyState title="No plays recorded yet" text="Listener play activity will appear here." />}</div><div className="panel activity-panel"><span className="eyebrow">CATALOG</span><h2>Recently uploaded</h2>{songs.length ? songs.slice(0,4).map((song)=><div className="activity-line" key={song.id}><i className="dot-pink"/><div><b>{song.title}</b><small>{song.artist} · {song.album}</small></div></div>) : <p className="inline-help">Upload a track to start your catalog.</p>}<div className="quick-actions"><button className="button button-outline button-small" onClick={() => go("upload")}>＋ Add music</button><button className="button button-outline button-small" onClick={() => go("songs")}>Edit catalog</button></div></div></div></div>;
}

function SettingRow({ label, value, onClick }) { return <button className="setting-row" onClick={onClick}><span>{label}</span><span>{value} <b>›</b></span></button>; }
function SectionHeading({ title, action, onAction }) { return <div className="section-heading"><h2>{title}</h2>{action && <button className="text-button pink-text" onClick={onAction}>{action} →</button>}</div>; }
function MiniStat({ value, label }) { return <div className="mini-stat"><b>{value}</b><span>{label}</span></div>; }
function StatCard({ label, value, note, icon }) { return <div className="stat-card"><div className="stat-card-top"><span>{label}</span><i>{icon}</i></div><b className="stat-value">{value}</b><small>{note}</small></div>; }
function EmptyState({ title, text }) { return <div className="empty-state"><span>♫</span><h3>{title}</h3><p>{text}</p></div>; }
function SongRows({ songs, playSong, favorites, toggleFavorite, emptyText }) {
  if (!songs?.length) return <EmptyState title="Nothing here yet" text={emptyText || "Songs will appear here as you build your library."} />;
  return <div className="song-list"><div className="song-list-head"><span>#</span><span>Title</span><span>Album</span><span>Time</span><span /></div>{songs.map((song,index)=><SongRow key={song.id} song={song} index={index} favorite={favorites.includes(song.id)} onFavorite={toggleFavorite} onPlay={playSong} />)}</div>;
}
function PlayerBar({ song, playing, setPlaying, progress, elapsedSeconds, setProgress, volume, setVolume, onPrevious, onNext, go }) {
  return <div className="player-bar"><div className="player-track"><Cover song={song} size="tiny" /><div><b>{song.title}</b><small>{song.artist}</small></div></div><div className="player-center"><div className="player-mini-controls"><button aria-label="Previous" onClick={onPrevious}>⏮</button><button className="mini-play" onClick={() => setPlaying(!playing)} aria-label={playing ? "Pause" : "Play"}>{playing ? "Ⅱ" : "▶"}</button><button aria-label="Next" onClick={onNext}>⏭</button></div><div className="mini-progress"><span>{formatTime(elapsedSeconds)}</span><input type="range" min="0" max="100" value={progress} onChange={(e)=>setProgress(Number(e.target.value))}/><span>{song.duration}</span></div></div><label className="mini-volume"><span aria-hidden="true">🔊</span><input type="range" min="0" max="1" step="0.01" value={volume} aria-label="Volume" onChange={(event) => setVolume(Number(event.target.value))} /><span>{Math.round(volume * 100)}%</span></label><button className="icon-button expand-player" onClick={go} aria-label="Open player">⤢</button></div>;
}
function formatTime(seconds) {
  const value = Math.max(0, Math.floor(Number(seconds) || 0));
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}
