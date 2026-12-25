export function apiOrigin(raw: string | undefined, dev: boolean) {
  if (!raw) throw new Error("Set EXPO_PUBLIC_API_URL to your DevOS server.");
  const url = new URL(raw);
  const loopback = dev && url.protocol === "http:" && ["localhost", "127.0.0.1", "10.0.2.2"].includes(url.hostname);
  if (!dev && (!url.hostname.includes(".") || /(^|\.)(localhost|local|test|invalid|example|internal|example\.com|example\.org|example\.net)$/.test(url.hostname)
    || /(^|[.-])(devos-test|test|staging|preview)([.-]|$)/.test(url.hostname)
    || /^\d+\.\d+\.\d+\.\d+$/.test(url.hostname) || url.hostname.endsWith(".")))
    throw new Error("Release builds require a public production domain.");
  if ((!loopback && url.protocol !== "https:") || url.username || url.password || url.pathname !== "/" || url.search || url.hash)
    throw new Error("Use a secure DevOS origin without a path or credentials.");
  return url.origin;
}
