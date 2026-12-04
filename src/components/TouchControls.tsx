import React, { useRef, useState } from 'react';

interface TouchControlsProps {
  visible: boolean;
  isMatch: boolean;
  parryCooldown: number;
  abilityCooldown: number;
  onJoystick: (x: number, y: number) => void;
  onCameraDelta: (dx: number, dy: number) => void;
  onParry: () => void;
  onAbility: () => void;
  onJump: () => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  visible,
  isMatch,
  parryCooldown,
  abilityCooldown,
  onJoystick,
  onCameraDelta,
  onParry,
  onAbility,
  onJump,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const joyTouchId = useRef<number | null>(null);
  const joyOrigin = useRef({ x: 0, y: 0 });
  const camTouchId = useRef<number | null>(null);
  const camLast = useRef({ x: 0, y: 0 });

  if (!visible) return null;

  const maxR = 44;

  const handleJoyStart = (e: React.TouchEvent) => {
    if (joyTouchId.current !== null) return;
    const t = e.changedTouches[0];
    joyTouchId.current = t.identifier;
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    joyOrigin.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(t.clientX, t.clientY);
  };

  const updateJoy = (cx: number, cy: number) => {
    let dx = cx - joyOrigin.current.x;
    let dy = cy - joyOrigin.current.y;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onJoystick(dx / maxR, dy / maxR);
  };

  const handleJoyMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchId.current) {
        updateJoy(t.clientX, t.clientY);
        break;
      }
    }
  };

  const handleJoyEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchId.current) {
        joyTouchId.current = null;
        setKnob({ x: 0, y: 0 });
        onJoystick(0, 0);
        break;
      }
    }
  };

  const handleCamStart = (e: React.TouchEvent) => {
    if (camTouchId.current !== null) return;
    const t = e.changedTouches[0];
    camTouchId.current = t.identifier;
    camLast.current = { x: t.clientX, y: t.clientY };
  };

  const handleCamMove = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === camTouchId.current) {
        const dx = t.clientX - camLast.current.x;
        const dy = t.clientY - camLast.current.y;
        camLast.current = { x: t.clientX, y: t.clientY };
        onCameraDelta(dx * 1.4, dy * 1.4);
        break;
      }
    }
  };

  const handleCamEnd = (e: React.TouchEvent) => {
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === camTouchId.current) {
        camTouchId.current = null;
        break;
      }
    }
  };

  return (
    <div className="fixed inset-0 z-20 pointer-events-none" data-testid="touch-controls">
      {/* Touch-drag camera rotation zone across upper-right open area */}
      <div
        className="absolute right-0 top-16 bottom-44 w-1/2 pointer-events-auto touch-none"
        onTouchStart={handleCamStart}
        onTouchMove={handleCamMove}
        onTouchEnd={handleCamEnd}
        onTouchCancel={handleCamEnd}
        aria-label="Touch drag to rotate camera"
      />

      {/* Bottom-left Floating Virtual Joystick */}
      <div
        className="absolute bottom-6 left-6 w-28 h-28 rounded-full bg-[#0f172a]/85 border-2 border-slate-500 flex items-center justify-center pointer-events-auto touch-none"
        onTouchStart={handleJoyStart}
        onTouchMove={handleJoyMove}
        onTouchEnd={handleJoyEnd}
        onTouchCancel={handleJoyEnd}
        aria-label="Virtual movement joystick"
      >
        <div
          className="w-12 h-12 rounded-full bg-[#2563eb] border-2 border-blue-300"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Bottom-right Dedicated PARRY, ABILITY, and JUMP buttons */}
      <div className="absolute bottom-6 right-5 flex flex-col items-end gap-2.5 pointer-events-auto">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              onAbility();
            }}
            onClick={onAbility}
            className="tactical-btn w-16 h-16 bg-[#7c3aed] active:bg-[#6d28d9] border-violet-300 text-white font-extrabold text-[11px] flex flex-col items-center justify-center touch-none"
          >
            <span>ABILITY</span>
            {abilityCooldown > 0 && (
              <span className="font-mono-tabular text-[10px] text-violet-200">{abilityCooldown.toFixed(1)}s</span>
            )}
          </button>

          <button
            type="button"
            onTouchStart={(e) => {
              e.preventDefault();
              onJump();
            }}
            onClick={onJump}
            className="tactical-btn w-14 h-14 bg-[#1e293b] active:bg-[#334155] border-slate-400 text-white font-extrabold text-[11px] flex items-center justify-center touch-none"
          >
            JUMP
          </button>
        </div>

        <button
          type="button"
          onTouchStart={(e) => {
            e.preventDefault();
            onParry();
          }}
          onClick={onParry}
          className="tactical-btn w-24 h-16 bg-[#dc2626] active:bg-[#b91c1c] border-red-300 text-white font-black text-sm flex flex-col items-center justify-center touch-none"
        >
          <span>{isMatch ? 'PARRY' : 'OPEN'}</span>
          {isMatch && parryCooldown > 0 && (
            <span className="font-mono-tabular text-[11px] text-red-200">{parryCooldown.toFixed(1)}s</span>
          )}
        </button>
      </div>
    </div>
  );
};
