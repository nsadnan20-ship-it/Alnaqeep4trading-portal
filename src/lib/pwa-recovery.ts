export const LEGACY_PWA_CACHE_PREFIX = "alamri-";

export function isLegacyPwaCache(name: string): boolean {
  return name.startsWith(LEGACY_PWA_CACHE_PREFIX);
}

export async function removeLegacyPwaCaches(cacheStorage: Pick<CacheStorage, "keys" | "delete">): Promise<boolean> {
  const names = await cacheStorage.keys();
  const legacy = names.filter(isLegacyPwaCache);
  await Promise.allSettled(legacy.map((name) => cacheStorage.delete(name)));
  return legacy.length > 0;
}

export async function unregisterLegacyWorkers(
  serviceWorker: Pick<ServiceWorkerContainer, "getRegistrations">,
): Promise<boolean> {
  const registrations = await serviceWorker.getRegistrations();
  if (registrations.length === 0) return false;
  await Promise.allSettled(registrations.map((registration) => registration.unregister()));
  return true;
}