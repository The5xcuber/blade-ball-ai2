import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArenaId,
  GameModeId,
  GfxQuality,
  HudSnapshot,
  ModalId,
  SaveProgress,
  TouchMode,
} from './game/types';
import { BladeBallEngine } from './game/engine';
import { RoomStateSnapshot } from './game/network';
import { loadSavedProgress, resetSavedProgress, saveProgressToCookie } from './game/storage';
import { clampUsername, purchaseAbility, purchaseSword } from './game/rules';
import { TitleOverlay } from './components/TitleOverlay';
import { GameHud } from './components/GameHud';
import { Modals } from './components/Modals';
import { TouchControls } from './components/TouchControls';

const INITIAL_HUD: HudSnapshot = {
  screenState: 'title',
  worldMode: 'lobby',
  activeArena: 'colosseum',
  gameMode: 'classic',
  intermissionSec: 30,
  intermissionPaused: false,
  votes: { colosseum: 1, citadel: 0, sakura: 0 },
  localVote: 'colosseum',
  fps: 60,
  nearPortal: null,
  ballSpeedKmh: 0,
  ballCharging: false,
  ballTargetId: null,
  isLocalTargeted: false,
  standoffActive: false,
  parryCooldown: 0,
  parryMaxCooldown: 0.9,
  parryActive: false,
  abilityCooldown: 0,
  abilityMaxCooldown: 4.0,
  abilityActiveLabel: null,
  fighters: [],
  aliveCount: 0,
  botsPresent: false,
  localAlive: true,
  spectatingName: null,
  killFeedText: null,
  offscreenBall: { visible: false, x: 50, y: 50, angleDeg: 0 },
  results: null,
  statusBanner: null,
};

function isAutoTouchEnvironment(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.innerWidth <= 820
  );
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<BladeBallEngine | null>(null);
  const saveTimerRef = useRef<number | null>(null);

  const [progress, setProgress] = useState<SaveProgress>(() => loadSavedProgress());
  const progressRef = useRef<SaveProgress>(progress);
  progressRef.current = progress;

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [room, setRoom] = useState<RoomStateSnapshot>({
    status: 'idle',
    roomCode: null,
    isHost: true,
    localId: 'local',
    members: [],
    fillWithBots: false,
    botCount: 0,
    gameMode: 'classic',
    selectedArena: 'colosseum',
    transportLabel: 'Offline Lobby',
    errorMessage: null,
  });
  const [activeModal, setActiveModal] = useState<ModalId>(null);
  const [cookieSavedVisible, setCookieSavedVisible] = useState(true);
  const [autoTouch, setAutoTouch] = useState<boolean>(() => isAutoTouchEnvironment());

  const flashCookieBadge = useCallback(() => {
    setCookieSavedVisible(true);
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      setCookieSavedVisible(true);
    }, 2400);
  }, []);

  const commitProgress = useCallback(
    (next: SaveProgress) => {
      const saved = saveProgressToCookie(next);
      setProgress(saved);
      progressRef.current = saved;
      engineRef.current?.applyProgress(saved);
      flashCookieBadge();
    },
    [flashCookieBadge]
  );

  // Listen to viewport width changes for automatic mobile detection
  useEffect(() => {
    const onResize = () => setAutoTouch(isAutoTouchEnvironment());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Mount Three.js WebGL Engine once in isolated ref container
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    document.body.dataset.state = 'title';
    const initial = progressRef.current;
    saveProgressToCookie(initial);

    const engine = new BladeBallEngine(mount, initial, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPortalOpen: (portalId) => {
        setActiveModal(portalId);
      },
      onRoomChange: (snap) => setRoom(snap),
      onProgressReward: (delta) => {
        const cur = progressRef.current;
        const updated: SaveProgress = {
          ...cur,
          coins: cur.coins + delta.coins,
          wins: cur.wins + (delta.won ? 1 : 0),
          eliminations: cur.eliminations + delta.eliminations,
          peakSpeedKmh: Math.max(cur.peakSpeedKmh, delta.peakSpeedKmh),
        };
        const saved = saveProgressToCookie(updated);
        setProgress(saved);
        progressRef.current = saved;
        engine.applyProgress(saved);
        flashCookieBadge();
      },
    });

    engineRef.current = engine;
    setRoom(engine.network.getSnapshot());

    // Support ?autostart=1 for immediate entry into Sky-Island Sanctuary
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startFromTitle();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    };
  }, [flashCookieBadge]);

  // Inform engine whenever modal open/close changes so 30s intermission pauses automatically
  useEffect(() => {
    engineRef.current?.setModalOpen(activeModal !== null);
  }, [activeModal]);

  // Keyboard M shortcut for Mute
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'KeyM') {
        const cur = progressRef.current;
        commitProgress({
          ...cur,
          settings: { ...cur.settings, muted: !cur.settings.muted },
        });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [commitProgress]);

  const handleOpenModal = useCallback((modal: ModalId) => {
    setActiveModal(modal);
  }, []);

  const handleBuyOrEquipSword = useCallback(
    (swordId: string) => {
      const res = purchaseSword(progressRef.current, swordId);
      if (res.ok) commitProgress(res.progress);
    },
    [commitProgress]
  );

  const handleBuyOrEquipAbility = useCallback(
    (abilityId: string) => {
      const res = purchaseAbility(progressRef.current, abilityId);
      if (res.ok) commitProgress(res.progress);
    },
    [commitProgress]
  );

  const handleUpdateProgress = useCallback(
    (next: SaveProgress) => {
      const cleanName = next.username.length > 0 ? next.username : progressRef.current.username;
      commitProgress({ ...next, username: clampUsername(cleanName) });
    },
    [commitProgress]
  );

  const handleCycleGfx = useCallback(() => {
    const order: GfxQuality[] = ['HIGH', 'MED', 'FAST'];
    const cur = progressRef.current.settings.gfxQuality;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    commitProgress({
      ...progressRef.current,
      settings: { ...progressRef.current.settings, gfxQuality: next },
    });
  }, [commitProgress]);

  const handleCycleTouch = useCallback(() => {
    const order: TouchMode[] = ['AUTO', 'ON', 'OFF'];
    const cur = progressRef.current.settings.touchMode;
    const next = order[(order.indexOf(cur) + 1) % order.length];
    commitProgress({
      ...progressRef.current,
      settings: { ...progressRef.current.settings, touchMode: next },
    });
  }, [commitProgress]);

  const handleToggleMute = useCallback(() => {
    commitProgress({
      ...progressRef.current,
      settings: { ...progressRef.current.settings, muted: !progressRef.current.settings.muted },
    });
  }, [commitProgress]);

  const handleResetCookie = useCallback(() => {
    const fresh = resetSavedProgress();
    setProgress(fresh);
    progressRef.current = fresh;
    engineRef.current?.applyProgress(fresh);
    flashCookieBadge();
  }, [flashCookieBadge]);

  const touchActive =
    progress.settings.touchMode === 'ON' ||
    (progress.settings.touchMode === 'AUTO' && autoTouch);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#0f172a]">
      {/* Isolated WebGL Three.js Canvas Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full"
        data-testid="webgl-canvas-mount"
      />

      {/* Title Screen */}
      {hud.screenState === 'title' && (
        <TitleOverlay
          progress={progress}
          onStart={() => {
            setActiveModal(null);
            engineRef.current?.startFromTitle();
          }}
          onOpenSettings={() => setActiveModal('settings')}
        />
      )}

      {/* Active HUD */}
      {hud.screenState !== 'title' && (
        <GameHud
          hud={hud}
          room={room}
          progress={progress}
          cookieSavedVisible={cookieSavedVisible}
          activeModal={activeModal}
          touchActive={touchActive && !activeModal && hud.screenState === 'playing'}
          onOpenModal={handleOpenModal}
          onVoteMap={(arena: ArenaId) => engineRef.current?.setMapVote(arena)}
          onCycleGfx={handleCycleGfx}
          onCycleTouch={handleCycleTouch}
          onToggleMute={handleToggleMute}
          onTogglePause={() => engineRef.current?.setPaused(hud.screenState !== 'paused')}
          onExitToLobbyNow={() => {
            setActiveModal(null);
            engineRef.current?.exitToSkyLobby(true);
          }}
          onTriggerParry={() => engineRef.current?.triggerParryInput()}
          onTriggerAbility={() => engineRef.current?.triggerAbilityInput()}
        />
      )}

      {/* Dual-Thumb Mobile Touch Controls */}
      <TouchControls
        visible={
          touchActive &&
          hud.screenState === 'playing' &&
          activeModal === null &&
          hud.results === null
        }
        isMatch={hud.worldMode === 'match'}
        parryCooldown={hud.parryCooldown}
        abilityCooldown={hud.abilityCooldown}
        onJoystick={(x, y) => engineRef.current?.setVirtualJoystick(x, y)}
        onCameraDelta={(dx, dy) => engineRef.current?.rotateCameraBy(dx, dy)}
        onParry={() => engineRef.current?.triggerParryInput()}
        onAbility={() => engineRef.current?.triggerAbilityInput()}
        onJump={() => engineRef.current?.triggerJump()}
      />

      {/* Modals, Pause, and Victory Standings */}
      <Modals
        activeModal={activeModal}
        paused={hud.screenState === 'paused'}
        results={hud.results}
        progress={progress}
        room={room}
        worldMode={hud.worldMode}
        onCloseModal={() => setActiveModal(null)}
        onCreateRoom={() => engineRef.current?.network.createRoom()}
        onJoinRoom={(code) => engineRef.current?.network.joinRoom(code)}
        onLeaveRoom={() => engineRef.current?.network.leaveRoom(true)}
        onUpdateHostConfig={(patch: {
          fillWithBots?: boolean;
          botCount?: number;
          gameMode?: GameModeId;
          selectedArena?: ArenaId;
        }) => engineRef.current?.network.setHostConfig(patch)}
        onLaunchMatch={(opts) => engineRef.current?.launchMatch(opts)}
        onBuyOrEquipSword={handleBuyOrEquipSword}
        onBuyOrEquipAbility={handleBuyOrEquipAbility}
        onUpdateProgress={handleUpdateProgress}
        onResetCookie={handleResetCookie}
        onResumePause={() => engineRef.current?.setPaused(false)}
        onReturnLobby={() => {
          setActiveModal(null);
          engineRef.current?.exitToSkyLobby(true);
        }}
        onReturnTitle={() => {
          setActiveModal(null);
          engineRef.current?.returnToTitle();
        }}
      />
    </div>
  );
}
