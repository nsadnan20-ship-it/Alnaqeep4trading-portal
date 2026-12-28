import fs from 'node:fs';

const sw = fs.readFileSync('public/sw.js', 'utf8');
const pwa = fs.readFileSync('src/lib/pwa.ts', 'utf8');
const admin = fs.readFileSync('src/routes/admin.tsx', 'utf8');
const adminIndex = fs.readFileSync('src/routes/admin.index.tsx', 'utf8');
const recovery = fs.readFileSync('src/lib/pwa-recovery.ts', 'utf8');

const fail = (msg) => {
  console.error(`admin runtime recovery verification failed: ${msg}`);
  process.exit(1);
};

if (!sw.includes('self.addEventListener("install", () => self.skipWaiting())')) fail('cleanup worker install activation is missing');
if (sw.includes('caches.match("/")')) fail('generic cached root fallback can reintroduce stale HTML');
if (!sw.includes('name.startsWith("alamri-")')) fail('old alamri caches are not purged');
if (!sw.includes('await self.registration.unregister()')) fail('cleanup worker must unregister in finally');
if (!sw.includes('client.navigate(client.url)')) fail('open stale clients are not refreshed');
if (pwa.includes('    "/",') || pwa.includes('    "/shop",')) fail('PWA must not precache navigational HTML routes');
if (!pwa.includes('removeLegacyPwaCaches') || !pwa.includes('unregisterLegacyWorkers')) fail('legacy client startup migration is missing');
if (!recovery.includes('name.startsWith(LEGACY_PWA_CACHE_PREFIX)')) fail('legacy cache detection is missing');
if (!admin.includes('createFileRoute("/admin")')) fail('/admin layout route is missing');
if (!adminIndex.includes('createFileRoute("/admin/")')) fail('/admin index route is missing');

console.log('Admin runtime recovery contract verified.');
