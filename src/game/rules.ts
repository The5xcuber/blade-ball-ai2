import {
  ABILITIES,
  ARENAS,
  ARMOR_THEMES,
  ArenaId,
  DEFAULT_PROGRESS,
  DEFAULT_SETTINGS,
  GameModeId,
  SaveProgress,
  SWORDS,
} from './types';

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateRoomCode(rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 5; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
    code += ROOM_CODE_ALPHABET[idx % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(input: string): string {
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 5);
}

export function clampUsername(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return cleaned.length > 0 ? cleaned : 'BladeKnight';
}

/** Convert internal meters/sec ball velocity to tactical display KM/H. */
export function speedToKmh(unitsPerSec: number): number {
  return Math.max(0, Math.round(unitsPerSec * 3.6));
}

export function getInitialBallSpeed(mode: GameModeId): number {
  if (mode === 'turbo') return 26;
  if (mode === 'duel') return 22;
  return 19;
}

export function computeDeflectedSpeed(
  currentSpeed: number,
  mode: GameModeId,
  standoffActive: boolean,
  ragingActive: boolean
): number {
  const stepAdd = mode === 'turbo' ? 4.4 : standoffActive ? 3.8 : 2.7;
  const mult = ragingActive ? 1.45 : standoffActive ? 1.12 : 1.08;
  const maxSpeed = mode === 'turbo' ? 92 : 78;
  const next = currentSpeed * mult + stepAdd;
  return Math.min(maxSpeed, Number(next.toFixed(2)));
}

export function isStandoffActive(aliveCount: number, initialFighterCount: number): boolean {
  return initialFighterCount >= 3 && aliveCount === 2;
}

export function canParryBall(
  distanceToBall: number,
  ballSpeed: number,
  isTarget: boolean,
  skyLeapBoost: boolean,
  ragingBoost: boolean
): boolean {
  if (!isTarget) return false;
  const dynamicReach = 4.6 + Math.min(3.4, ballSpeed * 0.065);
  const bonus = (skyLeapBoost ? 1.8 : 0) + (ragingBoost ? 1.5 : 0);
  return distanceToBall <= dynamicReach + bonus;
}

export function calculateMatchReward(
  rank: number,
  eliminations: number,
  totalFighters: number
): number {
  const winBonus = rank === 1 ? 85 : rank === 2 ? 40 : rank === 3 ? 25 : 15;
  const elimBonus = eliminations * 20;
  const sizeBonus = Math.max(0, totalFighters - 1) * 5;
  return winBonus + elimBonus + sizeBonus;
}

export function tallyMapVotes(
  votes: Array<ArenaId | null | undefined>,
  fallback: ArenaId = 'colosseum'
): { winner: ArenaId; counts: Record<ArenaId, number> } {
  const counts: Record<ArenaId, number> = {
    colosseum: 0,
    citadel: 0,
    sakura: 0,
  };
  for (const v of votes) {
    if (v && v in counts) {
      counts[v] += 1;
    }
  }
  const order: ArenaId[] = ['colosseum', 'citadel', 'sakura'];
  let winner: ArenaId = fallback;
  let best = -1;
  for (const id of order) {
    if (counts[id] > best) {
      best = counts[id];
      winner = id;
    }
  }
  if (best === 0) {
    winner = fallback;
  }
  return { winner, counts };
}

export function purchaseSword(
  progress: SaveProgress,
  swordId: string
): { ok: boolean; progress: SaveProgress; reason?: string } {
  const def = SWORDS.find((s) => s.id === swordId);
  if (!def) return { ok: false, progress, reason: 'Unknown sword' };
  if (progress.unlockedSwords.includes(swordId)) {
    return {
      ok: true,
      progress: { ...progress, equippedSword: swordId },
    };
  }
  if (progress.coins < def.price) {
    return { ok: false, progress, reason: 'Not enough coins' };
  }
  return {
    ok: true,
    progress: {
      ...progress,
      coins: progress.coins - def.price,
      unlockedSwords: [...progress.unlockedSwords, swordId],
      equippedSword: swordId,
    },
  };
}

export function purchaseAbility(
  progress: SaveProgress,
  abilityId: string
): { ok: boolean; progress: SaveProgress; reason?: string } {
  const def = ABILITIES.find((a) => a.id === abilityId);
  if (!def) return { ok: false, progress, reason: 'Unknown ability' };
  if (progress.unlockedAbilities.includes(abilityId)) {
    return {
      ok: true,
      progress: { ...progress, equippedAbility: abilityId },
    };
  }
  if (progress.coins < def.price) {
    return { ok: false, progress, reason: 'Not enough coins' };
  }
  return {
    ok: true,
    progress: {
      ...progress,
      coins: progress.coins - def.price,
      unlockedAbilities: [...progress.unlockedAbilities, abilityId],
      equippedAbility: abilityId,
    },
  };
}

export function sanitizeProgress(raw: unknown): SaveProgress {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_PROGRESS,
      unlockedSwords: [...DEFAULT_PROGRESS.unlockedSwords],
      unlockedAbilities: [...DEFAULT_PROGRESS.unlockedAbilities],
      settings: { ...DEFAULT_SETTINGS },
    };
  }
  const obj = raw as Record<string, unknown>;
  const validSwordIds = new Set(SWORDS.map((s) => s.id));
  const validAbilityIds = new Set(ABILITIES.map((a) => a.id));
  const validArmorIds = new Set(ARMOR_THEMES.map((t) => t.id));

  const rawSwords = Array.isArray(obj.unlockedSwords)
    ? obj.unlockedSwords.filter((s): s is string => typeof s === 'string' && validSwordIds.has(s))
    : [];
  if (!rawSwords.includes('katana')) rawSwords.unshift('katana');

  const rawAbilities = Array.isArray(obj.unlockedAbilities)
    ? obj.unlockedAbilities.filter((a): a is string => typeof a === 'string' && validAbilityIds.has(a))
    : [];
  if (!rawAbilities.includes('surge_dash')) rawAbilities.unshift('surge_dash');

  const equippedSword =
    typeof obj.equippedSword === 'string' && rawSwords.includes(obj.equippedSword)
      ? obj.equippedSword
      : 'katana';

  const equippedAbility =
    typeof obj.equippedAbility === 'string' && rawAbilities.includes(obj.equippedAbility)
      ? obj.equippedAbility
      : 'surge_dash';

  const armorId =
    typeof obj.armorId === 'string' && validArmorIds.has(obj.armorId) ? obj.armorId : 'cobalt';

  const rawSettings = (obj.settings && typeof obj.settings === 'object'
    ? obj.settings
    : {}) as Record<string, unknown>;

  const lmbAction = rawSettings.lmbAction === 'parry' ? 'parry' : 'ability';
  const touchMode =
    rawSettings.touchMode === 'ON' || rawSettings.touchMode === 'OFF'
      ? rawSettings.touchMode
      : 'AUTO';
  const gfxQuality =
    rawSettings.gfxQuality === 'MED' || rawSettings.gfxQuality === 'FAST'
      ? rawSettings.gfxQuality
      : 'HIGH';

  const num = (val: unknown, fallback: number, min: number, max: number) =>
    typeof val === 'number' && Number.isFinite(val) ? Math.min(max, Math.max(min, val)) : fallback;

  return {
    version: 1,
    username: clampUsername(typeof obj.username === 'string' ? obj.username : DEFAULT_PROGRESS.username),
    armorId,
    coins: Math.floor(num(obj.coins, DEFAULT_PROGRESS.coins, 0, 9999999)),
    wins: Math.floor(num(obj.wins, 0, 0, 999999)),
    eliminations: Math.floor(num(obj.eliminations, 0, 0, 999999)),
    peakSpeedKmh: Math.floor(num(obj.peakSpeedKmh, 0, 0, 9999)),
    unlockedSwords: Array.from(new Set(rawSwords)),
    equippedSword,
    unlockedAbilities: Array.from(new Set(rawAbilities)),
    equippedAbility,
    settings: {
      lmbAction,
      touchMode,
      sensitivity: Number(num(rawSettings.sensitivity, DEFAULT_SETTINGS.sensitivity, 0.3, 2.5).toFixed(2)),
      fov: Math.round(num(rawSettings.fov, DEFAULT_SETTINGS.fov, 55, 95)),
      sfxVolume: Number(num(rawSettings.sfxVolume, DEFAULT_SETTINGS.sfxVolume, 0, 1).toFixed(2)),
      impactShake: typeof rawSettings.impactShake === 'boolean' ? rawSettings.impactShake : true,
      showFps: typeof rawSettings.showFps === 'boolean' ? rawSettings.showFps : true,
      gfxQuality,
      muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : false,
    },
  };
}

export function encodeSaveBase64(progress: SaveProgress): string {
  const json = JSON.stringify(sanitizeProgress(progress));
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(json, 'utf8').toString('base64');
  }
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function decodeSaveBase64(code: string): { ok: boolean; progress?: SaveProgress; error?: string } {
  const trimmed = code.trim();
  if (!trimmed) {
    return { ok: false, error: 'Save code is empty.' };
  }
  try {
    let json: string;
    if (typeof Buffer !== 'undefined') {
      json = Buffer.from(trimmed, 'base64').toString('utf8');
    } else {
      const binary = atob(trimmed);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      json = new TextDecoder().decode(bytes);
    }
    const parsed = JSON.parse(json);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.username !== 'string') {
      return { ok: false, error: 'Invalid Blade Ball save payload.' };
    }
    return { ok: true, progress: sanitizeProgress(parsed) };
  } catch {
    return { ok: false, error: 'Malformed Base64 save code.' };
  }
}

export function isArenaId(val: unknown): val is ArenaId {
  return ARENAS.some((a) => a.id === val);
}
