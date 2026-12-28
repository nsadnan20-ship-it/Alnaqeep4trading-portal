const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || "";
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || "";
const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const problems = [];
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(url)) problems.push("Dedicated Supabase URL is missing or invalid.");
if (!(key.startsWith("sb_publishable_") || key.startsWith("eyJ"))) problems.push("Supabase publishable/anon key is missing or invalid.");
if (serviceRole && (serviceRole.startsWith("sb_publishable_") || serviceRole === key)) problems.push("Service-role key must remain server-only and distinct from the publishable key.");
if (problems.length) { console.error("Supabase configuration failed:", ...problems); process.exit(1); }
console.log("Supabase environment configuration is valid; no legacy backend fallback is embedded.");
if (!serviceRole) console.warn("Server-side service-role key not present in this CI verification job.");
