import React from 'react';
import {
  ABILITIES,
  ARENAS,
  ArenaId,
  GfxQuality,
  HudSnapshot,
  ModalId,
  SaveProgress,
  TouchMode,
} from '../game/types';
import { RoomStateSnapshot } from '../game/network';

interface GameHudProps {
  hud: HudSnapshot;
  room: RoomStateSnapshot;
  progress: SaveProgress;
  cookieSavedVisible: boolean;
  activeModal: ModalId;
  touchActive: boolean;
  onOpenModal: (modal: ModalId) => void;
  onVoteMap: (arena: ArenaId) => void;
  onCycleGfx: () => void;
  onCycleTouch: () => void;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onExitToLobbyNow: () => void;
  onTriggerParry: () => void;
  onTriggerAbility: () => void;
}

export const GameHud: React.FC<GameHudProps> = ({
  hud,
  room,
  progress,
  cookieSavedVisible,
  activeModal,
  touchActive,
  onOpenModal,
  onVoteMap,
  onCycleGfx,
  onCycleTouch,
  onToggleMute,
  onTogglePause,
  onExitToLobbyNow,
  onTriggerParry,
  onTriggerAbility,
}) => {
  const equippedAbility = ABILITIES.find((a) => a.id === progress.equippedAbility) ?? ABILITIES[0];
  const gfxNext: Record<GfxQuality, string> = { HIGH: 'HIGH', MED: 'MED', FAST: 'FAST' };
  const touchLabel: Record<TouchMode, string> = { AUTO: 'AUTO', ON: 'ON', OFF: 'OFF' };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none">
      {/* Targeted Red Screen-Edge Alert Border */}
      {hud.isLocalTargeted && (
        <div
          className="fixed inset-0 pointer-events-none border-[6px] border-red-600"
          data-testid="target-alert-border"
        />
      )}

      {/* Offscreen Directional Arrow (BALL ▲) when targeted */}
      {hud.offscreenBall.visible && (
        <div
          className="fixed z-30 pointer-events-none -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${hud.offscreenBall.x}%`, top: `${hud.offscreenBall.y}%` }}
        >
          <div className="bg-[#dc2626] border-2 border-red-200 px-2.5 py-1 text-white font-mono-tabular text-xs font-black flex items-center gap-1 shadow">
            <span>BALL</span>
            <span
              className="inline-block"
              style={{ transform: `rotate(${hud.offscreenBall.angleDeg}deg)` }}
            >
              ▲
            </span>
          </div>
        </div>
      )}

      {/* TOP BAR CLUSTER */}
      <div className="flex items-start justify-between gap-2 p-2 md:p-3.5">
        {/* TOP-LEFT: Online Party First + Compact Profile & Portal Shortcuts */}
        <div className="flex flex-col gap-1 pointer-events-auto max-w-[36vw] sm:max-w-[44vw]">
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Online-First Primary Party Button */}
            <button
              type="button"
              onClick={() => onOpenModal(activeModal === 'party' ? null : 'party')}
              className="tactical-btn bg-[#2563eb] hover:bg-[#1d4ed8] border-blue-300 px-2.5 sm:px-3 py-1.5 text-[11px] sm:text-xs font-extrabold text-white whitespace-nowrap"
            >
              {room.roomCode ? `PARTY • ${room.roomCode}` : 'ONLINE PARTY'}
            </button>

            {hud.worldMode === 'lobby' && (
              <>
                <button
                  type="button"
                  onClick={() => onOpenModal('solo')}
                  className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-amber-500 px-2.5 py-1.5 text-xs font-bold text-amber-300 whitespace-nowrap hidden sm:inline-block"
                >
                  SOLO VS BOTS
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('armory')}
                  className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-slate-500 px-2.5 py-1.5 text-xs font-bold text-slate-100 whitespace-nowrap hidden sm:inline-block"
                >
                  ARMORY
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('abilities')}
                  className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-slate-500 px-2.5 py-1.5 text-xs font-bold text-slate-100 whitespace-nowrap hidden sm:inline-block"
                >
                  ABILITIES
                </button>
                <button
                  type="button"
                  onClick={() => onOpenModal('modes')}
                  className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-slate-500 px-2.5 py-1.5 text-xs font-bold text-slate-100 whitespace-nowrap hidden md:inline-block"
                >
                  MODES
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => onOpenModal(activeModal === 'settings' ? null : 'settings')}
              className="tactical-btn bg-[#0f172a] hover:bg-[#1e293b] border-slate-600 px-2 sm:px-2.5 py-1.5 text-[11px] sm:text-xs font-bold text-slate-200 whitespace-nowrap hidden sm:inline-block"
            >
              SETTINGS
            </button>

            {hud.worldMode === 'match' && hud.botsPresent && touchActive && (
              <button
                type="button"
                onClick={onExitToLobbyNow}
                className="tactical-btn bg-[#78350f] border-amber-400 px-2 py-1 text-[10px] font-black text-amber-100 whitespace-nowrap sm:hidden"
              >
                EXIT LOBBY
              </button>
            )}
          </div>

          {/* Crisp Player Bar + [COOKIE SAVED] Badge (hidden on ultra-compact mobile match HUD to stay <= 15% height) */}
          <div className="hidden sm:flex flex-wrap items-center gap-1.5 text-xs font-semibold text-white hud-text-stroke">
            <span className="bg-[#0f172a] border border-slate-600 px-2 py-0.5 text-slate-100 whitespace-nowrap">
              {progress.username}
            </span>
            <span className="bg-[#0f172a] border border-slate-600 px-2 py-0.5 font-mono-tabular text-amber-400 whitespace-nowrap">
              {progress.coins} COINS
            </span>
            {cookieSavedVisible && (
              <span
                className="bg-[#064e3b] border border-emerald-400 px-2 py-0.5 font-mono-tabular text-[11px] font-bold text-emerald-200 whitespace-nowrap"
                data-testid="cookie-saved-badge"
              >
                [COOKIE SAVED]
              </span>
            )}
          </div>
        </div>

        {/* TOP-CENTER: Intermission Countdown OR Match Speedometer + Standoff / Bots Present Banners */}
        <div className="flex flex-col items-center gap-1 shrink-0">
          {hud.worldMode === 'lobby' ? (
            <div
              className="tactical-panel px-3 sm:px-4 py-1 sm:py-1.5 text-center"
              data-testid="intermission-bar"
            >
              <div className="font-mono-tabular text-[11px] sm:text-sm font-extrabold text-white tracking-wider whitespace-nowrap">
                {hud.intermissionPaused
                  ? `INTERMISSION • ${hud.intermissionSec}s (PAUSED)`
                  : `INTERMISSION • ${hud.intermissionSec}s`}
              </div>
            </div>
          ) : (
            <div className="tactical-panel px-3 sm:px-4 py-1 sm:py-1.5 text-center min-w-[116px] sm:min-w-[148px]">
              <div className="text-[9px] sm:text-[10px] font-bold text-slate-400 tracking-widest whitespace-nowrap">
                {hud.ballCharging ? 'CENTER CHARGE' : 'BALL VELOCITY'}
              </div>
              <div
                className={`font-mono-tabular text-lg sm:text-2xl font-black leading-tight whitespace-nowrap ${
                  hud.isLocalTargeted ? 'text-red-400' : 'text-amber-300'
                }`}
                data-testid="ball-speed-readout"
              >
                {hud.ballSpeedKmh} KM/H
              </div>
            </div>
          )}

          {/* Mandatory [ ! ] BOTS PRESENT Banner whenever AI bots are enabled */}
          {hud.botsPresent && (
            <div
              className="bg-[#78350f] border-2 border-amber-400 px-2.5 sm:px-3 py-0.5 sm:py-1 font-mono-tabular text-[10px] sm:text-xs font-extrabold text-amber-100 tracking-wide whitespace-nowrap"
              data-testid="bots-present-banner"
            >
              [ ! ] BOTS PRESENT
            </div>
          )}

          {/* 1v1 Standoff Sudden Death Banner */}
          {hud.standoffActive && hud.worldMode === 'match' && (
            <div className="bg-[#991b1b] border-2 border-red-300 px-3 py-0.5 sm:py-1 font-mono-tabular text-[10px] sm:text-xs font-black text-white tracking-wider whitespace-nowrap">
              1v1 STANDOFF • SUDDEN DEATH
            </div>
          )}

          {hud.killFeedText && (
            <div className="bg-[#0f172a] border border-slate-500 px-3 py-0.5 text-[11px] font-bold text-slate-100 whitespace-nowrap">
              {hud.killFeedText}
            </div>
          )}

          {hud.statusBanner && (
            <div className="bg-[#1e293b] border-2 border-blue-400 px-3 py-1 text-xs font-bold text-white whitespace-nowrap">
              {hud.statusBanner}
            </div>
          )}
        </div>

        {/* TOP-RIGHT: Utility Controls (FPS, GFX, Touch, Mute, Pause) + Live Arena Fighters Roster */}
        <div className="flex flex-col items-end gap-1.5 pointer-events-auto">
          <div className="flex flex-wrap items-center justify-end gap-1 sm:gap-1.5">
            {progress.settings.showFps && (
              <div
                className="bg-[#0f172a] border-2 border-slate-600 px-2 py-1 font-mono-tabular text-[11px] font-bold text-emerald-400 hidden sm:block whitespace-nowrap"
                data-testid="fps-counter"
              >
                {hud.fps} FPS
              </div>
            )}

            <button
              type="button"
              onClick={onCycleGfx}
              aria-label={`Graphics quality ${progress.settings.gfxQuality}`}
              className="tactical-btn bg-[#0f172a] hover:bg-[#1e293b] border-slate-600 px-2 py-1 font-mono-tabular text-[10px] sm:text-[11px] font-bold text-slate-200 whitespace-nowrap hidden sm:inline-block"
            >
              GFX: {gfxNext[progress.settings.gfxQuality]}
            </button>

            <button
              type="button"
              onClick={onCycleTouch}
              aria-label={`Touch controls ${progress.settings.touchMode}`}
              className="tactical-btn bg-[#0f172a] hover:bg-[#1e293b] border-slate-600 px-2 py-1 font-mono-tabular text-[11px] font-bold text-slate-200 whitespace-nowrap hidden md:inline-block"
            >
              TOUCH: {touchLabel[progress.settings.touchMode]}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={progress.settings.muted ? 'Unmute audio' : 'Mute audio'}
              className="tactical-btn bg-[#0f172a] hover:bg-[#1e293b] border-slate-600 px-2 py-1 text-[10px] sm:text-[11px] font-bold text-slate-200 hidden sm:inline-block"
            >
              {progress.settings.muted ? 'MUTED' : 'SFX'}
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              className="tactical-btn bg-[#0f172a] hover:bg-[#1e293b] border-slate-600 px-2.5 py-1.5 sm:py-1 text-[11px] font-bold text-slate-100 whitespace-nowrap"
            >
              PAUSE
            </button>
          </div>

          {/* Live Arena Fighters (X Alive) Roster during Match */}
          {hud.worldMode === 'match' && (
            <div
              className="tactical-panel p-2.5 w-48 hidden sm:block"
              data-testid="arena-fighters-roster"
            >
              <div className="flex items-center justify-between text-[11px] font-extrabold text-slate-300 border-b border-slate-700 pb-1 mb-1.5">
                <span>ARENA FIGHTERS</span>
                <span className="font-mono-tabular text-emerald-400">{hud.aliveCount} ALIVE</span>
              </div>
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {hud.fighters.map((f) => (
                  <div
                    key={f.id}
                    className={`flex items-center justify-between text-[11px] px-1.5 py-0.5 ${
                      f.alive ? 'bg-[#1e293b] text-slate-100' : 'bg-[#0f172a] text-slate-500 line-through'
                    }`}
                  >
                    <span className="truncate max-w-[105px] font-semibold">
                      {f.username}
                    </span>
                    <span
                      className={`font-mono-tabular text-[10px] font-bold ${
                        f.isBot ? 'text-amber-400' : 'text-sky-400'
                      }`}
                    >
                      {f.isBot ? '! BOT' : 'HUMAN'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* ELIMINATION / SPECTATING OVERLAY (with instant EXIT TO LOBBY NOW when bots present) */}
      {hud.worldMode === 'match' && !hud.localAlive && hud.screenState === 'playing' && (
        <div className="fixed top-28 left-1/2 -translate-x-1/2 z-30 pointer-events-auto">
          <div className="tactical-panel px-5 py-3.5 text-center border-red-500 min-w-[280px]">
            <div className="text-xs font-black text-red-400 tracking-wider">ELIMINATED</div>
            <div className="text-sm font-bold text-white mt-0.5">
              Spectating: {hud.spectatingName ?? 'Arena'}
            </div>
            {hud.botsPresent && (
              <button
                type="button"
                onClick={onExitToLobbyNow}
                className="tactical-btn mt-3 w-full bg-[#dc2626] hover:bg-[#b91c1c] border-red-300 px-4 py-2 text-xs font-black text-white"
              >
                EXIT TO LOBBY NOW
              </button>
            )}
          </div>
        </div>
      )}

      {/* PORTAL PROXIMITY PROMPT IN SKY LOBBY */}
      {hud.worldMode === 'lobby' && hud.nearPortal && !activeModal && (
        <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-25 pointer-events-auto">
          <button
            type="button"
            onClick={() => onOpenModal(hud.nearPortal!.id)}
            className="tactical-btn bg-[#0f172a] hover:bg-[#1e293b] border-blue-400 px-4 py-2 text-xs font-extrabold text-white"
          >
            [E] OPEN {hud.nearPortal.title.toUpperCase()}
          </button>
        </div>
      )}

      {/* BOTTOM DOCK: Map Voting Bar (Sky Lobby, hidden while modal open) OR Combat Action Dock (Arena Match) */}
      {!touchActive && !activeModal && (
        <div className="fixed bottom-3.5 left-1/2 -translate-x-1/2 z-20 pointer-events-auto max-w-[95vw]">
          {hud.worldMode === 'lobby' ? (
            <div className="tactical-panel px-3 py-2 flex items-center gap-2" data-testid="map-voting-bar">
              <span className="text-[11px] font-extrabold text-slate-400 px-1.5 whitespace-nowrap hidden md:inline">
                MAP VOTE
              </span>
              {ARENAS.map((arena) => {
                const selected = hud.localVote === arena.id;
                return (
                  <button
                    key={arena.id}
                    type="button"
                    onClick={() => onVoteMap(arena.id)}
                    className={`tactical-btn px-3 py-1.5 text-left whitespace-nowrap ${
                      selected
                        ? 'bg-[#2563eb] border-blue-300 text-white'
                        : 'bg-[#1e293b] hover:bg-[#334155] border-slate-600 text-slate-200'
                    }`}
                  >
                    <div className="text-[11px] font-extrabold leading-tight">{arena.name}</div>
                    <div className="font-mono-tabular text-[10px] opacity-85">
                      {hud.votes[arena.id] ?? 0} VOTES
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="tactical-panel px-3 py-2 flex items-center gap-3">
              <button
                type="button"
                onClick={onTriggerParry}
                className={`tactical-btn px-4 py-2 text-left min-w-[138px] ${
                  hud.parryActive
                    ? 'bg-[#ef4444] border-red-200 text-white'
                    : hud.parryCooldown > 0
                      ? 'bg-[#1e293b] border-slate-600 text-slate-400'
                      : 'bg-[#dc2626] hover:bg-[#b91c1c] border-red-300 text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-black">
                  <span>PARRY</span>
                  <span className="font-mono-tabular text-[10px] bg-[#0f172a] px-1.5 py-0.5 text-slate-200">
                    {progress.settings.lmbAction === 'parry' ? 'LMB / F' : 'F / E'}
                  </span>
                </div>
                <div className="font-mono-tabular text-[11px] mt-0.5">
                  {hud.parryCooldown > 0 ? `${hud.parryCooldown.toFixed(1)}s CD` : 'READY'}
                </div>
              </button>

              <button
                type="button"
                onClick={onTriggerAbility}
                className={`tactical-btn px-4 py-2 text-left min-w-[168px] ${
                  hud.abilityCooldown > 0
                    ? 'bg-[#1e293b] border-slate-600 text-slate-400'
                    : 'bg-[#2563eb] hover:bg-[#1d4ed8] border-blue-300 text-white'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs font-black">
                  <span className="truncate">{equippedAbility.name.toUpperCase()}</span>
                  <span className="font-mono-tabular text-[10px] bg-[#0f172a] px-1.5 py-0.5 text-slate-200">
                    {progress.settings.lmbAction === 'ability' ? 'LMB / Q' : 'Q / SHIFT'}
                  </span>
                </div>
                <div className="font-mono-tabular text-[11px] mt-0.5">
                  {hud.abilityActiveLabel
                    ? hud.abilityActiveLabel
                    : hud.abilityCooldown > 0
                      ? `${hud.abilityCooldown.toFixed(1)}s CD`
                      : equippedAbility.shortRole}
                </div>
              </button>

              {hud.botsPresent && (
                <button
                  type="button"
                  onClick={onExitToLobbyNow}
                  className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-amber-500 px-3 py-2 text-[11px] font-extrabold text-amber-200 whitespace-nowrap"
                >
                  EXIT LOBBY
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
