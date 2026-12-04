export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';
export type WorldMode = 'lobby' | 'match';
export type ArenaId = 'colosseum' | 'citadel' | 'sakura';
export type GameModeId = 'classic' | 'duel' | 'turbo';
export type GfxQuality = 'HIGH' | 'MED' | 'FAST';
export type TouchMode = 'AUTO' | 'ON' | 'OFF';
export type LmbAction = 'ability' | 'parry';
export type PortalId = 'party' | 'solo' | 'modes' | 'armory' | 'abilities';
export type ModalId = PortalId | 'settings' | null;

export interface SwordDef {
  id: string;
  name: string;
  price: number;
  tagline: string;
  bladeColor: string;
  edgeColor: string;
  guardColor: string;
  gripColor: string;
  pommelColor: string;
  style: 'katana' | 'broadsword' | 'claymore' | 'reaper' | 'rapier';
}

export interface AbilityDef {
  id: string;
  name: string;
  price: number;
  cooldown: number;
  shortRole: string;
  description: string;
  accentColor: string;
}

export interface ArmorTheme {
  id: string;
  name: string;
  primary: string;
  trim: string;
  cape: string;
}

export interface ArenaDef {
  id: ArenaId;
  name: string;
  subtitle: string;
  materialLabel: string;
  accentColor: string;
  skyHex: string;
  radius: number;
}

export interface PortalDef {
  id: PortalId;
  title: string;
  shortLabel: string;
  position: [number, number, number];
  yaw: number;
  color: string;
  walkwayColor: string;
}

export interface GameSettings {
  lmbAction: LmbAction;
  touchMode: TouchMode;
  sensitivity: number;
  fov: number;
  sfxVolume: number;
  impactShake: boolean;
  showFps: boolean;
  gfxQuality: GfxQuality;
  muted: boolean;
}

export interface SaveProgress {
  version: number;
  username: string;
  armorId: string;
  coins: number;
  wins: number;
  eliminations: number;
  peakSpeedKmh: number;
  unlockedSwords: string[];
  equippedSword: string;
  unlockedAbilities: string[];
  equippedAbility: string;
  settings: GameSettings;
}

export interface RoomMember {
  id: string;
  username: string;
  armorId: string;
  swordId: string;
  abilityId: string;
  isHost: boolean;
  isBot: boolean;
  voteArena: ArenaId | null;
}

export interface ArenaFighterInfo {
  id: string;
  username: string;
  armorId: string;
  isBot: boolean;
  isLocal: boolean;
  alive: boolean;
  eliminations: number;
}

export interface MatchStanding {
  rank: number;
  id: string;
  username: string;
  isBot: boolean;
  isLocal: boolean;
  eliminations: number;
  survivedSec: number;
  coinsEarned: number;
}

export interface MatchResultsSnapshot {
  arenaId: ArenaId;
  championName: string;
  championIsBot: boolean;
  peakSpeedKmh: number;
  standings: MatchStanding[];
  localCoinsEarned: number;
  hadBots: boolean;
  returnCountdown: number;
}

export interface OffscreenBallIndicator {
  visible: boolean;
  x: number;
  y: number;
  angleDeg: number;
}

export interface HudSnapshot {
  screenState: GameScreenState;
  worldMode: WorldMode;
  activeArena: ArenaId;
  gameMode: GameModeId;
  intermissionSec: number;
  intermissionPaused: boolean;
  votes: Record<ArenaId, number>;
  localVote: ArenaId;
  fps: number;
  nearPortal: PortalDef | null;
  ballSpeedKmh: number;
  ballCharging: boolean;
  ballTargetId: string | null;
  isLocalTargeted: boolean;
  standoffActive: boolean;
  parryCooldown: number;
  parryMaxCooldown: number;
  parryActive: boolean;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  abilityActiveLabel: string | null;
  fighters: ArenaFighterInfo[];
  aliveCount: number;
  botsPresent: boolean;
  localAlive: boolean;
  spectatingName: string | null;
  killFeedText: string | null;
  offscreenBall: OffscreenBallIndicator;
  results: MatchResultsSnapshot | null;
  statusBanner: string | null;
}

export const SWORDS: SwordDef[] = [
  {
    id: 'katana',
    name: 'Forged Katana',
    price: 0,
    tagline: 'Balanced curved steel with bronze tsuba',
    bladeColor: '#e2e8f0',
    edgeColor: '#ffffff',
    guardColor: '#b45309',
    gripColor: '#1e3a5f',
    pommelColor: '#d97706',
    style: 'katana',
  },
  {
    id: 'broadsword',
    name: 'Royal Broadsword',
    price: 150,
    tagline: 'Wide knightly steel & gilded crossguard',
    bladeColor: '#cbd5e1',
    edgeColor: '#f8fafc',
    guardColor: '#eab308',
    gripColor: '#7f1d1d',
    pommelColor: '#dc2626',
    style: 'broadsword',
  },
  {
    id: 'claymore',
    name: 'Sunblade Claymore',
    price: 350,
    tagline: 'Two-handed greatsword with solar spine',
    bladeColor: '#fef3c7',
    edgeColor: '#fbbf24',
    guardColor: '#d97706',
    gripColor: '#78350f',
    pommelColor: '#f59e0b',
    style: 'claymore',
  },
  {
    id: 'reaper',
    name: 'Obsidian Reaper',
    price: 600,
    tagline: 'Volcanic glass cleaver with crimson bevel',
    bladeColor: '#1e293b',
    edgeColor: '#ef4444',
    guardColor: '#475569',
    gripColor: '#0f172a',
    pommelColor: '#b91c1c',
    style: 'reaper',
  },
  {
    id: 'rapier',
    name: 'Celestial Rapier',
    price: 900,
    tagline: 'Tapered dueling needle & gold basket hilt',
    bladeColor: '#f1f5f9',
    edgeColor: '#38bdf8',
    guardColor: '#f59e0b',
    gripColor: '#1e3a8a',
    pommelColor: '#0284c7',
    style: 'rapier',
  },
];

export const ABILITIES: AbilityDef[] = [
  {
    id: 'surge_dash',
    name: 'Surge Dash',
    price: 0,
    cooldown: 4.0,
    shortRole: 'Burst Evade',
    description: 'Propels you forward at high velocity to break angles or close distance.',
    accentColor: '#2563eb',
  },
  {
    id: 'aegis_shield',
    name: 'Aegis Shield',
    price: 200,
    cooldown: 8.0,
    shortRole: 'Auto-Deflect Barrier',
    description: 'Raises a 1.6s gilded steel dome that automatically deflects the incoming ball.',
    accentColor: '#d97706',
  },
  {
    id: 'raging_deflect',
    name: 'Raging Deflect',
    price: 350,
    cooldown: 7.0,
    shortRole: 'Overdrive Strike',
    description: 'Empowers your next parry for +45% ball speed and a widened impact shockwave.',
    accentColor: '#dc2626',
  },
  {
    id: 'telekinesis',
    name: 'Telekinesis',
    price: 500,
    cooldown: 9.0,
    shortRole: 'Mid-Air Freeze',
    description: 'Halts the ball in mid-air for 0.85s then redirects it at the nearest rival.',
    accentColor: '#7c3aed',
  },
  {
    id: 'shadow_cloak',
    name: 'Shadow Cloak',
    price: 650,
    cooldown: 10.0,
    shortRole: 'Aggro Drop + Haste',
    description: 'Turns you translucent for 2.2s, boosts speed +35%, and drops ball lock-on.',
    accentColor: '#475569',
  },
  {
    id: 'sky_leap',
    name: 'Sky Leap',
    price: 800,
    cooldown: 6.0,
    shortRole: 'Aerial Vault',
    description: 'Launches high above the arena with an expanded mid-air parry reach.',
    accentColor: '#059669',
  },
];

export const ARMOR_THEMES: ArmorTheme[] = [
  { id: 'cobalt', name: 'Royal Cobalt', primary: '#2563eb', trim: '#f59e0b', cape: '#1d4ed8' },
  { id: 'crimson', name: 'Crimson Vanguard', primary: '#dc2626', trim: '#fbbf24', cape: '#991b1b' },
  { id: 'emerald', name: 'Emerald Warden', primary: '#059669', trim: '#fde68a', cape: '#065f46' },
  { id: 'solar', name: 'Solar Gold', primary: '#d97706', trim: '#fef3c7', cape: '#92400e' },
  { id: 'obsidian', name: 'Obsidian Slate', primary: '#334155', trim: '#ef4444', cape: '#0f172a' },
  { id: 'amethyst', name: 'Amethyst Knight', primary: '#7c3aed', trim: '#e2e8f0', cape: '#5b21b6' },
  { id: 'glacier', name: 'Glacier White', primary: '#e2e8f0', trim: '#0284c7', cape: '#38bdf8' },
  { id: 'copper', name: 'Copper Forge', primary: '#c2410c', trim: '#cbd5e1', cape: '#7c2d12' },
];

export const ARENAS: ArenaDef[] = [
  {
    id: 'colosseum',
    name: 'Grand Sunlit Colosseum',
    subtitle: 'Veined marble amphitheater & fluted colonnade ring',
    materialLabel: 'Veined Marble',
    accentColor: '#2563eb',
    skyHex: '#7cc4f5',
    radius: 31,
  },
  {
    id: 'citadel',
    name: 'Sunken Sandstone Citadel',
    subtitle: 'Weathered desert masonry, obelisks & stepped pyramid',
    materialLabel: 'Sandstone Masonry',
    accentColor: '#d97706',
    skyHex: '#e8c493',
    radius: 31,
  },
  {
    id: 'sakura',
    name: 'Imperial Sakura Courtyard',
    subtitle: 'Cobblestone shrine plaza, vermilion torii & pagoda',
    materialLabel: 'Shrine Cobblestone',
    accentColor: '#dc2626',
    skyHex: '#9fd4f8',
    radius: 31,
  },
];

export const LOBBY_PORTALS: PortalDef[] = [
  {
    id: 'party',
    title: 'Online Party & Rooms',
    shortLabel: 'ONLINE PARTY',
    position: [0, 0, -21],
    yaw: 0,
    color: '#2563eb',
    walkwayColor: '#1d4ed8',
  },
  {
    id: 'solo',
    title: 'Solo vs AI Bots',
    shortLabel: 'SOLO VS BOTS',
    position: [-15.5, 0, -14.5],
    yaw: Math.PI * 0.25,
    color: '#d97706',
    walkwayColor: '#b45309',
  },
  {
    id: 'modes',
    title: 'Game Modes & Maps',
    shortLabel: 'MODES & MAPS',
    position: [15.5, 0, -14.5],
    yaw: -Math.PI * 0.25,
    color: '#059669',
    walkwayColor: '#047857',
  },
  {
    id: 'armory',
    title: 'Swords Armory',
    shortLabel: 'SWORDS ARMORY',
    position: [-21, 0, 1],
    yaw: Math.PI * 0.5,
    color: '#dc2626',
    walkwayColor: '#b91c1c',
  },
  {
    id: 'abilities',
    title: 'Abilities & Skills',
    shortLabel: 'ABILITIES',
    position: [21, 0, 1],
    yaw: -Math.PI * 0.5,
    color: '#7c3aed',
    walkwayColor: '#6d28d9',
  },
];

export const DEFAULT_SETTINGS: GameSettings = {
  lmbAction: 'ability',
  touchMode: 'AUTO',
  sensitivity: 1.0,
  fov: 70,
  sfxVolume: 0.75,
  impactShake: true,
  showFps: true,
  gfxQuality: 'HIGH',
  muted: false,
};

export const DEFAULT_PROGRESS: SaveProgress = {
  version: 1,
  username: 'BladeKnight',
  armorId: 'cobalt',
  coins: 120,
  wins: 0,
  eliminations: 0,
  peakSpeedKmh: 0,
  unlockedSwords: ['katana'],
  equippedSword: 'katana',
  unlockedAbilities: ['surge_dash'],
  equippedAbility: 'surge_dash',
  settings: { ...DEFAULT_SETTINGS },
};
