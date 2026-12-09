/**
 * A `?next=` value, only if it is a path on this site. Rejects protocol-relative ("//evil.com") and backslash
 * ("/\evil.com") forms, which browsers resolve to another origin, and any control character or whitespace, which
 * browsers strip before resolving ("/\t/evil.com" becomes "//evil.com").
 */
export function safeNextPath(next: string | null | undefined, fallback = "/"): string {
  if (!next || !/^\/(?![/\\])/.test(next) || /[\s\x00-\x1f\x7f]/.test(next)) return fallback;
  return next;
}
