import { createClient } from "@supabase/supabase-js";

const normalize = value => String(value || "").toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "");
const headers = { "User-Agent": "SakuraSound/1.1 (https://github.com/cdocba-bit/sakura-sound-music-library)", Accept: "application/json" };

async function musicBrainz(title, artist) {
  const escape = value => value.replace(/["\\]/g, " ").trim();
  const url = new URL("https://musicbrainz.org/ws/2/recording/");
  url.search = new URLSearchParams({ query: `recording:"${escape(title)}" AND artist:"${escape(artist)}"`, fmt: "json", limit: "10" });
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("MusicBrainz unavailable");
  const data = await response.json();
  const match = (data.recordings || []).find(r => normalize(r.title) === normalize(title) &&
    normalize((r["artist-credit"] || []).map(c => c.name || c.artist?.name || "").join("")) === normalize(artist));
  const releases = (match?.releases || []).filter(r => r.title && (!r.status || r.status === "Official"));
  const release = releases.find(r => r["release-group"]?.["primary-type"] === "Album") || releases[0];
  return release ? { title: match.title, artist, album: release.title, source: "MusicBrainz" } : null;
}

async function storeSearch(title, artist) {
  const url = new URL("https://itunes.apple.com/search");
  url.search = new URLSearchParams({ term: artist + " " + title, entity: "song", limit: "20", country: "PH" });
  const response = await fetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(6500) });
  if (!response.ok) throw new Error("Catalog search unavailable");
  const data = await response.json();
  const matches = (data.results || []).filter(r => r.kind === "song" && normalize(r.trackName) === normalize(title) &&
    normalize(r.artistName) === normalize(artist) && r.collectionName);
  // Prefer a full album over a single when both appear.
  const match = matches.find(r => !/\b(single|ep)\b/i.test(r.collectionName)) || matches[0];
  return match ? { title: match.trackName, artist: match.artistName, album: match.collectionName, source: "iTunes Search" } : null;
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed." });
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  const token = (req.headers.authorization || "").match(/^Bearer (.+)$/)?.[1];
  if (!url || !key || !token) return res.status(401).json({ error: "Sign in required." });
  const client = createClient(url, key, { global: { headers: { Authorization: `Bearer ${token}` } }, auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user) return res.status(401).json({ error: "Sign in again." });
    const { data: profile } = await client.from("profiles").select("role,is_owner").eq("id", auth.user.id).single();
    if (profile?.role !== "admin" && !profile?.is_owner) return res.status(403).json({ error: "Admin access required." });
    const { title, artist } = req.body || {};
    if (typeof title !== "string" || typeof artist !== "string" || !title.trim() || !artist.trim() || title.length > 200 || artist.length > 200)
      return res.status(400).json({ error: "Enter a title and artist first." });
    const { data: allowed, error } = await client.rpc("reserve_metadata_lookup");
    if (error) return res.status(503).json({ error: "Run metadata_lookup.sql in Supabase first." });
    if (!allowed) return res.status(429).json({ error: "Please wait before the next lookup." });
    let suggestion = null;
    let available = false;
    try { suggestion = await storeSearch(title, artist); available = true; } catch {}
    if (!suggestion) {
      try { suggestion = await musicBrainz(title, artist); available = true; } catch {}
    }
    if (!available) return res.status(503).json({ error: "Online catalogs are unavailable. You can enter the album manually." });
    return res.status(200).json({ suggestion });
  } catch { return res.status(503).json({ error: "Lookup failed. Please try again." }); }
}
