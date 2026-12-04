import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ABILITIES,
  ARMOR_THEMES,
  ArenaFighterInfo,
  ArenaId,
  GameModeId,
  GameScreenState,
  GfxQuality,
  HudSnapshot,
  LOBBY_PORTALS,
  MatchResultsSnapshot,
  MatchStanding,
  PortalDef,
  SaveProgress,
  SWORDS,
  WorldMode,
} from './types';
import {
  calculateMatchReward,
  canParryBall,
  computeDeflectedSpeed,
  getInitialBallSpeed,
  isStandoffActive,
  speedToKmh,
  tallyMapVotes,
} from './rules';
import { createProceduralTexturePack, ProceduralTexturePack } from './textures';
import { buildFighterRig, FighterRig } from './models';
import { buildArenaWorld, buildSkyLobbyWorld, WorldHandle } from './arenas';
import { VfxPools } from './pools';
import { soundEngine } from './audio';
import { NetPacket, PartyNetwork, RoomStateSnapshot } from './network';

interface FighterActor {
  id: string;
  username: string;
  armorId: string;
  swordId: string;
  abilityId: string;
  isBot: boolean;
  isLocal: boolean;
  rig: FighterRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  alive: boolean;
  eliminations: number;
  eliminatedAt: number;
  koDissolve: number;
  gaitPhase: number;
  squashY: number;
  coyoteTimer: number;
  jumpBuffer: number;
  parryWindow: number;
  parryCooldown: number;
  parryMaxCooldown: number;
  swingAnim: number;
  abilityCooldown: number;
  abilityMaxCooldown: number;
  shieldTimer: number;
  ragingTimer: number;
  cloakTimer: number;
  skyLeapTimer: number;
  hitFlashTimer: number;
  // Bot AI state
  botPolicy: 'strafe' | 'rusher' | 'counter';
  botSkill: number;
  botStrafeDir: number;
  botDecisionTimer: number;
  // Remote interpolation targets
  netX: number;
  netY: number;
  netZ: number;
  netYaw: number;
}

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onPortalOpen: (portalId: PortalDef['id']) => void;
  onRoomChange: (room: RoomStateSnapshot) => void;
  onProgressReward: (delta: {
    coins: number;
    won: boolean;
    eliminations: number;
    peakSpeedKmh: number;
  }) => void;
}

const BOT_NAMES = [
  'IronBot',
  'GaleBot',
  'ValkyrieAI',
  'RoninBot',
  'AegisAI',
  'SovereignAI',
  'CobaltBot',
];

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class BladeBallEngine {
  private readonly container: HTMLElement;
  private readonly callbacks: EngineCallbacks;
  private readonly isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private rimLight: THREE.DirectionalLight;
  private textures: ProceduralTexturePack;
  private pools: VfxPools;
  private world: WorldHandle | null = null;

  // Ball 3D mesh + charge ring
  private ballGroup: THREE.Group;
  private ballCore: THREE.Mesh;
  private ballCoreMat: THREE.MeshStandardMaterial;
  private ballShell: THREE.Mesh;
  private ballChargeRing: THREE.Mesh;

  // Ball state
  private ballActive = false;
  private ballX = 0;
  private ballY = 4.5;
  private ballZ = 0;
  private ballVx = 0;
  private ballVy = 0;
  private ballVz = 0;
  private ballSpeed = 19;
  private ballTargetId: string | null = null;
  private ballLastHitterId: string | null = null;
  private ballChargeTimer = 0;
  private ballFreezeTimer = 0;
  private ballTrailTimer = 0;
  private peakSpeedThisMatch = 0;

  // Game & Lobby State
  private screenState: GameScreenState = 'title';
  private worldMode: WorldMode = 'lobby';
  private activeArena: ArenaId = 'colosseum';
  private gameMode: GameModeId = 'classic';
  private intermissionSec = 30;
  private modalOpen = false;
  private localVote: ArenaId = 'colosseum';
  private fighters = new Map<string, FighterActor>();
  private initialMatchFighterCount = 0;
  private matchElapsed = 0;
  private standoffActive = false;
  private botsPresent = false;
  private resultsSnapshot: MatchResultsSnapshot | null = null;
  private returnTimer = 0;
  private killFeedText: string | null = null;
  private killFeedTimer = 0;
  private statusBanner: string | null = null;
  private statusBannerTimer = 0;
  private portalReenterCooldown = 0;
  private nearPortal: PortalDef | null = null;

  // Simulation timing & juice
  private disposed = false;
  private frameHandle = 0;
  private lastTimeMs = 0;
  private elapsed = 0;
  private hitstopTimer = 0;
  private shakeTrauma = 0;
  private hudEmitAccum = 0;
  private netSyncAccum = 0;
  private fpsFrames = 0;
  private fpsAccum = 0;
  private fpsValue = 60;

  // Camera controls
  private camYaw = 0;
  private camPitch = 0.28;
  private camDist = 11.5;
  private camCurrentPos = new THREE.Vector3(0, 12, 26);
  private camCurrentLook = new THREE.Vector3(0, 2, 0);
  private rmbDown = false;
  private lastPointerX = 0;
  private lastPointerY = 0;

  // Input state
  private keys = new Set<string>();
  private joyX = 0;
  private joyY = 0;

  // Scratch vectors (zero allocation in loop)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _proj = new THREE.Vector3();

  // Progress & Network
  private progress: SaveProgress;
  public readonly network: PartyNetwork;
  private resizeObserver: ResizeObserver | null = null;

  constructor(container: HTMLElement, initialProgress: SaveProgress, callbacks: EngineCallbacks) {
    this.container = container;
    this.progress = initialProgress;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    soundEngine.configure(initialProgress.settings.sfxVolume, initialProgress.settings.muted);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      initialProgress.settings.fov,
      Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
      0.2,
      360
    );

    // Studio RoomEnvironment PMREM so metallic swords & armor gleam properly
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Sunlit Daylight Lighting Rig
    this.hemiLight = new THREE.HemisphereLight('#bfe4ff', '#bfa278', 0.78);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff2d1', 1.65);
    this.sunLight.position.set(36, 56, 28);
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.left = -42;
    this.sunLight.shadow.camera.right = 42;
    this.sunLight.shadow.camera.top = 42;
    this.sunLight.shadow.camera.bottom = -42;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 150;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight('#93c5fd', 0.65);
    this.rimLight.position.set(-34, 24, -36);
    this.scene.add(this.rimLight);

    // Procedural PBR Textures + Zero-Allocation Pools
    this.textures = createProceduralTexturePack(this.renderer);
    this.pools = new VfxPools();
    this.scene.add(this.pools.group);

    // Blade Ball 3D Mesh (composite core + metallic equatorial bands + charge ring)
    this.ballGroup = new THREE.Group();
    this.ballCoreMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      emissive: '#dc2626',
      emissiveIntensity: 0.55,
      metalness: 0.35,
      roughness: 0.2,
    });
    this.ballCore = new THREE.Mesh(new THREE.SphereGeometry(0.95, 22, 22), this.ballCoreMat);
    this.ballCore.castShadow = true;
    this.ballGroup.add(this.ballCore);

    const bandMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      metalness: 0.85,
      roughness: 0.22,
    });
    this.ballShell = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.09, 8, 24), bandMat);
    const band2 = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.09, 8, 24), bandMat);
    band2.rotation.x = Math.PI / 2;
    this.ballShell.add(band2);
    this.ballGroup.add(this.ballShell);

    this.ballChargeRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.1, 0.12, 8, 32),
      new THREE.MeshBasicMaterial({ color: '#f59e0b', transparent: true, opacity: 0.8 })
    );
    this.ballChargeRing.visible = false;
    this.ballGroup.add(this.ballChargeRing);

    this.ballGroup.visible = false;
    this.scene.add(this.ballGroup);

    // Real P2P Network
    this.network = new PartyNetwork(
      {
        username: initialProgress.username,
        armorId: initialProgress.armorId,
        swordId: initialProgress.equippedSword,
        abilityId: initialProgress.equippedAbility,
        voteArena: 'colosseum',
      },
      {
        onRoomChange: (snap) => {
          this.gameMode = snap.gameMode;
          this.botsPresent = snap.fillWithBots && snap.botCount > 0;
          this.syncLobbyPeers(snap);
          this.callbacks.onRoomChange(snap);
          this.emitHudSnapshot();
        },
        onPacket: (pkt, fromId) => this.handleNetPacket(pkt, fromId),
      }
    );

    // Apply GFX quality & resize
    this.applyGfxQuality(initialProgress.settings.gfxQuality);
    this.handleResize();

    // Load initial Sky-Island Sanctuary Lobby
    this.loadSkyLobby();

    // Pre-warm shaders on GPU
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // Bind events
    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
    this.emitHudSnapshot();
  }

  public applyProgress(next: SaveProgress): void {
    this.progress = next;
    soundEngine.configure(next.settings.sfxVolume, next.settings.muted);
    this.camera.fov = next.settings.fov;
    this.camera.updateProjectionMatrix();
    this.applyGfxQuality(next.settings.gfxQuality);

    const local = this.fighters.get(this.network.localId);
    if (local) {
      local.username = next.username;
      local.armorId = next.armorId;
      local.swordId = next.equippedSword;
      local.abilityId = next.equippedAbility;
      local.rig.setAppearance(next.username, next.armorId, next.equippedSword, false, true);
    }

    this.network.updateLocalProfile({
      username: next.username,
      armorId: next.armorId,
      swordId: next.equippedSword,
      abilityId: next.equippedAbility,
    });
    this.emitHudSnapshot();
  }

  public applyGfxQuality(quality: GfxQuality): void {
    const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
      return;
    }
    if (quality === 'HIGH') {
      this.renderer.setPixelRatio(Math.min(dpr, 2));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(1024, 1024);
    } else if (quality === 'MED') {
      this.renderer.setPixelRatio(Math.min(dpr, 1.25));
      this.renderer.shadowMap.enabled = true;
      this.sunLight.castShadow = true;
      this.sunLight.shadow.mapSize.set(512, 512);
    } else {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      this.sunLight.castShadow = false;
    }
  }

  public setModalOpen(open: boolean): void {
    this.modalOpen = open;
    if (open) {
      this.keys.clear();
      this.rmbDown = false;
      this.joyX = 0;
      this.joyY = 0;
    }
    this.emitHudSnapshot();
  }

  public startFromTitle(): void {
    soundEngine.unlock();
    soundEngine.playClick();
    this.screenState = 'playing';
    document.body.dataset.state = 'playing';
    this.keys.clear();
    this.rmbDown = false;
    // Place camera behind player smoothly facing North portal vista
    this.camYaw = 0;
    this.camPitch = 0.28;
    const local = this.fighters.get(this.network.localId);
    if (local) {
      this.camCurrentPos.set(local.x, local.y + 6, local.z + 11);
      this.camCurrentLook.set(local.x, local.y + 2, local.z - 4);
    }
    this.emitHudSnapshot();
  }

  public setPaused(paused: boolean): void {
    if (this.screenState === 'title' || this.screenState === 'gameover') return;
    this.screenState = paused ? 'paused' : 'playing';
    document.body.dataset.state = this.screenState;
    if (paused) {
      this.keys.clear();
      this.rmbDown = false;
    }
    this.emitHudSnapshot();
  }

  public returnToTitle(): void {
    this.loadSkyLobby();
    this.screenState = 'title';
    document.body.dataset.state = 'title';
    this.keys.clear();
    this.emitHudSnapshot();
  }

  public setMapVote(arena: ArenaId): void {
    this.localVote = arena;
    this.network.setLocalVote(arena);
    soundEngine.playClick();
    this.emitHudSnapshot();
  }

  public setVirtualJoystick(x: number, y: number): void {
    this.joyX = Math.max(-1, Math.min(1, x));
    this.joyY = Math.max(-1, Math.min(1, y));
  }

  public rotateCameraBy(dx: number, dy: number): void {
    const sens = this.progress.settings.sensitivity * 0.0055;
    this.camYaw -= dx * sens;
    this.camPitch = Math.max(-0.18, Math.min(1.15, this.camPitch + dy * sens));
  }

  public triggerJump(): void {
    const local = this.fighters.get(this.network.localId);
    if (local && local.alive && this.screenState === 'playing' && !this.modalOpen) {
      local.jumpBuffer = 0.14;
    }
  }

  public triggerParryInput(): void {
    if (this.screenState !== 'playing' || this.modalOpen) return;
    if (this.worldMode === 'lobby') {
      if (this.nearPortal) {
        soundEngine.playClick();
        this.callbacks.onPortalOpen(this.nearPortal.id);
      }
      return;
    }
    const local = this.fighters.get(this.network.localId);
    if (!local || !local.alive) return;
    this.executeParry(local, this.getCameraAimDirection());
  }

  public triggerAbilityInput(): void {
    if (this.screenState !== 'playing' || this.modalOpen) return;
    const local = this.fighters.get(this.network.localId);
    if (!local || !local.alive) return;
    const dir = this.getCameraAimDirection();
    this.executeAbility(local, dir.x, dir.z);
  }

  public launchMatch(opts: {
    arena?: ArenaId;
    mode?: GameModeId;
    botCountOverride?: number;
  } = {}): void {
    const snap = this.network.getSnapshot();
    if (!snap.isHost && snap.roomCode) {
      this.showBanner('Only the party host can launch the match.');
      return;
    }

    const mode = opts.mode ?? snap.gameMode;
    this.gameMode = mode;

    // Pick arena via vote tally unless explicitly overridden
    const memberVotes = snap.members.map((m) => m.voteArena);
    const tally = tallyMapVotes(memberVotes, snap.selectedArena);
    const chosenArena = opts.arena ?? tally.winner;

    const botCount =
      typeof opts.botCountOverride === 'number'
        ? Math.max(0, Math.min(7, opts.botCountOverride))
        : snap.botCount;

    const humans = snap.members.filter((m) => !m.isBot);
    const totalCount = humans.length + botCount;

    if (totalCount < 2) {
      this.showBanner('Invite a friend via Room Code or enable AI Bots to launch.');
      return;
    }

    // Build authoritative roster positions on circle facing center
    const roster: Array<{
      id: string;
      username: string;
      armorId: string;
      swordId: string;
      abilityId: string;
      isBot: boolean;
      x: number;
      z: number;
    }> = [];

    const spawnRadius = 21;
    for (let i = 0; i < humans.length; i++) {
      const m = humans[i];
      const a = (i / totalCount) * Math.PI * 2;
      roster.push({
        id: m.id,
        username: m.username,
        armorId: m.armorId,
        swordId: m.swordId,
        abilityId: m.abilityId,
        isBot: false,
        x: Math.cos(a) * spawnRadius,
        z: Math.sin(a) * spawnRadius,
      });
    }

    for (let b = 0; b < botCount; b++) {
      const idx = humans.length + b;
      const a = (idx / totalCount) * Math.PI * 2;
      const armor = ARMOR_THEMES[(b + 1) % ARMOR_THEMES.length].id;
      const sword = SWORDS[(b + 1) % SWORDS.length].id;
      const ability = ABILITIES[b % ABILITIES.length].id;
      roster.push({
        id: `bot_${b + 1}`,
        username: BOT_NAMES[b % BOT_NAMES.length],
        armorId: armor,
        swordId: sword,
        abilityId: ability,
        isBot: true,
        x: Math.cos(a) * spawnRadius,
        z: Math.sin(a) * spawnRadius,
      });
    }

    const botsActive = botCount > 0;
    if (snap.roomCode) {
      this.network.broadcast({
        type: 'match_start',
        arena: chosenArena,
        mode,
        roster,
        botsPresent: botsActive,
      });
    }

    this.enterArenaMatch(chosenArena, mode, roster, botsActive);
  }

  public exitToSkyLobby(broadcastIfHost = true): void {
    const snap = this.network.getSnapshot();
    if (broadcastIfHost && snap.isHost && snap.roomCode) {
      this.network.broadcast({ type: 'return_lobby' });
    }
    this.loadSkyLobby();
    if (this.screenState !== 'title') {
      this.screenState = 'playing';
      document.body.dataset.state = 'playing';
    }
    this.emitHudSnapshot();
  }

  private clearFighters(): void {
    this.fighters.forEach((f) => {
      this.scene.remove(f.rig.root);
      f.rig.dispose();
    });
    this.fighters.clear();
  }

  private swapWorld(nextWorld: WorldHandle): void {
    if (this.world) {
      this.scene.remove(this.world.group);
      this.world.dispose();
    }
    this.world = nextWorld;
    this.scene.add(nextWorld.group);
    this.scene.background = nextWorld.skyColor;
    this.scene.fog = new THREE.FogExp2(nextWorld.fogColor.getHex(), 0.0046);
  }

  private createActor(opts: {
    id: string;
    username: string;
    armorId: string;
    swordId: string;
    abilityId: string;
    isBot: boolean;
    isLocal: boolean;
    x: number;
    z: number;
    yaw?: number;
    botIndex?: number;
  }): FighterActor {
    const rig = buildFighterRig(
      opts.username,
      opts.armorId,
      opts.swordId,
      opts.isBot,
      opts.isLocal,
      this.textures.contactShadowMap
    );
    rig.root.position.set(opts.x, 0, opts.z);
    const yaw = opts.yaw ?? Math.atan2(-opts.x, -opts.z);
    rig.root.rotation.y = yaw;
    this.scene.add(rig.root);

    const policies: Array<'strafe' | 'rusher' | 'counter'> = ['strafe', 'rusher', 'counter'];
    const policy = policies[(opts.botIndex ?? 0) % policies.length];
    const abDef = ABILITIES.find((a) => a.id === opts.abilityId) ?? ABILITIES[0];

    return {
      id: opts.id,
      username: opts.username,
      armorId: opts.armorId,
      swordId: opts.swordId,
      abilityId: opts.abilityId,
      isBot: opts.isBot,
      isLocal: opts.isLocal,
      rig,
      x: opts.x,
      y: 0,
      z: opts.z,
      vx: 0,
      vy: 0,
      vz: 0,
      yaw,
      alive: true,
      eliminations: 0,
      eliminatedAt: 0,
      koDissolve: 0,
      gaitPhase: 0,
      squashY: 1,
      coyoteTimer: 0,
      jumpBuffer: 0,
      parryWindow: 0,
      parryCooldown: 0,
      parryMaxCooldown: 0.9,
      swingAnim: 0,
      abilityCooldown: 0,
      abilityMaxCooldown: abDef.cooldown,
      shieldTimer: 0,
      ragingTimer: 0,
      cloakTimer: 0,
      skyLeapTimer: 0,
      hitFlashTimer: 0,
      botPolicy: policy,
      botSkill: 0.72 + ((opts.botIndex ?? 0) % 3) * 0.08,
      botStrafeDir: (opts.botIndex ?? 0) % 2 === 0 ? 1 : -1,
      botDecisionTimer: 0.6,
      netX: opts.x,
      netY: 0,
      netZ: opts.z,
      netYaw: yaw,
    };
  }

  private loadSkyLobby(): void {
    this.worldMode = 'lobby';
    this.ballActive = false;
    this.ballGroup.visible = false;
    this.ballTargetId = null;
    this.standoffActive = false;
    this.resultsSnapshot = null;
    this.returnTimer = 0;
    this.intermissionSec = 30;
    this.nearPortal = null;
    this.portalReenterCooldown = 1.0;
    this.pools.clearAll();
    this.clearFighters();

    this.swapWorld(buildSkyLobbyWorld(this.textures));

    const snap = this.network.getSnapshot();
    this.botsPresent = snap.fillWithBots && snap.botCount > 0;
    this.syncLobbyPeers(snap);

    // Spawn local player on the southern edge of the central royal dais facing North toward Online Party portal
    const local = this.fighters.get(this.network.localId);
    if (local) {
      local.x = 0;
      local.y = 0.72;
      local.z = 5.2;
      local.yaw = Math.PI;
      local.rig.root.position.set(local.x, local.y, local.z);
      local.rig.root.rotation.y = local.yaw;
    }
    this.camYaw = 0;
    this.camPitch = 0.27;
  }

  private syncLobbyPeers(snap: RoomStateSnapshot): void {
    if (this.worldMode !== 'lobby') return;
    const validIds = new Set(snap.members.map((m) => m.id));
    this.fighters.forEach((f, id) => {
      if (!validIds.has(id)) {
        this.scene.remove(f.rig.root);
        f.rig.dispose();
        this.fighters.delete(id);
      }
    });

    snap.members.forEach((m, idx) => {
      const existing = this.fighters.get(m.id);
      const isLocal = m.id === this.network.localId;
      if (existing) {
        existing.username = m.username;
        existing.armorId = m.armorId;
        existing.swordId = m.swordId;
        existing.abilityId = m.abilityId;
        existing.rig.setAppearance(m.username, m.armorId, m.swordId, false, isLocal);
      } else {
        const angle = idx * 1.1;
        const actor = this.createActor({
          id: m.id,
          username: m.username,
          armorId: m.armorId,
          swordId: m.swordId,
          abilityId: m.abilityId,
          isBot: false,
          isLocal,
          x: isLocal ? 0 : Math.cos(angle) * 4.5,
          z: isLocal ? 5.2 : 5.2 + Math.sin(angle) * 3.0,
          yaw: Math.PI,
        });
        this.fighters.set(m.id, actor);
      }
    });
  }

  private enterArenaMatch(
    arenaId: ArenaId,
    mode: GameModeId,
    roster: Array<{
      id: string;
      username: string;
      armorId: string;
      swordId: string;
      abilityId: string;
      isBot: boolean;
      x: number;
      z: number;
    }>,
    botsPresent: boolean
  ): void {
    this.worldMode = 'match';
    this.activeArena = arenaId;
    this.gameMode = mode;
    this.botsPresent = botsPresent;
    this.standoffActive = false;
    this.resultsSnapshot = null;
    this.returnTimer = 0;
    this.matchElapsed = 0;
    this.peakSpeedThisMatch = 0;
    this.initialMatchFighterCount = roster.length;
    this.nearPortal = null;
    this.pools.clearAll();
    this.clearFighters();

    this.swapWorld(buildArenaWorld(arenaId, this.textures));

    let botIdx = 0;
    roster.forEach((entry) => {
      const isLocal = entry.id === this.network.localId;
      const actor = this.createActor({
        id: entry.id,
        username: entry.username,
        armorId: entry.armorId,
        swordId: entry.swordId,
        abilityId: entry.abilityId,
        isBot: entry.isBot,
        isLocal,
        x: entry.x,
        z: entry.z,
        botIndex: entry.isBot ? botIdx++ : 0,
      });
      this.fighters.set(entry.id, actor);
    });

    const local = this.fighters.get(this.network.localId);
    if (local) {
      // Face inward toward arena center (0, 4.5, 0)
      this.camYaw = Math.atan2(local.x, local.z);
      this.camPitch = 0.28;
      this.camCurrentPos.set(local.x * 1.35, 8.5, local.z * 1.35);
      this.camCurrentLook.set(0, 3.2, 0);
    }

    this.screenState = 'playing';
    document.body.dataset.state = 'playing';

    if (this.isAuthority()) {
      this.spawnCenterBall();
    } else {
      this.ballActive = true;
      this.ballGroup.visible = true;
      this.ballX = 0;
      this.ballY = 4.5;
      this.ballZ = 0;
    }

    this.emitHudSnapshot();
  }

  private isAuthority(): boolean {
    const snap = this.network.getSnapshot();
    return !snap.roomCode || snap.isHost;
  }

  /**
   * Authentic Blade Ball rule: Every round & post-elimination spawn places the ball
   * in the dead center of the arena (0, 4.5, 0) with a brief charge shockwave
   * before launching toward a random alive player.
   */
  private spawnCenterBall(): void {
    const alive = this.getAliveFighters();
    if (alive.length <= 1) {
      this.finishMatch();
      return;
    }

    this.ballActive = true;
    this.ballGroup.visible = true;
    this.ballX = 0;
    this.ballY = 4.5;
    this.ballZ = 0;
    this.ballVx = 0;
    this.ballVy = 0;
    this.ballVz = 0;
    this.ballSpeed = getInitialBallSpeed(this.gameMode);
    this.ballChargeTimer = 1.15;
    this.ballFreezeTimer = 0;
    this.ballLastHitterId = null;

    const target = alive[Math.floor(Math.random() * alive.length)];
    this.ballTargetId = target.id;

    this.pools.spawnShockwave(0, 4.5, 0, '#f59e0b', 6.5, 0.75, true);
    this.pools.spawnSparks(0, 4.5, 0, '#fbbf24', 18, 8);
    soundEngine.playBallSpawn();

    if (this.network.getSnapshot().roomCode && this.isAuthority()) {
      this.network.broadcast({
        type: 'vfx',
        kind: 'spawn',
        x: 0,
        y: 4.5,
        z: 0,
        color: '#f59e0b',
      });
    }
  }

  private getAliveFighters(): FighterActor[] {
    const list: FighterActor[] = [];
    this.fighters.forEach((f) => {
      if (f.alive) list.push(f);
    });
    return list;
  }

  private pickNextTarget(excludeId: string, aimDir?: THREE.Vector3): FighterActor | null {
    const candidates = this.getAliveFighters().filter((f) => f.id !== excludeId && f.cloakTimer <= 0);
    const pool = candidates.length > 0 ? candidates : this.getAliveFighters().filter((f) => f.id !== excludeId);
    if (pool.length === 0) return null;

    if (aimDir) {
      const origin = this.fighters.get(excludeId);
      if (origin) {
        let best: FighterActor = pool[0];
        let bestDot = -2;
        for (let i = 0; i < pool.length; i++) {
          const c = pool[i];
          this._v1.set(c.x - origin.x, 0, c.z - origin.z).normalize();
          const dot = this._v1.x * aimDir.x + this._v1.z * aimDir.z;
          if (dot > bestDot) {
            bestDot = dot;
            best = c;
          }
        }
        if (bestDot > 0.25) return best;
      }
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private getCameraAimDirection(): THREE.Vector3 {
    this._v2.set(-Math.sin(this.camYaw), 0, -Math.cos(this.camYaw)).normalize();
    return this._v2;
  }

  private executeParry(actor: FighterActor, aimDir: THREE.Vector3): void {
    if (actor.parryCooldown > 0 || actor.parryWindow > 0) return;

    actor.parryWindow = 0.32;
    actor.parryCooldown = actor.parryMaxCooldown;
    actor.swingAnim = 0.28;
    soundEngine.playSwing();

    if (!this.isAuthority() && actor.isLocal) {
      this.network.sendToHost({
        type: 'parry_req',
        id: actor.id,
        dirX: aimDir.x,
        dirY: 0.15,
        dirZ: aimDir.z,
      });
      return;
    }

    this.checkParryCollision(actor, aimDir);
  }

  private checkParryCollision(actor: FighterActor, aimDir?: THREE.Vector3): boolean {
    if (!this.ballActive || this.ballChargeTimer > 0) return false;
    const dist = Math.hypot(this.ballX - actor.x, this.ballY - (actor.y + 1.4), this.ballZ - actor.z);
    const isTarget = this.ballTargetId === actor.id;
    const raging = actor.ragingTimer > 0;
    const skyBoost = actor.skyLeapTimer > 0;

    if (canParryBall(dist, this.ballSpeed, isTarget, skyBoost, raging)) {
      this.deflectBall(actor, aimDir, raging);
      return true;
    }
    return false;
  }

  private deflectBall(actor: FighterActor, aimDir?: THREE.Vector3, raging = false): void {
    // Reset parry cooldown immediately on successful deflection!
    actor.parryCooldown = 0;
    actor.parryWindow = 0;
    actor.ragingTimer = 0;
    actor.hitFlashTimer = 0.08;

    this.ballSpeed = computeDeflectedSpeed(this.ballSpeed, this.gameMode, this.standoffActive, raging);
    const kmh = speedToKmh(this.ballSpeed);
    if (kmh > this.peakSpeedThisMatch) this.peakSpeedThisMatch = kmh;
    this.ballLastHitterId = actor.id;
    this.ballFreezeTimer = 0;

    const dir = aimDir
      ? this._v3.set(aimDir.x, 0.18, aimDir.z).normalize()
      : this._v3.set(Math.sin(actor.yaw), 0.18, Math.cos(actor.yaw)).normalize();

    const nextTarget = this.pickNextTarget(actor.id, dir);
    this.ballTargetId = nextTarget ? nextTarget.id : null;

    // Launch immediately in player's facing direction (homing curves it smoothly toward nextTarget)
    this.ballVx = dir.x * this.ballSpeed;
    this.ballVy = Math.max(2.2, dir.y * this.ballSpeed * 0.45);
    this.ballVz = dir.z * this.ballSpeed;

    // Hitstop + camera shake + pooled VFX + pitch-scaled clang
    this.hitstopTimer = raging ? 0.065 : 0.045;
    if (this.progress.settings.impactShake && (actor.isLocal || kmh > 110)) {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + (raging ? 0.65 : 0.42));
    }

    const vfxColor = raging ? '#ef4444' : '#38bdf8';
    this.pools.spawnShockwave(this.ballX, this.ballY, this.ballZ, vfxColor, raging ? 8.5 : 5.4, 0.36, false);
    this.pools.spawnSparks(this.ballX, this.ballY, this.ballZ, raging ? '#f97316' : '#fef08a', raging ? 28 : 18, 14);
    soundEngine.playParry(kmh, raging);

    if (this.network.getSnapshot().roomCode && this.isAuthority()) {
      this.network.broadcast({
        type: 'vfx',
        kind: 'parry',
        x: this.ballX,
        y: this.ballY,
        z: this.ballZ,
        color: vfxColor,
        speedKmh: kmh,
      });
    }
  }

  private executeAbility(actor: FighterActor, dirX: number, dirZ: number): void {
    if (actor.abilityCooldown > 0) return;
    const def = ABILITIES.find((a) => a.id === actor.abilityId) ?? ABILITIES[0];
    actor.abilityCooldown = def.cooldown;
    actor.abilityMaxCooldown = def.cooldown;

    if (!this.isAuthority() && actor.isLocal) {
      this.network.sendToHost({
        type: 'ability_req',
        id: actor.id,
        abilityId: def.id,
        dirX,
        dirZ,
      });
    }

    soundEngine.playAbility(def.id);
    const len = Math.hypot(dirX, dirZ) || 1;
    const nx = dirX / len;
    const nz = dirZ / len;

    if (def.id === 'surge_dash') {
      actor.vx = nx * 28;
      actor.vz = nz * 28;
      this.pools.spawnSparks(actor.x, actor.y + 1.1, actor.z, '#38bdf8', 14, 9);
      this.pools.spawnShockwave(actor.x, actor.y + 1.0, actor.z, '#2563eb', 3.4, 0.28, false);
    } else if (def.id === 'aegis_shield') {
      actor.shieldTimer = 1.6;
      this.pools.spawnShockwave(actor.x, actor.y + 1.3, actor.z, '#f59e0b', 4.0, 0.35, true);
    } else if (def.id === 'raging_deflect') {
      actor.ragingTimer = 3.0;
      this.pools.spawnSparks(actor.x, actor.y + 1.5, actor.z, '#ef4444', 18, 10);
    } else if (def.id === 'telekinesis') {
      if (this.worldMode === 'match' && this.ballActive && this.ballChargeTimer <= 0) {
        this.ballFreezeTimer = 0.85;
        this.ballLastHitterId = actor.id;
        this.ballSpeed = Math.min(82, this.ballSpeed * 1.2);
        const next = this.pickNextTarget(actor.id);
        if (next) this.ballTargetId = next.id;
        this.pools.spawnShockwave(this.ballX, this.ballY, this.ballZ, '#7c3aed', 5.2, 0.55, false);
      } else {
        this.pools.spawnShockwave(actor.x, actor.y + 1.4, actor.z, '#7c3aed', 4.0, 0.35, true);
      }
    } else if (def.id === 'shadow_cloak') {
      actor.cloakTimer = 2.2;
      actor.rig.setCloaked(true);
      this.pools.spawnSparks(actor.x, actor.y + 1.2, actor.z, '#64748b', 16, 7);
      if (this.isAuthority() && this.ballTargetId === actor.id) {
        const alt = this.pickNextTarget(actor.id);
        if (alt) this.ballTargetId = alt.id;
      }
    } else if (def.id === 'sky_leap') {
      actor.vy = 18.5;
      actor.skyLeapTimer = 1.8;
      actor.squashY = 1.25;
      this.pools.spawnShockwave(actor.x, actor.y + 0.15, actor.z, '#10b981', 4.6, 0.38, true);
      this.pools.spawnSparks(actor.x, actor.y + 0.4, actor.z, '#34d399', 14, 10);
    }
  }

  private eliminateFighter(victim: FighterActor): void {
    if (!victim.alive) return;
    victim.alive = false;
    victim.eliminatedAt = this.matchElapsed;
    victim.koDissolve = 0.5;
    victim.rig.targetRing.visible = false;
    victim.rig.shieldMesh.visible = false;

    const killer = this.ballLastHitterId ? this.fighters.get(this.ballLastHitterId) : null;
    if (killer && killer.id !== victim.id) {
      killer.eliminations += 1;
    }

    const feed = killer && killer.id !== victim.id
      ? `${killer.username} eliminated ${victim.username}`
      : `${victim.username} was struck out`;
    this.killFeedText = feed;
    this.killFeedTimer = 3.2;

    this.hitstopTimer = 0.06;
    if (this.progress.settings.impactShake) {
      this.shakeTrauma = Math.min(1, this.shakeTrauma + 0.72);
    }

    this.pools.spawnShockwave(victim.x, victim.y + 1.4, victim.z, '#ef4444', 7.5, 0.52, true);
    this.pools.spawnSparks(victim.x, victim.y + 1.4, victim.z, '#f97316', 28, 15);
    soundEngine.playElimination();

    if (this.network.getSnapshot().roomCode && this.isAuthority()) {
      this.network.broadcast({
        type: 'vfx',
        kind: 'elim',
        x: victim.x,
        y: victim.y + 1.4,
        z: victim.z,
        color: '#ef4444',
        text: feed,
      });
    }

    const remaining = this.getAliveFighters();
    if (remaining.length <= 1) {
      this.finishMatch();
      return;
    }

    // Check 1v1 Standoff sudden death trigger
    if (!this.standoffActive && isStandoffActive(remaining.length, this.initialMatchFighterCount)) {
      this.standoffActive = true;
      this.showBanner('1v1 STANDOFF • SUDDEN DEATH');
      soundEngine.playStandoff();
      if (this.network.getSnapshot().roomCode && this.isAuthority()) {
        this.network.broadcast({
          type: 'vfx',
          kind: 'standoff',
          x: 0,
          y: 4,
          z: 0,
          color: '#dc2626',
          text: '1v1 STANDOFF • SUDDEN DEATH',
        });
      }
    }

    // Respawn ball dead center (0, 4.5, 0) with charge shockwave
    this.spawnCenterBall();
  }

  private finishMatch(): void {
    this.ballActive = false;
    this.ballGroup.visible = false;
    this.ballTargetId = null;

    const all = Array.from(this.fighters.values());
    all.sort((a, b) => {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      if (b.eliminatedAt !== a.eliminatedAt) return b.eliminatedAt - a.eliminatedAt;
      return b.eliminations - a.eliminations;
    });

    const standings: MatchStanding[] = all.map((f, idx) => {
      const rank = idx + 1;
      return {
        rank,
        id: f.id,
        username: f.username,
        isBot: f.isBot,
        isLocal: f.isLocal,
        eliminations: f.eliminations,
        survivedSec: Math.round(f.alive ? this.matchElapsed : f.eliminatedAt),
        coinsEarned: calculateMatchReward(rank, f.eliminations, all.length),
      };
    });

    const champion = standings[0];
    const localStanding = standings.find((s) => s.isLocal);
    const localCoins = localStanding ? localStanding.coinsEarned : 20;

    const results: MatchResultsSnapshot = {
      arenaId: this.activeArena,
      championName: champion ? champion.username : 'Unknown',
      championIsBot: champion ? champion.isBot : false,
      peakSpeedKmh: Math.max(this.peakSpeedThisMatch, speedToKmh(this.ballSpeed)),
      standings,
      localCoinsEarned: localCoins,
      hadBots: this.botsPresent,
      returnCountdown: 10,
    };

    this.resultsSnapshot = results;
    this.returnTimer = 10;
    this.screenState = 'gameover';
    document.body.dataset.state = 'gameover';
    soundEngine.playVictory();

    // Persist rewards to cookie
    this.callbacks.onProgressReward({
      coins: localCoins,
      won: Boolean(localStanding && localStanding.rank === 1),
      eliminations: localStanding ? localStanding.eliminations : 0,
      peakSpeedKmh: results.peakSpeedKmh,
    });

    if (this.network.getSnapshot().roomCode && this.isAuthority()) {
      this.network.broadcast({ type: 'match_end', results });
    }
    this.emitHudSnapshot();
  }

  private showBanner(text: string): void {
    this.statusBanner = text;
    this.statusBannerTimer = 3.2;
    this.emitHudSnapshot();
  }

  private handleNetPacket(pkt: NetPacket, _fromId: string): void {
    if (pkt.type === 'match_start') {
      this.enterArenaMatch(pkt.arena, pkt.mode, pkt.roster, pkt.botsPresent);
      return;
    }
    if (pkt.type === 'return_lobby') {
      this.exitToSkyLobby(false);
      return;
    }
    if (pkt.type === 'match_end') {
      const localStanding = pkt.results.standings.find((s) => s.id === this.network.localId);
      const localCoins = localStanding ? localStanding.coinsEarned : 20;
      this.resultsSnapshot = {
        ...pkt.results,
        standings: pkt.results.standings.map((s) => ({ ...s, isLocal: s.id === this.network.localId })),
        localCoinsEarned: localCoins,
      };
      this.returnTimer = 10;
      this.screenState = 'gameover';
      document.body.dataset.state = 'gameover';
      this.ballActive = false;
      this.ballGroup.visible = false;
      soundEngine.playVictory();
      this.callbacks.onProgressReward({
        coins: localCoins,
        won: Boolean(localStanding && localStanding.rank === 1),
        eliminations: localStanding ? localStanding.eliminations : 0,
        peakSpeedKmh: pkt.results.peakSpeedKmh,
      });
      this.emitHudSnapshot();
      return;
    }

    if (pkt.type === 'player_pose') {
      const f = this.fighters.get(pkt.id);
      if (f && !f.isLocal) {
        f.netX = pkt.x;
        f.netY = pkt.y;
        f.netZ = pkt.z;
        f.netYaw = pkt.yaw;
        if (pkt.swinging) f.swingAnim = Math.max(f.swingAnim, 0.22);
        f.shieldTimer = pkt.shieldActive ? 0.3 : 0;
        f.cloakTimer = pkt.cloaked ? 0.3 : 0;
        f.rig.setCloaked(pkt.cloaked);
      }
      return;
    }

    if (pkt.type === 'parry_req' && this.isAuthority()) {
      const f = this.fighters.get(pkt.id);
      if (f && f.alive) {
        this._v1.set(pkt.dirX, pkt.dirY, pkt.dirZ).normalize();
        this.executeParry(f, this._v1);
      }
      return;
    }

    if (pkt.type === 'ability_req' && this.isAuthority()) {
      const f = this.fighters.get(pkt.id);
      if (f && f.alive) {
        this.executeAbility(f, pkt.dirX, pkt.dirZ);
      }
      return;
    }

    if (pkt.type === 'world_sync' && !this.isAuthority()) {
      this.ballActive = true;
      this.ballGroup.visible = true;
      this.ballX = pkt.ball.x;
      this.ballY = pkt.ball.y;
      this.ballZ = pkt.ball.z;
      this.ballVx = pkt.ball.vx;
      this.ballVy = pkt.ball.vy;
      this.ballVz = pkt.ball.vz;
      this.ballSpeed = pkt.ball.speed;
      this.ballTargetId = pkt.ball.targetId;
      this.ballChargeTimer = pkt.ball.charging ? 0.5 : 0;
      this.ballFreezeTimer = pkt.ball.frozen ? 0.3 : 0;
      this.standoffActive = pkt.standoffActive;

      pkt.fighters.forEach((pf) => {
        const f = this.fighters.get(pf.id);
        if (!f) return;
        f.alive = pf.alive;
        f.eliminations = pf.eliminations;
        if (!f.alive) {
          f.rig.root.visible = false;
        }
        if (!f.isLocal) {
          f.netX = pf.x;
          f.netY = pf.y;
          f.netZ = pf.z;
          f.netYaw = pf.yaw;
          f.shieldTimer = pf.shieldActive ? 0.3 : 0;
          f.cloakTimer = pf.cloaked ? 0.3 : 0;
          f.rig.setCloaked(pf.cloaked);
          if (pf.swinging) f.swingAnim = Math.max(f.swingAnim, 0.2);
        }
      });
      return;
    }

    if (pkt.type === 'vfx') {
      if (pkt.kind === 'parry') {
        this.pools.spawnShockwave(pkt.x, pkt.y, pkt.z, pkt.color, 5.4, 0.36, false);
        this.pools.spawnSparks(pkt.x, pkt.y, pkt.z, '#fef08a', 18, 13);
        soundEngine.playParry(pkt.speedKmh ?? 80, pkt.color === '#ef4444');
      } else if (pkt.kind === 'spawn') {
        this.pools.spawnShockwave(pkt.x, pkt.y, pkt.z, pkt.color, 6.4, 0.72, true);
        soundEngine.playBallSpawn();
      } else if (pkt.kind === 'elim') {
        this.pools.spawnShockwave(pkt.x, pkt.y, pkt.z, pkt.color, 7.5, 0.52, true);
        this.pools.spawnSparks(pkt.x, pkt.y, pkt.z, '#f97316', 24, 14);
        soundEngine.playElimination();
        if (pkt.text) {
          this.killFeedText = pkt.text;
          this.killFeedTimer = 3.2;
        }
      } else if (pkt.kind === 'standoff') {
        this.standoffActive = true;
        this.showBanner(pkt.text || '1v1 STANDOFF • SUDDEN DEATH');
        soundEngine.playStandoff();
      }
    }
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onWindowBlur);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
    canvas.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mousemove', this.onMouseMove);
    window.addEventListener('mouseup', this.onMouseUp);
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
    canvas.addEventListener('contextmenu', this.onContextMenu);
    canvas.addEventListener('webglcontextlost', this.onContextLost);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private onWindowBlur = (): void => {
    this.keys.clear();
    this.rmbDown = false;
    this.joyX = 0;
    this.joyY = 0;
  };

  private onVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.rmbDown = false;
    }
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
      return;
    }

    const code = e.code;
    if (this.screenState === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startFromTitle();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (!this.modalOpen && this.screenState !== 'gameover') {
        e.preventDefault();
        this.setPaused(this.screenState !== 'paused');
      }
      return;
    }

    if (this.screenState !== 'playing' || this.modalOpen) return;

    if (!this.keys.has(code)) {
      if (code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      } else if (code === 'KeyF' || code === 'KeyE') {
        e.preventDefault();
        this.triggerParryInput();
      } else if (code === 'KeyQ' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        this.triggerAbilityInput();
      }
    }
    this.keys.add(code);
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
    // Variable jump cut
    if (e.code === 'Space') {
      const local = this.fighters.get(this.network.localId);
      if (local && local.vy > 4) {
        local.vy *= 0.55;
      }
    }
  };

  private onMouseDown = (e: MouseEvent): void => {
    if (this.screenState !== 'playing' || this.modalOpen) return;
    soundEngine.unlock();
    if (e.button === 2) {
      this.rmbDown = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    } else if (e.button === 0) {
      if (this.progress.settings.lmbAction === 'parry') {
        this.triggerParryInput();
      } else {
        this.triggerAbilityInput();
      }
    }
  };

  private onMouseMove = (e: MouseEvent): void => {
    if (!this.rmbDown) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.rotateCameraBy(dx, dy);
  };

  private onMouseUp = (e: MouseEvent): void => {
    if (e.button === 2) this.rmbDown = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screenState !== 'playing' || this.modalOpen) return;
    this.camDist = Math.max(6.5, Math.min(20, this.camDist + e.deltaY * 0.008));
  };

  private handleResize(): void {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (state === gl.UNSIGNALED) {
            this.frameHandle = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameHandle = window.setTimeout(this.tick, 80);
          }
        };
        this.frameHandle = window.setTimeout(poll, 5);
      } else {
        this.frameHandle = window.setTimeout(this.tick, 80);
      }
    } else {
      this.frameHandle = requestAnimationFrame(this.tick);
    }
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimeMs) / 1000);
    this.lastTimeMs = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsed += dt;

    // Live FPS calculation
    this.fpsFrames += 1;
    this.fpsAccum += rawDt;
    if (this.fpsAccum >= 0.45) {
      this.fpsValue = Math.max(1, Math.round(this.fpsFrames / this.fpsAccum));
      this.fpsFrames = 0;
      this.fpsAccum = 0;
    }

    // Banner timers
    if (this.killFeedTimer > 0) {
      this.killFeedTimer -= dt;
      if (this.killFeedTimer <= 0) this.killFeedText = null;
    }
    if (this.statusBannerTimer > 0) {
      this.statusBannerTimer -= dt;
      if (this.statusBannerTimer <= 0) this.statusBanner = null;
    }

    // Decay screen shake even during hitstop
    if (this.shakeTrauma > 0) {
      this.shakeTrauma = Math.max(0, this.shakeTrauma - dt * 2.4);
    }

    // World ambience updates
    if (this.world && this.screenState !== 'paused') {
      this.world.update(dt, this.elapsed);
    }

    // Hitstop pauses gameplay simulation briefly on heavy parries/eliminations
    if (this.hitstopTimer > 0) {
      this.hitstopTimer -= dt;
    } else if (this.screenState === 'playing') {
      this.stepSimulation(dt);
    } else if (this.screenState === 'gameover') {
      this.stepVictoryCountdown(dt);
    }

    this.pools.update(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    // Throttled HUD update (~12Hz)
    this.hudEmitAccum += rawDt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHudSnapshot();
    }

    this.scheduleNextFrame();
  };

  private stepVictoryCountdown(dt: number): void {
    if (this.returnTimer > 0) {
      this.returnTimer = Math.max(0, this.returnTimer - dt);
      if (this.resultsSnapshot) {
        this.resultsSnapshot = {
          ...this.resultsSnapshot,
          returnCountdown: Math.ceil(this.returnTimer),
        };
      }
      if (this.returnTimer <= 0) {
        this.exitToSkyLobby(true);
      }
    }
  }

  private getFloorHeightAt(x: number, z: number): number {
    if (this.worldMode === 'lobby') {
      const dist = Math.hypot(x, z);
      if (dist < 6.6) return 0.72;
      if (dist < 8.4) return 0.36;
      return 0;
    }
    return 0;
  }

  private stepSimulation(dt: number): void {
    if (this.worldMode === 'lobby') {
      // 30-Second Intermission countdown (automatically pauses when any menu/room modal is open)
      if (!this.modalOpen && this.isAuthority()) {
        this.intermissionSec = Math.max(0, this.intermissionSec - dt);
        if (this.intermissionSec <= 0) {
          const snap = this.network.getSnapshot();
          const total = snap.members.length + snap.botCount;
          if (total >= 2) {
            this.launchMatch();
            return;
          } else {
            this.intermissionSec = 30;
            this.showBanner('Intermission reset — Invite friends or open Solo vs Bots to play.');
          }
        }
      }
      if (this.portalReenterCooldown > 0) {
        this.portalReenterCooldown = Math.max(0, this.portalReenterCooldown - dt);
      }
    } else {
      this.matchElapsed += dt;
    }

    const arenaLimit = this.world ? this.world.arenaRadius : 28;

    // Step all fighters
    this.fighters.forEach((f) => {
      if (!f.alive) {
        if (f.koDissolve > 0) {
          f.koDissolve = Math.max(0, f.koDissolve - dt);
          const ratio = f.koDissolve / 0.5;
          f.rig.bodyGroup.scale.set(ratio, ratio, ratio);
          f.rig.bodyGroup.rotation.z += dt * 7;
          if (f.koDissolve <= 0) f.rig.root.visible = false;
        }
        return;
      }

      // Timers
      if (f.parryWindow > 0) f.parryWindow = Math.max(0, f.parryWindow - dt);
      if (f.parryCooldown > 0) f.parryCooldown = Math.max(0, f.parryCooldown - dt);
      if (f.swingAnim > 0) f.swingAnim = Math.max(0, f.swingAnim - dt);
      if (f.abilityCooldown > 0) f.abilityCooldown = Math.max(0, f.abilityCooldown - dt);
      if (f.shieldTimer > 0) f.shieldTimer = Math.max(0, f.shieldTimer - dt);
      if (f.ragingTimer > 0) f.ragingTimer = Math.max(0, f.ragingTimer - dt);
      if (f.skyLeapTimer > 0) f.skyLeapTimer = Math.max(0, f.skyLeapTimer - dt);
      if (f.hitFlashTimer > 0) {
        f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
        f.rig.setHitFlash(f.hitFlashTimer > 0);
      }
      if (f.cloakTimer > 0) {
        f.cloakTimer = Math.max(0, f.cloakTimer - dt);
        if (f.cloakTimer <= 0) f.rig.setCloaked(false);
      }

      if (f.isLocal) {
        this.stepLocalMovement(f, dt, arenaLimit);
      } else if (f.isBot && this.isAuthority()) {
        this.stepBotAI(f, dt, arenaLimit);
      } else {
        // Smooth interpolation for remote human peers
        const alpha = 1 - Math.exp(-14 * dt);
        f.x += (f.netX - f.x) * alpha;
        f.y += (f.netY - f.y) * alpha;
        f.z += (f.netZ - f.z) * alpha;
        f.yaw += Math.atan2(Math.sin(f.netYaw - f.yaw), Math.cos(f.netYaw - f.yaw)) * alpha;
      }

      // Update fighter 3D rig animation
      const horizSpeed = Math.hypot(f.vx, f.vz);
      f.gaitPhase += horizSpeed * dt * 1.1;
      const swingLeg = Math.min(0.65, horizSpeed * 0.05) * Math.sin(f.gaitPhase);
      f.rig.leftLeg.rotation.x = swingLeg;
      f.rig.rightLeg.rotation.x = -swingLeg;
      f.rig.leftArm.rotation.x = -swingLeg * 0.7;
      f.rig.capeMesh.rotation.x = 0.16 + Math.min(0.55, horizSpeed * 0.035) + Math.sin(this.elapsed * 5) * 0.04;

      // Sword slash arc animation
      if (f.swingAnim > 0) {
        const p = 1 - f.swingAnim / 0.28;
        f.rig.rightArm.rotation.x = -1.6 + Math.sin(p * Math.PI) * 2.4;
        f.rig.rightArm.rotation.z = -0.35 - Math.sin(p * Math.PI) * 0.9;
      } else {
        f.rig.rightArm.rotation.x = swingLeg * 0.45 - 0.15;
        f.rig.rightArm.rotation.z = -0.12;
      }

      // Squash & stretch recovery
      f.squashY += (1 - f.squashY) * (1 - Math.exp(-12 * dt));
      const invSqrt = 1 / Math.sqrt(Math.max(0.5, f.squashY));
      f.rig.bodyGroup.scale.set(invSqrt, f.squashY, invSqrt);

      f.rig.shieldMesh.visible = f.shieldTimer > 0;
      if (f.shieldTimer > 0) f.rig.shieldMesh.rotation.y += dt * 2.5;
      f.rig.targetRing.visible = this.worldMode === 'match' && this.ballTargetId === f.id;
      if (f.rig.targetRing.visible) {
        const pulse = 1 + Math.sin(this.elapsed * 12) * 0.12;
        f.rig.targetRing.scale.set(pulse, pulse, 1);
      }

      f.rig.root.position.set(f.x, f.y, f.z);
      f.rig.root.rotation.y = f.yaw;
    });

    // Lobby portal proximity & walk-in trigger
    if (this.worldMode === 'lobby') {
      const local = this.fighters.get(this.network.localId);
      if (local) {
        let closest: PortalDef | null = null;
        let bestDist = 4.6;
        for (let i = 0; i < LOBBY_PORTALS.length; i++) {
          const p = LOBBY_PORTALS[i];
          const d = Math.hypot(local.x - p.position[0], local.z - p.position[2]);
          if (d < bestDist) {
            bestDist = d;
            closest = p;
          }
        }
        this.nearPortal = closest;
        if (closest && bestDist < 2.25 && !this.modalOpen && this.portalReenterCooldown <= 0) {
          this.portalReenterCooldown = 2.0;
          soundEngine.playClick();
          this.callbacks.onPortalOpen(closest.id);
        }
      }
    }

    // Arena Ball Physics (Authoritative host drives ball, non-host interpolates)
    if (this.worldMode === 'match' && this.ballActive) {
      if (this.isAuthority()) {
        this.stepBallAuthority(dt);
      }
      this.updateBallVisuals(dt);
    }

    // Multiplayer periodic sync (~20Hz)
    this.netSyncAccum += dt;
    if (this.netSyncAccum >= 0.05 && this.network.getSnapshot().roomCode) {
      this.netSyncAccum = 0;
      const local = this.fighters.get(this.network.localId);
      if (local && !this.isAuthority()) {
        this.network.sendToHost({
          type: 'player_pose',
          id: local.id,
          x: local.x,
          y: local.y,
          z: local.z,
          yaw: local.yaw,
          speed: Math.hypot(local.vx, local.vz),
          swinging: local.swingAnim > 0,
          shieldActive: local.shieldTimer > 0,
          cloaked: local.cloakTimer > 0,
        });
      } else if (this.isAuthority()) {
        if (this.worldMode === 'match') {
          this.network.broadcast({
            type: 'world_sync',
            ball: {
              x: this.ballX,
              y: this.ballY,
              z: this.ballZ,
              vx: this.ballVx,
              vy: this.ballVy,
              vz: this.ballVz,
              speed: this.ballSpeed,
              targetId: this.ballTargetId,
              charging: this.ballChargeTimer > 0,
              frozen: this.ballFreezeTimer > 0,
            },
            fighters: Array.from(this.fighters.values()).map((f) => ({
              id: f.id,
              x: f.x,
              y: f.y,
              z: f.z,
              yaw: f.yaw,
              alive: f.alive,
              eliminations: f.eliminations,
              swinging: f.swingAnim > 0,
              shieldActive: f.shieldTimer > 0,
              cloaked: f.cloakTimer > 0,
            })),
            standoffActive: this.standoffActive,
          });
        } else if (local) {
          this.network.broadcast({
            type: 'player_pose',
            id: local.id,
            x: local.x,
            y: local.y,
            z: local.z,
            yaw: local.yaw,
            speed: Math.hypot(local.vx, local.vz),
            swinging: local.swingAnim > 0,
            shieldActive: local.shieldTimer > 0,
            cloaked: local.cloakTimer > 0,
          });
        }
      }
    }
  }

  private stepLocalMovement(f: FighterActor, dt: number, radiusLimit: number): void {
    let moveForward = 0;
    let moveRight = 0;

    if (!this.modalOpen) {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveRight -= 1;
    }

    // Add virtual joystick input
    if (Math.abs(this.joyX) > 0.05 || Math.abs(this.joyY) > 0.05) {
      moveRight += this.joyX;
      moveForward -= this.joyY;
    }

    const inputLen = Math.hypot(moveForward, moveRight);
    const maxSpeed = f.cloakTimer > 0 ? 15.8 : 11.8;

    if (inputLen > 0.05) {
      const nf = moveForward / Math.max(1, inputLen);
      const nr = moveRight / Math.max(1, inputLen);
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const wishX = -sinY * nf + cosY * nr;
      const wishZ = -cosY * nf - sinY * nr;

      const accel = 1 - Math.exp(-12 * dt);
      f.vx += (wishX * maxSpeed - f.vx) * accel;
      f.vz += (wishZ * maxSpeed - f.vz) * accel;

      const targetYaw = Math.atan2(wishX, wishZ);
      f.yaw += Math.atan2(Math.sin(targetYaw - f.yaw), Math.cos(targetYaw - f.yaw)) * (1 - Math.exp(-16 * dt));
    } else {
      const damp = Math.exp(-10 * dt);
      f.vx *= damp;
      f.vz *= damp;
    }

    // Gravity, coyote time & jump buffer
    const floorY = this.getFloorHeightAt(f.x, f.z);
    const grounded = f.y <= floorY + 0.04 && f.vy <= 0.1;
    if (grounded) {
      f.coyoteTimer = 0.1;
    } else {
      f.coyoteTimer = Math.max(0, f.coyoteTimer - dt);
    }
    if (f.jumpBuffer > 0) {
      f.jumpBuffer = Math.max(0, f.jumpBuffer - dt);
      if (f.coyoteTimer > 0) {
        f.vy = 12.2;
        f.coyoteTimer = 0;
        f.jumpBuffer = 0;
        f.squashY = 1.2;
        soundEngine.playJump();
      }
    }

    const wasAirborne = f.y > floorY + 0.15;
    f.vy -= 30 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;

    const newFloorY = this.getFloorHeightAt(f.x, f.z);
    if (f.y <= newFloorY) {
      if (wasAirborne && f.vy < -5) {
        f.squashY = 0.78;
      }
      f.y = newFloorY;
      f.vy = 0;
    }

    // Circular arena boundary containment
    const r = Math.hypot(f.x, f.z);
    if (r > radiusLimit) {
      const scale = radiusLimit / r;
      f.x *= scale;
      f.z *= scale;
    }
  }

  private stepBotAI(bot: FighterActor, dt: number, radiusLimit: number): void {
    bot.botDecisionTimer -= dt;
    if (bot.botDecisionTimer <= 0) {
      bot.botDecisionTimer = 0.55 + Math.random() * 0.75;
      if (Math.random() < 0.45) bot.botStrafeDir *= -1;
    }

    const distToBall = Math.hypot(this.ballX - bot.x, this.ballY - (bot.y + 1.4), this.ballZ - bot.z);
    const targeted = this.ballTargetId === bot.id;

    let wishX = 0;
    let wishZ = 0;
    const toBallX = this.ballX - bot.x;
    const toBallZ = this.ballZ - bot.z;
    const ballPlanarDist = Math.hypot(toBallX, toBallZ) || 1;
    const bx = toBallX / ballPlanarDist;
    const bz = toBallZ / ballPlanarDist;

    if (bot.botPolicy === 'rusher') {
      wishX = targeted ? -bx * 0.35 + -bz * bot.botStrafeDir * 0.85 : bx * 0.75 + -bz * bot.botStrafeDir * 0.55;
      wishZ = targeted ? -bz * 0.35 + bx * bot.botStrafeDir * 0.85 : bz * 0.75 + bx * bot.botStrafeDir * 0.55;
    } else if (bot.botPolicy === 'counter') {
      // Holds mid-ring spacing & faces incoming ball
      const r = Math.hypot(bot.x, bot.z);
      const toCenterX = -bot.x / (r || 1);
      const toCenterZ = -bot.z / (r || 1);
      wishX = -bz * bot.botStrafeDir * 0.8 + (r > 18 ? toCenterX * 0.6 : 0);
      wishZ = bx * bot.botStrafeDir * 0.8 + (r > 18 ? toCenterZ * 0.6 : 0);
    } else {
      // Agile strafer
      wishX = -bz * bot.botStrafeDir;
      wishZ = bx * bot.botStrafeDir;
      if (ballPlanarDist < 10) {
        wishX -= bx * 0.45;
        wishZ -= bz * 0.45;
      }
    }

    const wLen = Math.hypot(wishX, wishZ) || 1;
    const speed = bot.cloakTimer > 0 ? 14.5 : 10.6;
    const accel = 1 - Math.exp(-8 * dt);
    bot.vx += ((wishX / wLen) * speed - bot.vx) * accel;
    bot.vz += ((wishZ / wLen) * speed - bot.vz) * accel;

    bot.vy -= 30 * dt;
    bot.x += bot.vx * dt;
    bot.y += bot.vy * dt;
    bot.z += bot.vz * dt;
    if (bot.y < 0) {
      bot.y = 0;
      bot.vy = 0;
    }

    const r = Math.hypot(bot.x, bot.z);
    if (r > radiusLimit - 1.5) {
      const s = (radiusLimit - 1.5) / r;
      bot.x *= s;
      bot.z *= s;
    }

    // Face ball when targeted, otherwise face travel direction
    const desiredYaw = targeted ? Math.atan2(toBallX, toBallZ) : Math.atan2(bot.vx, bot.vz);
    bot.yaw += Math.atan2(Math.sin(desiredYaw - bot.yaw), Math.cos(desiredYaw - bot.yaw)) * (1 - Math.exp(-12 * dt));

    // Bot parry decision when ball closes in (skill degrades gracefully at very high speeds so bots are fair & beatable!)
    if (targeted && this.ballChargeTimer <= 0 && this.ballFreezeTimer <= 0) {
      const triggerRange = 3.8 + Math.min(2.6, this.ballSpeed * 0.055);
      if (distToBall <= triggerRange && bot.parryCooldown <= 0) {
        const speedPenalty = Math.max(0, (this.ballSpeed - 28) * 0.0085);
        const successChance = Math.max(0.28, bot.botSkill - speedPenalty);
        if (Math.random() < successChance) {
          this._v1.set(-bx, 0.15, -bz).normalize();
          this.executeParry(bot, this._v1);
        } else {
          // Slight mistime cooldown so bot gets hit cleanly
          bot.parryCooldown = 0.6;
          bot.swingAnim = 0.22;
        }
      } else if (distToBall < 11 && bot.abilityCooldown <= 0 && Math.random() < dt * 0.7) {
        this.executeAbility(bot, -bz * bot.botStrafeDir, bx * bot.botStrafeDir);
      }
    }
  }

  private stepBallAuthority(dt: number): void {
    // Center spawn charge phase
    if (this.ballChargeTimer > 0) {
      this.ballChargeTimer = Math.max(0, this.ballChargeTimer - dt);
      this.ballX = 0;
      this.ballY = 4.5 + Math.sin(this.elapsed * 9) * 0.2;
      this.ballZ = 0;
      if (this.ballChargeTimer <= 0 && this.ballTargetId) {
        const t = this.fighters.get(this.ballTargetId);
        if (t && t.alive) {
          this._v1.set(t.x - this.ballX, t.y + 1.4 - this.ballY, t.z - this.ballZ).normalize();
          this.ballVx = this._v1.x * this.ballSpeed;
          this.ballVy = this._v1.y * this.ballSpeed;
          this.ballVz = this._v1.z * this.ballSpeed;
        }
      }
      return;
    }

    // Telekinesis mid-air freeze
    if (this.ballFreezeTimer > 0) {
      this.ballFreezeTimer = Math.max(0, this.ballFreezeTimer - dt);
      if (this.ballFreezeTimer <= 0 && this.ballTargetId) {
        const t = this.fighters.get(this.ballTargetId);
        if (t && t.alive) {
          this._v1.set(t.x - this.ballX, t.y + 1.4 - this.ballY, t.z - this.ballZ).normalize();
          this.ballVx = this._v1.x * this.ballSpeed;
          this.ballVy = this._v1.y * this.ballSpeed;
          this.ballVz = this._v1.z * this.ballSpeed;
        }
      }
      return;
    }

    let target = this.ballTargetId ? this.fighters.get(this.ballTargetId) : null;
    if (!target || !target.alive) {
      const alive = this.getAliveFighters();
      if (alive.length <= 1) {
        this.finishMatch();
        return;
      }
      target = alive[Math.floor(Math.random() * alive.length)];
      this.ballTargetId = target.id;
    }

    // Smooth high-responsiveness homing steering toward target chest
    this._v1.set(target.x - this.ballX, target.y + 1.45 - this.ballY, target.z - this.ballZ);
    const dist = this._v1.length();
    if (dist > 0.001) {
      this._v1.divideScalar(dist);
      const turnRate = 1 - Math.exp(-(6.8 + this.ballSpeed * 0.08) * dt);
      this.ballVx += (this._v1.x * this.ballSpeed - this.ballVx) * turnRate;
      this.ballVy += (this._v1.y * this.ballSpeed - this.ballVy) * turnRate;
      this.ballVz += (this._v1.z * this.ballSpeed - this.ballVz) * turnRate;
      // Re-normalize to exact ballSpeed
      const curSpd = Math.hypot(this.ballVx, this.ballVy, this.ballVz) || 1;
      const fix = this.ballSpeed / curSpd;
      this.ballVx *= fix;
      this.ballVy *= fix;
      this.ballVz *= fix;
    }

    this.ballX += this.ballVx * dt;
    this.ballY = Math.max(1.1, this.ballY + this.ballVy * dt);
    this.ballZ += this.ballVz * dt;

    // Check active parry window OR Aegis Shield auto-deflect
    const postDist = Math.hypot(this.ballX - target.x, this.ballY - (target.y + 1.4), this.ballZ - target.z);
    if (target.shieldTimer > 0 && postDist <= 3.1) {
      target.shieldTimer = 0;
      this.deflectBall(target, undefined, false);
      return;
    }
    if (target.parryWindow > 0) {
      if (this.checkParryCollision(target)) {
        return;
      }
    }

    // Impact -> Authoritative elimination!
    if (postDist <= 1.65) {
      this.eliminateFighter(target);
    }
  }

  private updateBallVisuals(dt: number): void {
    const isLocalTarget = this.ballTargetId === this.network.localId;
    const isFrozen = this.ballFreezeTimer > 0;
    const colorHex = isFrozen ? '#7c3aed' : isLocalTarget ? '#ef4444' : '#f59e0b';
    this.ballCoreMat.color.set(colorHex);
    this.ballCoreMat.emissive.set(colorHex);
    this.ballCoreMat.emissiveIntensity = isLocalTarget ? 0.85 : 0.45;

    this.ballGroup.position.set(this.ballX, this.ballY, this.ballZ);
    this.ballShell.rotation.x += dt * (4 + this.ballSpeed * 0.12);
    this.ballShell.rotation.y += dt * (3 + this.ballSpeed * 0.1);

    this.ballChargeRing.visible = this.ballChargeTimer > 0;
    if (this.ballChargeRing.visible) {
      const s = 0.6 + this.ballChargeTimer * 1.4;
      this.ballChargeRing.scale.setScalar(s);
      this.ballChargeRing.rotation.x = Math.PI / 2;
      this.ballChargeRing.rotation.z += dt * 4;
    }

    this.ballTrailTimer += dt;
    if (this.ballChargeTimer <= 0 && this.ballTrailTimer >= 0.022) {
      this.ballTrailTimer = 0;
      this.pools.spawnTrailNode(this.ballX, this.ballY, this.ballZ, colorHex, 0.78);
    }
  }

  private updateCamera(dt: number): void {
    if (this.screenState === 'title') {
      // Live sunlit Sky-Island Sanctuary flyover orbit
      const angle = this.elapsed * 0.16;
      const radius = 34;
      this.camera.position.set(Math.sin(angle) * radius, 14.5 + Math.sin(this.elapsed * 0.4) * 1.6, Math.cos(angle) * radius);
      this.camera.lookAt(0, 2.2, -3);
      return;
    }

    // Choose follow subject: local player if alive, else first alive fighter (spectating)
    let subject = this.fighters.get(this.network.localId);
    if (this.worldMode === 'match' && (!subject || !subject.alive)) {
      const alive = this.getAliveFighters();
      if (alive.length > 0) subject = alive[0];
    }

    const tx = subject ? subject.x : 0;
    const ty = (subject ? subject.y : 0) + 2.15;
    const tz = subject ? subject.z : 0;

    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const vertDist = Math.sin(this.camPitch) * this.camDist;
    const desiredX = tx + Math.sin(this.camYaw) * horizDist;
    const desiredY = Math.max(1.2, ty + vertDist + 1.4);
    const desiredZ = tz + Math.cos(this.camYaw) * horizDist;

    const smooth = 1 - Math.exp(-12 * dt);
    this.camCurrentPos.x += (desiredX - this.camCurrentPos.x) * smooth;
    this.camCurrentPos.y += (desiredY - this.camCurrentPos.y) * smooth;
    this.camCurrentPos.z += (desiredZ - this.camCurrentPos.z) * smooth;

    this.camCurrentLook.x += (tx - this.camCurrentLook.x) * smooth;
    this.camCurrentLook.y += (ty - this.camCurrentLook.y) * smooth;
    this.camCurrentLook.z += (tz - this.camCurrentLook.z) * smooth;

    let shakeX = 0;
    let shakeY = 0;
    if (this.shakeTrauma > 0 && this.progress.settings.impactShake) {
      const mag = this.shakeTrauma * this.shakeTrauma * 0.65;
      shakeX = (Math.random() * 2 - 1) * mag;
      shakeY = (Math.random() * 2 - 1) * mag;
    }

    this.camera.position.set(
      this.camCurrentPos.x + shakeX,
      this.camCurrentPos.y + shakeY,
      this.camCurrentPos.z
    );
    this.camera.lookAt(this.camCurrentLook);
  }

  private computeOffscreenBallIndicator(): HudSnapshot['offscreenBall'] {
    if (
      this.worldMode !== 'match' ||
      !this.ballActive ||
      this.ballTargetId !== this.network.localId
    ) {
      return { visible: false, x: 50, y: 50, angleDeg: 0 };
    }

    this._proj.set(this.ballX, this.ballY, this.ballZ).project(this.camera);
    const behind = this._proj.z > 1;
    let nx = this._proj.x;
    let ny = this._proj.y;

    if (!behind && Math.abs(nx) <= 0.88 && Math.abs(ny) <= 0.85) {
      return { visible: false, x: 50, y: 50, angleDeg: 0 };
    }

    if (behind) {
      nx = -nx;
      ny = -ny;
    }
    const angle = Math.atan2(ny, nx);
    const clampedX = Math.max(-0.86, Math.min(0.86, Math.cos(angle) * 0.86));
    const clampedY = Math.max(-0.8, Math.min(0.8, Math.sin(angle) * 0.8));

    return {
      visible: true,
      x: 50 + clampedX * 50,
      y: 50 - clampedY * 50,
      angleDeg: 90 - (angle * 180) / Math.PI,
    };
  }

  private emitHudSnapshot(): void {
    const snap = this.network.getSnapshot();
    const voteTally = tallyMapVotes(snap.members.map((m) => m.voteArena), snap.selectedArena);
    const local = this.fighters.get(this.network.localId);

    const fighters: ArenaFighterInfo[] = Array.from(this.fighters.values()).map((f) => ({
      id: f.id,
      username: f.username,
      armorId: f.armorId,
      isBot: f.isBot,
      isLocal: f.isLocal,
      alive: f.alive,
      eliminations: f.eliminations,
    }));

    const aliveList = fighters.filter((f) => f.alive);
    let spectatingName: string | null = null;
    if (this.worldMode === 'match' && local && !local.alive && aliveList.length > 0) {
      spectatingName = aliveList[0].username;
    }

    let abilityActiveLabel: string | null = null;
    if (local) {
      if (local.shieldTimer > 0) abilityActiveLabel = 'AEGIS ACTIVE';
      else if (local.ragingTimer > 0) abilityActiveLabel = 'RAGING READY';
      else if (local.cloakTimer > 0) abilityActiveLabel = 'CLOAKED';
      else if (local.skyLeapTimer > 0) abilityActiveLabel = 'AERIAL REACH';
    }

    this.callbacks.onHudUpdate({
      screenState: this.screenState,
      worldMode: this.worldMode,
      activeArena: this.activeArena,
      gameMode: this.gameMode,
      intermissionSec: Math.ceil(this.intermissionSec),
      intermissionPaused: this.modalOpen,
      votes: voteTally.counts,
      localVote: this.localVote,
      fps: this.fpsValue,
      nearPortal: this.nearPortal,
      ballSpeedKmh: this.ballActive ? speedToKmh(this.ballSpeed) : 0,
      ballCharging: this.ballChargeTimer > 0,
      ballTargetId: this.ballTargetId,
      isLocalTargeted:
        this.worldMode === 'match' &&
        this.ballActive &&
        this.ballTargetId === this.network.localId &&
        Boolean(local?.alive),
      standoffActive: this.standoffActive,
      parryCooldown: local ? Number(local.parryCooldown.toFixed(1)) : 0,
      parryMaxCooldown: local ? local.parryMaxCooldown : 0.9,
      parryActive: Boolean(local && local.parryWindow > 0),
      abilityCooldown: local ? Number(local.abilityCooldown.toFixed(1)) : 0,
      abilityMaxCooldown: local ? local.abilityMaxCooldown : 4.0,
      abilityActiveLabel,
      fighters,
      aliveCount: aliveList.length,
      botsPresent: this.botsPresent,
      localAlive: Boolean(local?.alive),
      spectatingName,
      killFeedText: this.killFeedText,
      offscreenBall: this.computeOffscreenBallIndicator(),
      results: this.resultsSnapshot,
      statusBanner: this.statusBanner,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameHandle);
    clearTimeout(this.frameHandle);

    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onWindowBlur);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('mousemove', this.onMouseMove);
    window.removeEventListener('mouseup', this.onMouseUp);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onMouseDown);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);

    if (this.resizeObserver) this.resizeObserver.disconnect();
    this.network.dispose();
    this.clearFighters();
    if (this.world) this.world.dispose();
    this.pools.dispose();
    this.textures.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
