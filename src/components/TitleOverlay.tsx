import React from 'react';
import { SaveProgress } from '../game/types';

interface TitleOverlayProps {
  progress: SaveProgress;
  onStart: () => void;
  onOpenSettings: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  progress,
  onStart,
  onOpenSettings,
}) => {
  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-between p-6 md:p-10 pointer-events-none">
      {/* Top quiet profile summary */}
      <div className="flex items-center justify-between">
        <div className="tactical-panel px-3.5 py-2 text-xs font-semibold text-slate-200 flex items-center gap-3 pointer-events-auto">
          <span>{progress.username}</span>
          <span className="text-slate-500">/</span>
          <span className="font-mono-tabular text-amber-400">{progress.coins} COINS</span>
          <span className="text-slate-500">/</span>
          <span className="font-mono-tabular text-slate-300">{progress.wins} WINS</span>
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          className="tactical-btn pointer-events-auto bg-[#0f172a] hover:bg-[#1e293b] border-slate-600 px-3.5 py-2 text-xs font-bold text-slate-100 whitespace-nowrap"
        >
          SETTINGS
        </button>
      </div>

      {/* Main Title Emblem & Primary Start CTA anchored over lower-left calm region */}
      <div className="max-w-lg pointer-events-auto">
        <div className="tactical-panel p-6 md:p-7">
          <div className="flex items-center gap-4 mb-4">
            {/* Bespoke inline SVG crossed-blade & homing sphere crest */}
            <svg
              viewBox="0 0 64 64"
              className="w-14 h-14 shrink-0"
              aria-hidden="true"
            >
              <rect x="2" y="2" width="60" height="60" fill="#1e293b" stroke="#475569" strokeWidth="3" />
              <path d="M14 50 L48 14 L52 18 L18 54 Z" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2" />
              <path d="M50 50 L16 14 L12 18 L46 54 Z" fill="#cbd5e1" stroke="#0f172a" strokeWidth="2" />
              <circle cx="32" cy="32" r="11" fill="#dc2626" stroke="#0f172a" strokeWidth="3" />
              <circle cx="29" cy="29" r="3.5" fill="#fca5a5" />
              <path d="M22 32 A10 10 0 0 0 42 32" fill="none" stroke="#f59e0b" strokeWidth="2.5" />
            </svg>
            <div>
              <h1 className="text-3xl md:text-4xl font-black tracking-tight text-white leading-none">
                BLADE BALL 3D
              </h1>
              <p className="text-xs md:text-sm font-medium text-slate-300 mt-1.5">
                Sky-Island Sanctuary · Real P2P Rooms · Precision Parry Combat
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="tactical-btn bg-[#2563eb] hover:bg-[#1d4ed8] border-[#60a5fa] text-white font-extrabold text-sm tracking-wide px-6 py-3 whitespace-nowrap"
            >
              ENTER SKY SANCTUARY
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="tactical-btn bg-[#1e293b] hover:bg-[#334155] border-slate-500 text-slate-100 font-bold text-sm px-4 py-3 whitespace-nowrap"
            >
              PROFILE & CONTROLS
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control hint line */}
      <div className="text-center text-xs font-semibold text-white hud-text-stroke tracking-wide">
        WASD Move · Space Jump · F / E Parry & Portals · RMB Orbit Camera · LMB / Q Ability · Enter to Start
      </div>
    </div>
  );
};
