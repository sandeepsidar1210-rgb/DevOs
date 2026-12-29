/**
 * Removes secrets and personal data from text before it is logged or sent to
 * an error webhook (M10). Database errors and SDK errors can quote connection
 * strings, tokens or the user's email; none of that may leave the server.
 */
const PATTERNS: [RegExp, string][] = [
  // A connection string or URL query can carry secrets even without userinfo.
  [/\bpostgres(?:ql)?:\/\/[^\s'"]+/gi, "[redacted-url]"],
  [/\?[^\s'"]*=[^\s'"]*/g, "?[redacted]"],
  // Other connection strings with credentials (redis://…).
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@]+:[^\s@]+@[^\s'"]+/gi, "[redacted-url]"],
  // Anthropic, GitHub and generic bearer tokens.
  [/\bsk-ant-[A-Za-z0-9_-]+/g, "[redacted-key]"],
  [/\b(?:gh[opsur]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g, "[redacted-token]"],
  [/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [redacted]"],
  // key=value pairs whose name says they are secret.
  [/\b(password|passwd|(?:client[_-]?)?secret|(?:(?:access|refresh|id|session)[_-]?)?token|api[_-]?key|authorization|cookie)(["']?\s*[:=]\s*["']?)[^\s"',;&]+/gi, "$1$2[redacted]"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[redacted-email]"],
];

const MAX_LENGTH = 1_000;

export function redact(text: string): string {
  let out = text;
  for (const [pattern, replacement] of PATTERNS) out = out.replace(pattern, replacement);
  return out.length > MAX_LENGTH ? `${out.slice(0, MAX_LENGTH)}…` : out;
}

/** The path only: query strings can carry search terms or tokens. */
export function pathOnly(path: string): string {
  const end = path.search(/[?#]/);
  return end === -1 ? path : path.slice(0, end);
}
