/**
 * Sanitizes and validates external cloud document URLs (Google Drive, Dropbox, OneDrive, etc.).
 * Strictly permits only http: and https: protocols to block unsafe URI schemes.
 */
export function sanitizeExternalUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  // Reject explicit non-http(s) schemes early (e.g., javascript:, data:, vbscript:, file:)
  const schemeMatch = trimmed.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  let candidate = trimmed;
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return null;
    }
  } else {
    // Allow users to paste bare cloud domains like "drive.google.com/file/..."
    candidate = `https://${trimmed}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || !parsed.hostname.includes('.')) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function getDisplayHost(urlStr: string): string {
  try {
    const parsed = new URL(urlStr);
    return parsed.hostname.replace(/^www\./, '');
  } catch {
    return 'Link';
  }
}
