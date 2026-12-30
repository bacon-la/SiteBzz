export const LAST_BACKUP_STORAGE_KEY = 'sitebzz_last_backup_at';
export const GDRIVE_CLIENT_ID_STORAGE_KEY = 'sitebzz_gdrive_client_id';
export const GDRIVE_BACKUP_FILENAME = 'sitebzz-backup.json';
const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GisWindow extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: GisTokenResponse) => void;
          error_callback?: (err: { type?: string; message?: string }) => void;
        }) => GisTokenClient;
        revoke?: (token: string, done?: () => void) => void;
      };
    };
  };
}

export interface DriveBackupFileMeta {
  id: string;
  name: string;
  modifiedTime: string;
}

// Held strictly in memory — never persisted to localStorage or sessionStorage.
let memoryAccessToken: string | null = null;
let memoryTokenExpiresAt = 0;
let memoryTokenClientId: string | null = null;
let gisLoadPromise: Promise<void> | null = null;

export function getLastBackupAt(): string | null {
  try {
    return localStorage.getItem(LAST_BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setLastBackupAt(iso: string = new Date().toISOString()): string {
  try {
    localStorage.setItem(LAST_BACKUP_STORAGE_KEY, iso);
  } catch {
    // Ignore storage quota errors
  }
  return iso;
}

export function formatRelativeBackupTime(iso: string | null): string {
  if (!iso) return 'Never';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Never';

  const nowMs = Date.now();
  const diffSec = Math.floor((nowMs - date.getTime()) / 1000);
  if (diffSec < 60) return 'Just now';

  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;

  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;

  const diffDays = Math.floor(diffHr / 24);
  if (diffDays === 1) {
    return `Yesterday, ${date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
  }
  if (diffDays < 7) {
    return `${diffDays}d ago`;
  }
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatBackupDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function getStoredDriveClientId(): string {
  try {
    return localStorage.getItem(GDRIVE_CLIENT_ID_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredDriveClientId(clientId: string): void {
  const trimmed = clientId.trim();
  try {
    if (trimmed) {
      localStorage.setItem(GDRIVE_CLIENT_ID_STORAGE_KEY, trimmed);
    } else {
      localStorage.removeItem(GDRIVE_CLIENT_ID_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
  if (memoryTokenClientId && memoryTokenClientId !== trimmed) {
    memoryAccessToken = null;
    memoryTokenExpiresAt = 0;
    memoryTokenClientId = null;
  }
}

export function triggerJsonDownload(jsonContent: string, filename: string): void {
  const blob = new Blob([jsonContent], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Option A: Zero-setup Share Sheet backup with automatic download fallback.
 * Returns 'shared' | 'downloaded' | 'cancelled'.
 */
export async function shareOrDownloadBackupFile(
  jsonContent: string,
  filename: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([jsonContent], { type: 'application/json' });

  try {
    if (typeof File !== 'undefined' && typeof navigator !== 'undefined' && navigator.share) {
      const file = new File([blob], filename, { type: 'application/json' });
      const canShareFiles =
        typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

      if (canShareFiles) {
        await navigator.share({
          files: [file],
          title: 'SiteBzz Backup',
        });
        return 'shared';
      }
    }
  } catch (err: unknown) {
    if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'AbortError') {
      return 'cancelled';
    }
    // Fall through to standard file download if share failed for another reason
  }

  triggerJsonDownload(jsonContent, filename);
  return 'downloaded';
}

export function isDriveConnected(clientId?: string): boolean {
  if (!memoryAccessToken) return false;
  if (Date.now() >= memoryTokenExpiresAt - 30_000) {
    memoryAccessToken = null;
    memoryTokenExpiresAt = 0;
    return false;
  }
  if (clientId && memoryTokenClientId && clientId.trim() !== memoryTokenClientId) {
    return false;
  }
  return true;
}

export function disconnectDrive(): void {
  const tokenToRevoke = memoryAccessToken;
  memoryAccessToken = null;
  memoryTokenExpiresAt = 0;
  memoryTokenClientId = null;

  const w = window as GisWindow;
  if (tokenToRevoke && w.google?.accounts?.oauth2?.revoke) {
    try {
      w.google.accounts.oauth2.revoke(tokenToRevoke);
    } catch {
      // Ignore revoke errors when offline
    }
  }
}

/**
 * Lazy-loads Google Identity Services script only on explicit user action.
 */
export function loadGoogleIdentityServices(): Promise<void> {
  const w = window as GisWindow;
  if (w.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve();
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return Promise.reject(
      new Error('You appear to be offline. Connect to the internet to use Google Drive sync.')
    );
  }

  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      if ((window as GisWindow).google?.accounts?.oauth2?.initTokenClient) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener(
        'error',
        () => {
          gisLoadPromise = null;
          reject(new Error('Could not load Google Sign-In. Check your connection and try again.'));
        },
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if ((window as GisWindow).google?.accounts?.oauth2?.initTokenClient) {
        resolve();
      } else {
        gisLoadPromise = null;
        reject(new Error('Google Sign-In loaded but OAuth client is unavailable.'));
      }
    };
    script.onerror = () => {
      gisLoadPromise = null;
      script.remove();
      reject(new Error('Could not load Google Sign-In. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveAccessToken(
  clientId: string,
  forceConsent = false
): Promise<string> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Enter your Google OAuth Client ID first.');
  }

  if (!forceConsent && isDriveConnected(trimmed) && memoryAccessToken) {
    return memoryAccessToken;
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('You appear to be offline. Connect to the internet to sign in to Google Drive.');
  }

  await loadGoogleIdentityServices();

  const oauth2 = (window as GisWindow).google?.accounts?.oauth2;
  if (!oauth2?.initTokenClient) {
    throw new Error('Google Sign-In is not available in this browser.');
  }

  return new Promise<string>((resolve, reject) => {
    let settled = false;
    const tokenClient = oauth2.initTokenClient({
      client_id: trimmed,
      scope: GDRIVE_SCOPE,
      callback: (resp: GisTokenResponse) => {
        if (settled) return;
        settled = true;
        if (resp.error || !resp.access_token) {
          if (resp.error === 'access_denied') {
            reject(new Error('Google Drive access was denied.'));
          } else {
            reject(new Error(resp.error_description || resp.error || 'Google authorization failed.'));
          }
          return;
        }
        const expiresInSec = typeof resp.expires_in === 'number' ? resp.expires_in : 3500;
        memoryAccessToken = resp.access_token;
        memoryTokenExpiresAt = Date.now() + expiresInSec * 1000;
        memoryTokenClientId = trimmed;
        resolve(resp.access_token);
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        if (err?.type === 'popup_closed') {
          reject(new Error('Google sign-in popup was closed before completing.'));
        } else if (err?.type === 'popup_failed_to_open') {
          reject(new Error('Sign-in popup was blocked by your browser. Please allow popups for this site.'));
        } else {
          reject(new Error(err?.message || 'Google sign-in could not complete.'));
        }
      },
    });

    tokenClient.requestAccessToken({
      prompt: forceConsent ? 'consent' : '',
    });
  });
}

async function handleDriveApiError(res: Response, fallbackMsg: string): Promise<never> {
  if (res.status === 401) {
    memoryAccessToken = null;
    memoryTokenExpiresAt = 0;
    throw new Error('Google Drive session expired or unauthorized. Tap Connect / try again.');
  }
  if (res.status === 403) {
    throw new Error('Permission denied by Google Drive. Verify your OAuth Client ID and test user access.');
  }
  let detail = '';
  try {
    const data = await res.json();
    detail = data?.error?.message || '';
  } catch {
    // ignore JSON parse failure
  }
  throw new Error(detail ? `${fallbackMsg}: ${detail}` : `${fallbackMsg} (HTTP ${res.status})`);
}

export async function findDriveBackupFile(accessToken: string): Promise<DriveBackupFileMeta | null> {
  const q = `name = '${GDRIVE_BACKUP_FILENAME}' and trashed = false`;
  const params = new URLSearchParams({
    q,
    orderBy: 'modifiedTime desc',
    pageSize: '1',
    fields: 'files(id,name,modifiedTime)',
  });

  const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    await handleDriveApiError(res, 'Could not search Google Drive');
  }

  const data = (await res.json()) as { files?: DriveBackupFileMeta[] };
  if (!data.files || data.files.length === 0) {
    return null;
  }
  return data.files[0];
}

export async function uploadDriveBackup(
  clientId: string,
  jsonContent: string
): Promise<DriveBackupFileMeta> {
  const accessToken = await requestDriveAccessToken(clientId);
  const existing = await findDriveBackupFile(accessToken);

  const boundary = `sitebzz_boundary_${Date.now().toString(36)}`;
  const metadata = existing
    ? { name: GDRIVE_BACKUP_FILENAME, mimeType: 'application/json' }
    : { name: GDRIVE_BACKUP_FILENAME, mimeType: 'application/json' };

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonContent,
    `--${boundary}--`,
  ].join('\r\n');

  const url = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existing.id)}?uploadType=multipart&fields=id,name,modifiedTime`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime';

  const res = await fetch(url, {
    method: existing ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartBody,
  });

  if (!res.ok) {
    await handleDriveApiError(res, 'Could not upload backup to Google Drive');
  }

  return (await res.json()) as DriveBackupFileMeta;
}

export async function downloadDriveBackupContent(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    await handleDriveApiError(res, 'Could not download backup from Google Drive');
  }

  return res.text();
}
