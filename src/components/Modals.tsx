import React, { useState } from 'react';
import {
  ABILITIES,
  ARENAS,
  ARMOR_THEMES,
  ArenaId,
  GameModeId,
  GfxQuality,
  LmbAction,
  MatchResultsSnapshot,
  ModalId,
  SaveProgress,
  SWORDS,
  TouchMode,
} from '../game/types';
import { RoomStateSnapshot } from '../game/network';
import { decodeSaveBase64, encodeSaveBase64, normalizeRoomCode } from '../game/rules';

interface ModalsProps {
  activeModal: ModalId;
  paused: boolean;
  results: MatchResultsSnapshot | null;
  progress: SaveProgress;
  room: RoomStateSnapshot;
  worldMode: 'lobby' | 'match';
  onCloseModal: () => void;
  onCreateRoom: () => void;
  onJoinRoom: (code: string) => void;
  onLeaveRoom: () => void;
  onUpdateHostConfig: (patch: {
    fillWithBots?: boolean;
    botCount?: number;
    gameMode?: GameModeId;
    selectedArena?: ArenaId;
  }) => void;
  onLaunchMatch: (opts?: { arena?: ArenaId; mode?: GameModeId; botCountOverride?: number }) => void;
  onBuyOrEquipSword: (swordId: string) => void;
  onBuyOrEquipAbility: (abilityId: string) => void;
  onUpdateProgress: (next: SaveProgress) => void;
  onResetCookie: () => void;
  onResumePause: () => void;
  onReturnLobby: () => void;
  onReturnTitle: () => void;
}

const SwordIcon: React.FC<{ blade: string; guard: string; edge: string }> = ({
  blade,
  guard,
  edge,
}) => (
  <svg viewBox="0 0 48 48" className="w-10 h-10 shrink-0" aria-hidden="true">
    <rect x="2" y="2" width="44" height="44" fill="#0f172a" stroke="#334155" strokeWidth="2" />
    <path d="M12 36 L34 10 L38 14 L16 40 Z" fill={blade} stroke={edge} strokeWidth="1.5" />
    <path d="M10 28 L20 38 L17 41 L7 31 Z" fill={guard} />
    <line x1="8" y1="40" x2="14" y2="34" stroke="#94a3b8" strokeWidth="3.5" />
  </svg>
);

export const Modals: React.FC<ModalsProps> = ({
  activeModal,
  paused,
  results,
  progress,
  room,
  worldMode,
  onCloseModal,
  onCreateRoom,
  onJoinRoom,
  onLeaveRoom,
  onUpdateHostConfig,
  onLaunchMatch,
  onBuyOrEquipSword,
  onBuyOrEquipAbility,
  onUpdateProgress,
  onResetCookie,
  onResumePause,
  onReturnLobby,
  onReturnTitle,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [soloArena, setSoloArena] = useState<ArenaId>('colosseum');
  const [soloBotCount, setSoloBotCount] = useState(3);
  const [soloMode, setSoloMode] = useState<GameModeId>('classic');
  const [saveCodeInput, setSaveCodeInput] = useState('');
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const copyRoomCode = () => {
    if (!room.roomCode) return;
    navigator.clipboard?.writeText(room.roomCode).catch(() => {});
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 1800);
  };

  // 1. VICTORY & FINAL MATCH STANDINGS OVERLAY
  if (results) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
        <div className="tactical-panel w-full max-w-2xl p-6" data-testid="victory-standings-modal">
          <div className="flex items-start justify-between gap-4 border-b-2 border-slate-700 pb-4">
            <div>
              <div className="text-xs font-extrabold text-amber-400 tracking-widest">
                MATCH COMPLETE · {ARENAS.find((a) => a.id === results.arenaId)?.name.toUpperCase()}
              </div>
              <h2 className="text-2xl md:text-3xl font-black text-white mt-1">
                #1 CHAMPION: {results.championName}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-[11px] font-bold text-slate-400">AUTO-RETURN</div>
              <div className="font-mono-tabular text-2xl font-black text-sky-400">
                {results.returnCountdown}s
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 my-4">
            <div className="tactical-card p-3">
              <div className="text-[11px] font-bold text-slate-400">COINS EARNED</div>
              <div className="font-mono-tabular text-xl font-black text-amber-400">
                +{results.localCoinsEarned}
              </div>
            </div>
            <div className="tactical-card p-3">
              <div className="text-[11px] font-bold text-slate-400">PEAK BALL SPEED</div>
              <div className="font-mono-tabular text-xl font-black text-red-400">
                {results.peakSpeedKmh} KM/H
              </div>
            </div>
            <div className="tactical-card p-3">
              <div className="text-[11px] font-bold text-slate-400">MATCH TYPE</div>
              <div className="font-mono-tabular text-sm font-extrabold text-slate-100 mt-1">
                {results.hadBots ? '[ ! ] BOTS PRESENT' : '100% HUMAN'}
              </div>
            </div>
          </div>

          <div className="max-h-56 overflow-y-auto border-2 border-slate-700">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#1e293b] text-slate-300 font-extrabold border-b-2 border-slate-700">
                <tr>
                  <th className="px-3 py-2">RANK</th>
                  <th className="px-3 py-2">FIGHTER</th>
                  <th className="px-3 py-2">TYPE</th>
                  <th className="px-3 py-2 text-right">ELIMS</th>
                  <th className="px-3 py-2 text-right">COINS</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800 bg-[#0f172a]">
                {results.standings.map((row) => (
                  <tr key={row.id} className={row.isLocal ? 'bg-blue-950/60' : ''}>
                    <td className="px-3 py-2 font-mono-tabular font-black text-amber-300">
                      #{row.rank}
                    </td>
                    <td className="px-3 py-2 font-bold text-white">
                      {row.username} {row.isLocal ? '(YOU)' : ''}
                    </td>
                    <td className="px-3 py-2 font-mono-tabular font-bold">
                      <span className={row.isBot ? 'text-amber-400' : 'text-sky-400'}>
                        {row.isBot ? '! BOT' : 'HUMAN'}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right font-mono-tabular font-bold text-slate-200">
                      {row.eliminations}
                    </td>
                    <td className="px-3 py-2 text-right font-mono-tabular font-bold text-amber-400">
                      +{row.coinsEarned}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex justify-end gap-3 mt-5">
            <button
              type="button"
              data-start="true"
              onClick={onReturnLobby}
              className="tactical-btn bg-[#2563eb] hover:bg-[#1d4ed8] border-blue-300 px-5 py-2.5 text-xs font-extrabold text-white"
            >
              RETURN TO SKY LOBBY NOW
            </button>
          </div>
        </div>
      </div>
    );
  }

  // 2. PAUSE MODAL
  if (paused && !activeModal) {
    return (
      <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 p-4">
        <div className="tactical-panel w-full max-w-sm p-6 text-center" data-testid="pause-modal">
          <h2 className="text-2xl font-black text-white">PAUSED</h2>
          <p className="text-xs text-slate-400 mt-1">
            {worldMode === 'match' ? 'Arena Match Paused' : 'Sky-Island Sanctuary'}
          </p>
          <div className="flex flex-col gap-2.5 mt-5">
            <button
              type="button"
              onClick={onResumePause}
              className="tactical-btn bg-[#2563eb] hover:bg-[#1d4ed8] border-blue-300 py-2.5 text-sm font-extrabold text-white"
            >
              RESUME
            </button>
            {worldMode === 'match' && (
              <button
                type="button"
                onClick={onReturnLobby}
                className="tactical-btn bg-[#dc2626] hover:bg-[#b91c1c] border-red-300 py-2.5 text-sm font-extrabold text-white"
              >
                EXIT TO SKY LOBBY
              </button>
            )}
            <button
              type="button"
              onClick={onReturnTitle}
              className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-slate-500 py-2.5 text-sm font-bold text-slate-200"
            >
              TITLE SCREEN
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeModal) return null;

  const setSetting = <K extends keyof SaveProgress['settings']>(
    key: K,
    val: SaveProgress['settings'][K]
  ) => {
    onUpdateProgress({
      ...progress,
      settings: { ...progress.settings, [key]: val },
    });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-3 md:p-6"
      role="dialog"
      aria-modal="true"
    >
      <div className="tactical-panel w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-3.5 bg-[#1e293b] border-b-2 border-slate-700">
          <div>
            <h2 className="text-lg font-black text-white tracking-tight">
              {activeModal === 'party' && 'ONLINE PARTY & ROOMS'}
              {activeModal === 'solo' && 'SOLO VS AI BOTS'}
              {activeModal === 'modes' && 'GAME MODES & DAYLIGHT ARENAS'}
              {activeModal === 'armory' && 'SWORDS ARMORY'}
              {activeModal === 'abilities' && 'ABILITIES & SKILLS'}
              {activeModal === 'settings' && 'SETTINGS, PROFILE & COOKIE SAVE'}
            </h2>
            <p className="text-[11px] font-semibold text-slate-400">
              Intermission timer automatically pauses while menus are open
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono-tabular text-xs font-extrabold text-amber-400 bg-[#0f172a] border border-slate-600 px-2.5 py-1">
              {progress.coins} COINS
            </span>
            <button
              type="button"
              onClick={onCloseModal}
              aria-label="Close modal"
              className="tactical-btn bg-[#0f172a] hover:bg-slate-800 border-slate-500 px-3 py-1 text-xs font-extrabold text-slate-100"
            >
              CLOSE
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* ==================== ONLINE PARTY & ROOMS ==================== */}
          {activeModal === 'party' && (
            <div className="space-y-4">
              <div className="bg-[#1e293b] border-2 border-blue-500/60 p-3.5 text-xs text-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="text-sky-400">100% Real Players Only</strong> — Zero fake servers or simulated humans. Connect across devices via PeerJS WebRTC or browser tabs with a 5-character Room Code.
                </span>
                <span className="font-mono-tabular text-[11px] text-slate-400">
                  {room.transportLabel}
                </span>
              </div>

              {!room.roomCode ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="tactical-card p-4 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-white">HOST A NEW PARTY ROOM</h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Generate a live 5-character room code and share it with friends. AI bots remain OFF (0) by default.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onCreateRoom}
                      className="tactical-btn bg-[#2563eb] hover:bg-[#1d4ed8] border-blue-300 py-2.5 text-xs font-black text-white"
                    >
                      CREATE ROOM & GENERATE CODE
                    </button>
                  </div>

                  <div className="tactical-card p-4 flex flex-col justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-black text-white">JOIN ROOM BY CODE</h3>
                      <p className="text-xs text-slate-400 mt-1">
                        Enter a host&apos;s 5-character room code to join their real party.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        aria-label="5-Character Room Code"
                        value={joinCode}
                        onChange={(e) => setJoinCode(normalizeRoomCode(e.target.value))}
                        placeholder="e.g. K7M9P"
                        maxLength={5}
                        className="flex-1 bg-[#0f172a] border-2 border-slate-600 px-3 py-2 font-mono-tabular text-sm font-bold text-white uppercase tracking-widest focus:border-blue-400 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => onJoinRoom(joinCode)}
                        className="tactical-btn bg-[#059669] hover:bg-[#047857] border-emerald-300 px-4 py-2 text-xs font-black text-white"
                      >
                        JOIN
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="tactical-card p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-bold text-slate-400">ACTIVE ROOM CODE</div>
                    <div
                      className="font-mono-tabular text-3xl font-black text-white tracking-[0.2em]"
                      data-testid="active-room-code"
                    >
                      {room.roomCode}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={copyRoomCode}
                      className="tactical-btn bg-[#2563eb] hover:bg-[#1d4ed8] border-blue-300 px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      {copiedCode ? 'COPIED CODE' : 'COPY CODE'}
                    </button>
                    <button
                      type="button"
                      onClick={onLeaveRoom}
                      className="tactical-btn bg-[#dc2626] hover:bg-[#b91c1c] border-red-300 px-3.5 py-2 text-xs font-extrabold text-white"
                    >
                      LEAVE ROOM
                    </button>
                  </div>
                </div>
              )}

              {room.errorMessage && (
                <div className="bg-[#7f1d1d] border-2 border-red-400 px-3.5 py-2 text-xs font-bold text-red-100">
                  {room.errorMessage}
                </div>
              )}

              {/* Connected Real Humans Roster */}
              <div className="tactical-card p-4">
                <div className="flex items-center justify-between mb-2.5">
                  <h3 className="text-xs font-extrabold text-slate-300">
                    CONNECTED REAL PLAYERS ({room.members.length} HUMAN)
                  </h3>
                  <span className="font-mono-tabular text-xs font-bold text-amber-400">
                    AI BOTS: {room.botCount}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {room.members.map((m) => (
                    <div
                      key={m.id}
                      className="bg-[#0f172a] border border-slate-700 px-3 py-2 flex items-center justify-between text-xs"
                    >
                      <span className="font-bold text-white">
                        {m.username} {m.id === room.localId ? '(YOU)' : ''}
                      </span>
                      <span className="font-mono-tabular text-[11px] font-bold text-sky-400">
                        {m.isHost ? 'HOST · HUMAN' : 'HUMAN'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Explicit Bot Fill Toggle (Defaults to OFF / 0 Bots) */}
              <div className="tactical-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold text-white">
                      Fill Empty Spaces w/ AI Bots
                    </div>
                    <div className="text-[11px] text-slate-400">
                      OFF (0 bots) by default. Enabling AI bots shows the [ ! ] BOTS PRESENT notice and unlocks instant exit on death.
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!room.isHost}
                    onClick={() => onUpdateHostConfig({ fillWithBots: !room.fillWithBots })}
                    className={`tactical-btn px-4 py-1.5 font-mono-tabular text-xs font-black ${
                      room.fillWithBots
                        ? 'bg-[#d97706] border-amber-300 text-white'
                        : 'bg-[#0f172a] border-slate-600 text-slate-300'
                    }`}
                  >
                    {room.fillWithBots ? `ON (${room.botCount} BOTS)` : 'OFF (0 BOTS)'}
                  </button>
                </div>

                {room.fillWithBots && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-700">
                    <span className="bg-[#78350f] border border-amber-400 px-2.5 py-1 font-mono-tabular text-[11px] font-black text-amber-100">
                      [ ! ] BOTS PRESENT
                    </span>
                    <div className="flex items-center gap-2">
                      <label htmlFor="party-bot-count" className="text-xs font-bold text-slate-300">
                        Bot Count:
                      </label>
                      <input
                        id="party-bot-count"
                        type="range"
                        min={1}
                        max={7}
                        disabled={!room.isHost}
                        value={room.botCount}
                        onChange={(e) => onUpdateHostConfig({ botCount: Number(e.target.value) })}
                        className="w-28 accent-amber-500"
                      />
                      <span className="font-mono-tabular text-xs font-black text-amber-300 w-5">
                        {room.botCount}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={!room.isHost || room.members.length + room.botCount < 2}
                  onClick={() => {
                    onCloseModal();
                    onLaunchMatch();
                  }}
                  className="tactical-btn bg-[#059669] hover:bg-[#047857] border-emerald-300 px-6 py-2.5 text-xs font-black text-white"
                >
                  {room.members.length + room.botCount < 2
                    ? 'NEED 2+ FIGHTERS TO LAUNCH'
                    : 'LAUNCH PARTY MATCH'}
                </button>
              </div>
            </div>
          )}

          {/* ==================== SOLO VS AI BOTS ==================== */}
          {activeModal === 'solo' && (
            <div className="space-y-4">
              <div className="bg-[#78350f] border-2 border-amber-400 px-4 py-2.5 text-xs font-extrabold text-amber-100">
                [ ! ] BOTS PRESENT — Solo skirmishes explicitly spawn AI opponents and unlock the immediate EXIT TO LOBBY NOW button upon elimination.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {ARENAS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setSoloArena(a.id)}
                    className={`tactical-btn p-3.5 text-left ${
                      soloArena === a.id
                        ? 'bg-[#2563eb] border-blue-300 text-white'
                        : 'bg-[#1e293b] border-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-black">{a.name}</div>
                    <div className="text-[11px] opacity-80 mt-1">{a.materialLabel}</div>
                  </button>
                ))}
              </div>

              <div className="tactical-card p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="solo-bots-slider" className="block text-xs font-extrabold text-slate-200 mb-2">
                    AI Bot Opponents: <span className="font-mono-tabular text-amber-400">{soloBotCount}</span>
                  </label>
                  <input
                    id="solo-bots-slider"
                    type="range"
                    min={1}
                    max={7}
                    value={soloBotCount}
                    onChange={(e) => setSoloBotCount(Number(e.target.value))}
                    className="w-full accent-amber-500"
                  />
                </div>
                <div>
                  <div className="text-xs font-extrabold text-slate-200 mb-2">Speed Ruleset</div>
                  <div className="flex gap-2">
                    {(['classic', 'duel', 'turbo'] as GameModeId[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setSoloMode(m)}
                        className={`tactical-btn flex-1 py-1.5 text-xs font-extrabold uppercase ${
                          soloMode === m
                            ? 'bg-[#d97706] border-amber-300 text-white'
                            : 'bg-[#0f172a] border-slate-600 text-slate-300'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    onCloseModal();
                    onLaunchMatch({
                      arena: soloArena,
                      mode: soloMode,
                      botCountOverride: soloBotCount,
                    });
                  }}
                  className="tactical-btn bg-[#d97706] hover:bg-[#b45309] border-amber-300 px-6 py-2.5 text-xs font-black text-white"
                >
                  START SOLO VS {soloBotCount} AI BOTS
                </button>
              </div>
            </div>
          )}

          {/* ==================== GAME MODES & MAPS ==================== */}
          {activeModal === 'modes' && (
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-extrabold text-slate-400 mb-2">COMBAT MODE</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { id: 'classic', label: 'Classic FFA', desc: 'Balanced speed ramp & 1v1 Standoff sudden death' },
                      { id: 'duel', label: '1v1 Duel', desc: 'High-tempo opening velocity for sharp deflects' },
                      { id: 'turbo', label: 'Turbo Overdrive', desc: 'Aggressive KM/H escalation from first serve' },
                    ] as Array<{ id: GameModeId; label: string; desc: string }>
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onUpdateHostConfig({ gameMode: item.id })}
                      className={`tactical-btn p-3.5 text-left ${
                        room.gameMode === item.id
                          ? 'bg-[#059669] border-emerald-300 text-white'
                          : 'bg-[#1e293b] border-slate-600 text-slate-200'
                      }`}
                    >
                      <div className="text-sm font-black">{item.label}</div>
                      <div className="text-[11px] opacity-85 mt-1">{item.desc}</div>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="text-xs font-extrabold text-slate-400 mb-2">ARCHITECTURAL DAYLIGHT ARENAS</h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {ARENAS.map((arena) => (
                    <button
                      key={arena.id}
                      type="button"
                      onClick={() => onUpdateHostConfig({ selectedArena: arena.id })}
                      className={`tactical-btn p-4 text-left ${
                        room.selectedArena === arena.id
                          ? 'bg-[#2563eb] border-blue-300 text-white'
                          : 'bg-[#1e293b] border-slate-600 text-slate-200'
                      }`}
                    >
                      <div className="text-xs font-mono-tabular font-bold uppercase opacity-80">
                        {arena.materialLabel}
                      </div>
                      <div className="text-sm font-black mt-1">{arena.name}</div>
                      <div className="text-xs opacity-85 mt-1.5">{arena.subtitle}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* ==================== SWORDS ARMORY ==================== */}
          {activeModal === 'armory' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {SWORDS.map((sword) => {
                const owned = progress.unlockedSwords.includes(sword.id);
                const equipped = progress.equippedSword === sword.id;
                const canAfford = progress.coins >= sword.price;
                return (
                  <div
                    key={sword.id}
                    className={`tactical-card p-3.5 flex items-center justify-between gap-3 ${
                      equipped ? 'border-blue-400' : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <SwordIcon
                        blade={sword.bladeColor}
                        guard={sword.guardColor}
                        edge={sword.edgeColor}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-black text-white truncate">{sword.name}</div>
                        <div className="text-[11px] text-slate-400">{sword.tagline}</div>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!owned && !canAfford}
                      onClick={() => onBuyOrEquipSword(sword.id)}
                      className={`tactical-btn px-3 py-2 font-mono-tabular text-xs font-black whitespace-nowrap ${
                        equipped
                          ? 'bg-[#059669] border-emerald-300 text-white'
                          : owned
                            ? 'bg-[#2563eb] border-blue-300 text-white'
                            : 'bg-[#d97706] border-amber-300 text-white'
                      }`}
                    >
                      {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `${sword.price} C`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== ABILITIES & SKILLS ==================== */}
          {activeModal === 'abilities' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ABILITIES.map((ab) => {
                const owned = progress.unlockedAbilities.includes(ab.id);
                const equipped = progress.equippedAbility === ab.id;
                const canAfford = progress.coins >= ab.price;
                return (
                  <div
                    key={ab.id}
                    className={`tactical-card p-3.5 flex flex-col justify-between gap-3 ${
                      equipped ? 'border-violet-400' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black text-white">{ab.name}</span>
                        <span className="font-mono-tabular text-[11px] font-bold text-slate-300">
                          {ab.cooldown}s CD
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-sky-400 mt-0.5">{ab.shortRole}</div>
                      <p className="text-xs text-slate-300 mt-1.5">{ab.description}</p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={!owned && !canAfford}
                        onClick={() => onBuyOrEquipAbility(ab.id)}
                        className={`tactical-btn px-3.5 py-1.5 font-mono-tabular text-xs font-black ${
                          equipped
                            ? 'bg-[#059669] border-emerald-300 text-white'
                            : owned
                              ? 'bg-[#7c3aed] border-violet-300 text-white'
                              : 'bg-[#d97706] border-amber-300 text-white'
                        }`}
                      >
                        {equipped ? 'EQUIPPED' : owned ? 'EQUIP' : `UNLOCK ${ab.price} C`}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* ==================== EXPANDED SETTINGS & PROFILE ==================== */}
          {activeModal === 'settings' && (
            <div className="space-y-5">
              {/* Profile Username & 8-Color Armor Picker */}
              <div className="tactical-card p-4 space-y-4">
                <div>
                  <label htmlFor="username-input" className="block text-xs font-extrabold text-slate-300 mb-1.5">
                    LIVE FIGHTER USERNAME (UPDATES 3D NAMEPLATE, HUD & COOKIE IMMEDIATELY)
                  </label>
                  <input
                    id="username-input"
                    type="text"
                    maxLength={16}
                    value={progress.username}
                    onChange={(e) =>
                      onUpdateProgress({
                        ...progress,
                        username: e.target.value.slice(0, 16),
                      })
                    }
                    className="w-full max-w-xs bg-[#0f172a] border-2 border-slate-600 px-3 py-2 text-sm font-bold text-white focus:border-blue-400 focus:outline-none"
                  />
                </div>

                <div>
                  <div className="text-xs font-extrabold text-slate-300 mb-2">
                    FIGHTER ARMOR & CAPE THEME (8 COLORS)
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {ARMOR_THEMES.map((theme) => (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => onUpdateProgress({ ...progress, armorId: theme.id })}
                        className={`tactical-btn p-2 flex items-center gap-2 text-left text-xs font-bold ${
                          progress.armorId === theme.id
                            ? 'bg-[#0f172a] border-white text-white'
                            : 'bg-[#0f172a] border-slate-600 text-slate-300'
                        }`}
                      >
                        <span
                          className="w-4 h-4 shrink-0 border border-white/40"
                          style={{ backgroundColor: theme.primary }}
                        />
                        <span className="truncate">{theme.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Controls, Camera & Audio Sliders */}
              <div className="tactical-card p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <div className="text-xs font-extrabold text-slate-300 mb-1.5">LEFT-CLICK (LMB) BINDING</div>
                  <div className="flex gap-2">
                    {(
                      [
                        { id: 'ability', label: 'LMB: Ability / Dash' },
                        { id: 'parry', label: 'LMB: Parry' },
                      ] as Array<{ id: LmbAction; label: string }>
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSetting('lmbAction', opt.id)}
                        className={`tactical-btn flex-1 py-2 text-xs font-extrabold ${
                          progress.settings.lmbAction === opt.id
                            ? 'bg-[#2563eb] border-blue-300 text-white'
                            : 'bg-[#0f172a] border-slate-600 text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-extrabold text-slate-300 mb-1.5">TOUCH CONTROLS MODE</div>
                  <div className="flex gap-2">
                    {(['AUTO', 'ON', 'OFF'] as TouchMode[]).map((tm) => (
                      <button
                        key={tm}
                        type="button"
                        onClick={() => setSetting('touchMode', tm)}
                        className={`tactical-btn flex-1 py-2 font-mono-tabular text-xs font-extrabold ${
                          progress.settings.touchMode === tm
                            ? 'bg-[#2563eb] border-blue-300 text-white'
                            : 'bg-[#0f172a] border-slate-600 text-slate-300'
                        }`}
                      >
                        {tm}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="sens-slider" className="flex justify-between text-xs font-bold text-slate-300 mb-1">
                    <span>CAMERA SENSITIVITY</span>
                    <span className="font-mono-tabular text-sky-400">{progress.settings.sensitivity.toFixed(1)}x</span>
                  </label>
                  <input
                    id="sens-slider"
                    type="range"
                    min={0.3}
                    max={2.5}
                    step={0.1}
                    value={progress.settings.sensitivity}
                    onChange={(e) => setSetting('sensitivity', Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="fov-slider" className="flex justify-between text-xs font-bold text-slate-300 mb-1">
                    <span>CAMERA FOV</span>
                    <span className="font-mono-tabular text-sky-400">{progress.settings.fov}°</span>
                  </label>
                  <input
                    id="fov-slider"
                    type="range"
                    min={55}
                    max={95}
                    step={1}
                    value={progress.settings.fov}
                    onChange={(e) => setSetting('fov', Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <label htmlFor="sfx-slider" className="flex justify-between text-xs font-bold text-slate-300 mb-1">
                    <span>SFX VOLUME</span>
                    <span className="font-mono-tabular text-sky-400">{Math.round(progress.settings.sfxVolume * 100)}%</span>
                  </label>
                  <input
                    id="sfx-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={progress.settings.sfxVolume}
                    onChange={(e) => setSetting('sfxVolume', Number(e.target.value))}
                    className="w-full accent-blue-500"
                  />
                </div>

                <div>
                  <div className="text-xs font-extrabold text-slate-300 mb-1.5">GFX QUALITY</div>
                  <div className="flex gap-2">
                    {(['HIGH', 'MED', 'FAST'] as GfxQuality[]).map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => setSetting('gfxQuality', q)}
                        className={`tactical-btn flex-1 py-1.5 font-mono-tabular text-xs font-extrabold ${
                          progress.settings.gfxQuality === q
                            ? 'bg-[#059669] border-emerald-300 text-white'
                            : 'bg-[#0f172a] border-slate-600 text-slate-300'
                        }`}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between bg-[#0f172a] border border-slate-700 px-3 py-2">
                  <span className="text-xs font-bold text-slate-200">IMPACT CAMERA SHAKE</span>
                  <button
                    type="button"
                    onClick={() => setSetting('impactShake', !progress.settings.impactShake)}
                    className={`tactical-btn px-3 py-1 font-mono-tabular text-xs font-black ${
                      progress.settings.impactShake
                        ? 'bg-[#059669] border-emerald-300 text-white'
                        : 'bg-[#1e293b] border-slate-600 text-slate-300'
                    }`}
                  >
                    {progress.settings.impactShake ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center justify-between bg-[#0f172a] border border-slate-700 px-3 py-2">
                  <span className="text-xs font-bold text-slate-200">SHOW LIVE FPS COUNTER</span>
                  <button
                    type="button"
                    onClick={() => setSetting('showFps', !progress.settings.showFps)}
                    className={`tactical-btn px-3 py-1 font-mono-tabular text-xs font-black ${
                      progress.settings.showFps
                        ? 'bg-[#059669] border-emerald-300 text-white'
                        : 'bg-[#1e293b] border-slate-600 text-slate-300'
                    }`}
                  >
                    {progress.settings.showFps ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* 1-Year Browser Cookie Save Export / Import & Two-Step Reset */}
              <div className="tactical-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-extrabold text-white">
                      1-YEAR BROWSER COOKIE SAVE (blade_ball_3d_progress)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Career: {progress.wins} Wins · {progress.eliminations} Eliminations · Peak {progress.peakSpeedKmh} KM/H
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const code = encodeSaveBase64(progress);
                      setSaveCodeInput(code);
                      navigator.clipboard?.writeText(code).catch(() => {});
                      setSaveFeedback('Exported Base64 save code & copied to clipboard.');
                    }}
                    className="tactical-btn bg-[#2563eb] border-blue-300 px-3 py-1.5 text-xs font-extrabold text-white"
                  >
                    EXPORT SAVE CODE
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    aria-label="Base64 Save Code"
                    value={saveCodeInput}
                    onChange={(e) => setSaveCodeInput(e.target.value)}
                    placeholder="Paste Base64 save code to import..."
                    className="flex-1 bg-[#0f172a] border-2 border-slate-600 px-3 py-1.5 font-mono-tabular text-xs text-slate-200 focus:border-blue-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const res = decodeSaveBase64(saveCodeInput);
                      if (res.ok && res.progress) {
                        onUpdateProgress(res.progress);
                        setSaveFeedback('Save code imported & written to 1-year cookie!');
                      } else {
                        setSaveFeedback(res.error ?? 'Invalid save code.');
                      }
                    }}
                    className="tactical-btn bg-[#059669] border-emerald-300 px-3.5 py-1.5 text-xs font-extrabold text-white"
                  >
                    IMPORT
                  </button>
                </div>

                {saveFeedback && (
                  <div className="text-xs font-bold text-emerald-300">{saveFeedback}</div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-700">
                  <span className="text-xs text-slate-400">Clear cookie & restore starter profile</span>
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-red-500 px-3 py-1.5 text-xs font-extrabold text-red-300"
                    >
                      RESET COOKIE SAVE
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onResetCookie();
                          setConfirmReset(false);
                          setSaveFeedback('Cookie save reset to defaults.');
                        }}
                        className="tactical-btn bg-[#dc2626] border-red-300 px-3 py-1.5 text-xs font-black text-white"
                      >
                        CONFIRM RESET?
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="tactical-btn bg-[#0f172a] border-slate-500 px-2.5 py-1.5 text-xs font-bold text-slate-300"
                      >
                        CANCEL
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
