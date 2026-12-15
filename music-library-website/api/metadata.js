import { createClient } from "@supabase/supabase-js";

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
    if (authError || !auth.user) return res.status(401).json({ error: "Invalid session." });
    const { data: profile } = await client.from("profiles").select("role").eq("id", auth.user.id).single();
    if (profile?.role !== "admin") return res.status(403).json({ error: "Admin access required." });
    const { title, artist } = req.body || {};
    if (typeof title !== "string" || typeof artist !== "string" || !title.trim() || !artist.trim() || title.length > 200 || artist.length > 200)
      return res.status(400).json({ error: "Enter a song and artist first." });
    const { data: allowed, error: quotaError } = await client.rpc("reserve_metadata_lookup");
    if (quotaError) return res.status(503).json({ error: "Run metadata_lookup.sql in Supabase first." });
    if (!allowed) return res.status(429).json({ error: "Please wait before trying again." });
    const quote = value => value.replace(/["\\]/g, " ").trim();
    const query = `recording:"${quote(title)}" AND artist:"${quote(artist)}"`;
    const endpoint = new URL("https://musicbrainz.org/ws/2/recording/");
    endpoint.search = new URLSearchParams({ query, fmt: "json", limit: "5" });
    const response = await fetch(endpoint, { headers: { "User-Agent": "SakuraSound/1.0 (https://github.com/cdocba-bit/sakura-sound-music-library)" }, signal: AbortSignal.timeout(12000) });
    if (!response.ok) return res.status(503).json({ error: "MusicBrainz is unavailable. Try again later." });
    const data = await response.json();
    const norm = value => String(value || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
    const match = (data.recordings || []).find(recording =>
      norm(recording.title) === norm(title) &&
      norm((recording["artist-credit"] || []).map(c => c.name || c.artist?.name || "").join("")) === norm(artist));
    const releases = (match?.releases || []).filter(r => r.status === "Official" && r.title);
    const release = releases.find(r => r["release-group"]?.["primary-type"] === "Album") || releases[0];
    return res.status(200).json({ suggestion: release ? { title: match.title, artist, album: release.title } : null });
  } catch { return res.status(503).json({ error: "MusicBrainz lookup failed. Try again later." }); }
}
