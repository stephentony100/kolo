// Which web origins may call the agent API. WEB_ORIGIN is a comma-separated list (e.g. the custom domain plus the
// vercel.app address while a domain move settles); the response echoes the caller's origin when it is listed.

export function parseOrigins(raw: string | undefined): string[] {
  const list = (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : ["http://localhost:3000"];
}

export function allowedOrigin(requestOrigin: string | undefined, origins: string[]): string {
  return requestOrigin && origins.includes(requestOrigin) ? requestOrigin : origins[0];
}
