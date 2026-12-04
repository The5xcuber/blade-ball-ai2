import { sanitizeProgress } from './rules';
import { DEFAULT_PROGRESS, SaveProgress } from './types';

export const SAVE_COOKIE_NAME = 'blade_ball_3d_progress';
const ONE_YEAR_SECONDS = 31536000;

function readCookie(name: string): string | null {
  if (typeof document === 'undefined') return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(';');
  for (let i = 0; i < parts.length; i++) {
    const item = parts[i].trim();
    if (item.startsWith(prefix)) {
      return decodeURIComponent(item.slice(prefix.length));
    }
  }
  return null;
}

function writeCookie(name: string, value: string, maxAgeSec: number): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${name}=${encodeURIComponent(value)}; max-age=${maxAgeSec}; path=/; SameSite=Lax`;
}

export function loadSavedProgress(): SaveProgress {
  let rawJson: string | null = null;
  try {
    rawJson = readCookie(SAVE_COOKIE_NAME);
  } catch {
    rawJson = null;
  }
  if (!rawJson && typeof window !== 'undefined') {
    try {
      rawJson = window.localStorage.getItem(SAVE_COOKIE_NAME);
    } catch {
      rawJson = null;
    }
  }
  if (!rawJson) {
    return sanitizeProgress(DEFAULT_PROGRESS);
  }
  try {
    return sanitizeProgress(JSON.parse(rawJson));
  } catch {
    return sanitizeProgress(DEFAULT_PROGRESS);
  }
}

export function saveProgressToCookie(progress: SaveProgress): SaveProgress {
  const clean = sanitizeProgress(progress);
  const serialized = JSON.stringify(clean);
  try {
    writeCookie(SAVE_COOKIE_NAME, serialized, ONE_YEAR_SECONDS);
  } catch {
    // Ignore cookie errors in restricted contexts; localStorage mirror below handles fallback
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SAVE_COOKIE_NAME, serialized);
    } catch {
      // Ignore storage quota errors
    }
  }
  return clean;
}

export function resetSavedProgress(): SaveProgress {
  try {
    writeCookie(SAVE_COOKIE_NAME, '', 0);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.removeItem(SAVE_COOKIE_NAME);
    } catch {
      // ignore
    }
  }
  return saveProgressToCookie(DEFAULT_PROGRESS);
}
