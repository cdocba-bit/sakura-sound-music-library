import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "Method not allowed" });
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !secret) return res.status(503).json({ error: "Server password management is not configured." });
  const token = (req.headers.authorization || "").match(/^Bearer (.+)$/)?.[1];
  if (!token) return res.status(401).json({ error: "Sign in required." });
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  try {
    const { data: auth, error: authError } = await client.auth.getUser(token);
    if (authError || !auth.user) return res.status(401).json({ error: "Invalid session." });
    const { data: owner, error: ownerError } = await client.from("profiles").select("role,is_owner").eq("id", auth.user.id).single();
    if (ownerError || owner?.role !== "admin" || !owner?.is_owner) return res.status(403).json({ error: "Library Owner access required." });
    const { userId, password } = req.body || {};
    if (typeof userId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId) ||
        typeof password !== "string" || password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: "Select an account and use a password of 8 to 128 characters." });
    }
    const { data: target, error: targetError } = await client.from("profiles").select("is_owner").eq("id", userId).single();
    if (targetError || !target) return res.status(404).json({ error: "Account not found." });
    if (target.is_owner || userId === auth.user.id) return res.status(403).json({ error: "Use account settings to change the owner password." });
    const { error } = await client.auth.admin.updateUserById(userId, { password });
    if (error) return res.status(400).json({ error: "Password could not be changed. Check the password requirements." });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: "Could not update the password." });
  }
}
