/**
 * Extracts the raw JWT from a scanned or pasted EduLink digital passport value.
 * Supports full `/verify?token=<JWT>` URLs, relative paths, `token=<JWT>`, and raw JWT strings.
 */
export function extractPassportToken(rawInput: string): string {
  const trimmed = rawInput.trim();
  if (!trimmed) return '';

  if (
    trimmed.startsWith('http://') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('?') ||
    trimmed.includes('token=')
  ) {
    try {
      const base = typeof window !== 'undefined' ? window.location.origin : 'https://edulink.ao';
      const params = trimmed.startsWith('token=')
        ? new URLSearchParams(trimmed)
        : new URL(trimmed, base).searchParams;
      const fromQuery = params.get('token')?.trim();
      if (fromQuery) return fromQuery;
    } catch {
      // Fall back to trimmed value for server-side error reporting
    }
  }

  return trimmed;
}
