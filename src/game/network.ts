import Peer, { DataConnection } from 'peerjs';
import { ArenaId, GameModeId, MatchResultsSnapshot, RoomMember } from './types';
import { generateRoomCode, normalizeRoomCode } from './rules';

export type NetworkStatus = 'idle' | 'hosting' | 'connecting' | 'connected' | 'error';

export interface RoomStateSnapshot {
  status: NetworkStatus;
  roomCode: string | null;
  isHost: boolean;
  localId: string;
  members: RoomMember[];
  fillWithBots: boolean;
  botCount: number;
  gameMode: GameModeId;
  selectedArena: ArenaId;
  transportLabel: string;
  errorMessage: string | null;
}

export type NetPacket =
  | { type: 'hello'; member: RoomMember }
  | { type: 'profile_update'; member: RoomMember }
  | { type: 'leave'; id: string }
  | {
      type: 'roster';
      members: RoomMember[];
      fillWithBots: boolean;
      botCount: number;
      gameMode: GameModeId;
      selectedArena: ArenaId;
      intermissionSec: number;
    }
  | { type: 'vote'; id: string; arena: ArenaId }
  | {
      type: 'player_pose';
      id: string;
      x: number;
      y: number;
      z: number;
      yaw: number;
      speed: number;
      swinging: boolean;
      shieldActive: boolean;
      cloaked: boolean;
    }
  | { type: 'parry_req'; id: string; dirX: number; dirY: number; dirZ: number }
  | { type: 'ability_req'; id: string; abilityId: string; dirX: number; dirZ: number }
  | {
      type: 'match_start';
      arena: ArenaId;
      mode: GameModeId;
      roster: Array<{
        id: string;
        username: string;
        armorId: string;
        swordId: string;
        abilityId: string;
        isBot: boolean;
        x: number;
        z: number;
      }>;
      botsPresent: boolean;
    }
  | {
      type: 'world_sync';
      ball: {
        x: number;
        y: number;
        z: number;
        vx: number;
        vy: number;
        vz: number;
        speed: number;
        targetId: string | null;
        charging: boolean;
        frozen: boolean;
      };
      fighters: Array<{
        id: string;
        x: number;
        y: number;
        z: number;
        yaw: number;
        alive: boolean;
        eliminations: number;
        swinging: boolean;
        shieldActive: boolean;
        cloaked: boolean;
      }>;
      standoffActive: boolean;
    }
  | {
      type: 'vfx';
      kind: 'parry' | 'spawn' | 'elim' | 'ability' | 'standoff';
      x: number;
      y: number;
      z: number;
      color: string;
      speedKmh?: number;
      text?: string;
    }
  | { type: 'match_end'; results: MatchResultsSnapshot }
  | { type: 'return_lobby' };

interface NetworkCallbacks {
  onRoomChange: (snapshot: RoomStateSnapshot) => void;
  onPacket: (packet: NetPacket, fromId: string) => void;
}

function makePeerId(code: string): string {
  return `bb3d-sanctuary-${code.toLowerCase()}`;
}

export class PartyNetwork {
  public readonly localId: string;
  private peer: Peer | null = null;
  private hostConn: DataConnection | null = null;
  private clientConns = new Map<string, DataConnection>();
  private bc: BroadcastChannel | null = null;

  private status: NetworkStatus = 'idle';
  private roomCode: string | null = null;
  private isHost = true;
  private members = new Map<string, RoomMember>();
  private fillWithBots = false; // Strict rule: Default OFF (0 bots)
  private botCount = 0;
  private gameMode: GameModeId = 'classic';
  private selectedArena: ArenaId = 'colosseum';
  private transportLabel = 'Offline Lobby';
  private errorMessage: string | null = null;
  private localMember: RoomMember;
  private callbacks: NetworkCallbacks;

  constructor(initialMember: Omit<RoomMember, 'id' | 'isHost' | 'isBot'>, callbacks: NetworkCallbacks) {
    this.localId = `p_${Math.random().toString(36).slice(2, 10)}`;
    this.callbacks = callbacks;
    this.localMember = {
      ...initialMember,
      id: this.localId,
      isHost: true,
      isBot: false,
    };
    this.members.set(this.localId, this.localMember);
  }

  public getSnapshot(): RoomStateSnapshot {
    return {
      status: this.status,
      roomCode: this.roomCode,
      isHost: this.isHost,
      localId: this.localId,
      members: Array.from(this.members.values()),
      fillWithBots: this.fillWithBots,
      botCount: this.fillWithBots ? Math.max(1, this.botCount) : 0,
      gameMode: this.gameMode,
      selectedArena: this.selectedArena,
      transportLabel: this.transportLabel,
      errorMessage: this.errorMessage,
    };
  }

  private emitState(): void {
    this.callbacks.onRoomChange(this.getSnapshot());
  }

  public updateLocalProfile(patch: Partial<Pick<RoomMember, 'username' | 'armorId' | 'swordId' | 'abilityId' | 'voteArena'>>): void {
    this.localMember = { ...this.localMember, ...patch };
    this.members.set(this.localId, this.localMember);
    if (this.roomCode) {
      if (this.isHost) {
        this.broadcastRoster(30);
      } else {
        this.sendToHost({ type: 'profile_update', member: this.localMember });
      }
    }
    this.emitState();
  }

  public setHostConfig(patch: {
    fillWithBots?: boolean;
    botCount?: number;
    gameMode?: GameModeId;
    selectedArena?: ArenaId;
  }): void {
    if (!this.isHost) return;
    if (typeof patch.fillWithBots === 'boolean') {
      this.fillWithBots = patch.fillWithBots;
      if (this.fillWithBots && this.botCount === 0) {
        this.botCount = 3;
      }
      if (!this.fillWithBots) {
        this.botCount = 0;
      }
    }
    if (typeof patch.botCount === 'number') {
      this.botCount = Math.max(0, Math.min(7, Math.round(patch.botCount)));
      this.fillWithBots = this.botCount > 0;
    }
    if (patch.gameMode) this.gameMode = patch.gameMode;
    if (patch.selectedArena) this.selectedArena = patch.selectedArena;
    if (this.roomCode) {
      this.broadcastRoster(30);
    }
    this.emitState();
  }

  public setLocalVote(arena: ArenaId): void {
    this.localMember = { ...this.localMember, voteArena: arena };
    this.members.set(this.localId, this.localMember);
    if (this.isHost) {
      this.selectedArena = arena;
      if (this.roomCode) this.broadcastRoster(30);
    } else if (this.roomCode) {
      this.sendToHost({ type: 'vote', id: this.localId, arena });
    }
    this.emitState();
  }

  public createRoom(): string {
    this.leaveRoom(false);
    const code = generateRoomCode();
    this.roomCode = code;
    this.isHost = true;
    this.status = 'hosting';
    this.errorMessage = null;
    this.localMember = { ...this.localMember, isHost: true };
    this.members.clear();
    this.members.set(this.localId, this.localMember);
    this.transportLabel = 'Cross-Tab + WebRTC';

    // 1. Cross-tab BroadcastChannel for instant zero-latency local multi-tab rooms
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`bb3d_room_${code}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data as { senderId: string; packet: NetPacket };
        if (!msg || msg.senderId === this.localId) return;
        this.handleIncomingPacket(msg.packet, msg.senderId);
      };
    }

    // 2. Real PeerJS WebRTC Host
    try {
      const peer = new Peer(makePeerId(code), { debug: 0 });
      this.peer = peer;
      peer.on('open', () => {
        this.transportLabel = 'WebRTC + Cross-Tab Live';
        this.emitState();
      });
      peer.on('connection', (conn) => {
        conn.on('open', () => {
          this.clientConns.set(conn.peer, conn);
        });
        conn.on('data', (raw) => {
          const data = raw as { senderId: string; packet: NetPacket };
          if (data && data.packet) {
            this.handleIncomingPacket(data.packet, data.senderId || conn.peer);
          }
        });
        conn.on('close', () => {
          this.clientConns.delete(conn.peer);
          this.removePeerByConn(conn.peer);
        });
      });
      peer.on('error', () => {
        // Keep room alive via BroadcastChannel even if public PeerJS broker is unreachable
        this.transportLabel = 'Cross-Tab Room Live';
        this.emitState();
      });
    } catch {
      this.transportLabel = 'Cross-Tab Room Live';
    }

    this.emitState();
    return code;
  }

  public joinRoom(rawCode: string): void {
    const code = normalizeRoomCode(rawCode);
    if (code.length !== 5) {
      this.errorMessage = 'Enter a valid 5-character Room Code.';
      this.emitState();
      return;
    }

    this.leaveRoom(false);
    this.roomCode = code;
    this.isHost = false;
    this.status = 'connecting';
    this.errorMessage = null;
    this.localMember = { ...this.localMember, isHost: false };
    this.members.clear();
    this.members.set(this.localId, this.localMember);
    this.transportLabel = 'Connecting...';
    this.emitState();

    let gotRoster = false;

    // 1. Try BroadcastChannel first (same browser tabs)
    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(`bb3d_room_${code}`);
      this.bc.onmessage = (ev) => {
        const msg = ev.data as { senderId: string; packet: NetPacket };
        if (!msg || msg.senderId === this.localId) return;
        if (msg.packet.type === 'roster') {
          gotRoster = true;
          this.status = 'connected';
          this.transportLabel = 'Cross-Tab Connected';
        }
        this.handleIncomingPacket(msg.packet, msg.senderId);
      };
      this.bc.postMessage({ senderId: this.localId, packet: { type: 'hello', member: this.localMember } });
    }

    // 2. Simultaneously connect via PeerJS WebRTC to host ID
    try {
      const peer = new Peer({ debug: 0 });
      this.peer = peer;
      peer.on('open', () => {
        if (gotRoster) return;
        const conn = peer.connect(makePeerId(code), { reliable: true });
        this.hostConn = conn;
        conn.on('open', () => {
          this.status = 'connected';
          this.transportLabel = 'WebRTC Connected';
          this.errorMessage = null;
          conn.send({ senderId: this.localId, packet: { type: 'hello', member: this.localMember } });
          this.emitState();
        });
        conn.on('data', (raw) => {
          const data = raw as { senderId: string; packet: NetPacket };
          if (data && data.packet) {
            if (data.packet.type === 'roster') {
              gotRoster = true;
              this.status = 'connected';
            }
            this.handleIncomingPacket(data.packet, data.senderId || conn.peer);
          }
        });
        conn.on('close', () => {
          if (this.roomCode === code) {
            this.errorMessage = 'Host closed the room.';
            this.leaveRoom(true);
          }
        });
      });
      peer.on('error', () => {
        if (!gotRoster && this.status === 'connecting') {
          this.status = 'error';
          this.errorMessage = `Room ${code} not found. Verify the 5-character code with your host.`;
          this.emitState();
        }
      });
    } catch {
      if (!gotRoster) {
        this.status = 'error';
        this.errorMessage = 'WebRTC unavailable in this browser context.';
        this.emitState();
      }
    }

    // Timeout guard if neither channel hears back in 6s
    window.setTimeout(() => {
      if (this.roomCode === code && this.status === 'connecting' && !gotRoster) {
        this.status = 'error';
        this.errorMessage = `No host responded for code ${code}.`;
        this.emitState();
      }
    }, 6000);
  }

  public leaveRoom(emit = true): void {
    if (this.roomCode) {
      const leavePkt: NetPacket = { type: 'leave', id: this.localId };
      if (this.isHost) {
        this.broadcast(leavePkt);
      } else {
        this.sendToHost(leavePkt);
      }
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    if (this.hostConn) {
      this.hostConn.close();
      this.hostConn = null;
    }
    this.clientConns.forEach((c) => c.close());
    this.clientConns.clear();
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    this.roomCode = null;
    this.isHost = true;
    this.status = 'idle';
    this.transportLabel = 'Offline Lobby';
    this.localMember = { ...this.localMember, isHost: true };
    this.members.clear();
    this.members.set(this.localId, this.localMember);
    if (emit) this.emitState();
  }

  public broadcast(packet: NetPacket): void {
    if (!this.roomCode) return;
    const envelope = { senderId: this.localId, packet };
    if (this.bc) {
      try {
        this.bc.postMessage(envelope);
      } catch {
        // ignore closed channel
      }
    }
    this.clientConns.forEach((conn) => {
      if (conn.open) {
        try {
          conn.send(envelope);
        } catch {
          // ignore
        }
      }
    });
  }

  public sendToHost(packet: NetPacket): void {
    if (!this.roomCode || this.isHost) return;
    const envelope = { senderId: this.localId, packet };
    if (this.bc) {
      try {
        this.bc.postMessage(envelope);
      } catch {
        // ignore
      }
    }
    if (this.hostConn && this.hostConn.open) {
      try {
        this.hostConn.send(envelope);
      } catch {
        // ignore
      }
    }
  }

  public broadcastRoster(intermissionSec: number): void {
    if (!this.isHost || !this.roomCode) return;
    this.broadcast({
      type: 'roster',
      members: Array.from(this.members.values()),
      fillWithBots: this.fillWithBots,
      botCount: this.botCount,
      gameMode: this.gameMode,
      selectedArena: this.selectedArena,
      intermissionSec,
    });
  }

  private removePeerByConn(connPeerId: string): void {
    if (this.members.has(connPeerId)) {
      this.members.delete(connPeerId);
      this.broadcastRoster(30);
      this.emitState();
    }
  }

  private handleIncomingPacket(packet: NetPacket, fromId: string): void {
    if (packet.type === 'hello' && this.isHost) {
      const m: RoomMember = { ...packet.member, isHost: false, isBot: false };
      this.members.set(m.id, m);
      this.broadcastRoster(30);
      this.emitState();
      return;
    }

    if (packet.type === 'profile_update' && this.isHost) {
      const existing = this.members.get(packet.member.id);
      if (existing) {
        this.members.set(packet.member.id, { ...existing, ...packet.member, isHost: false, isBot: false });
        this.broadcastRoster(30);
        this.emitState();
      }
      return;
    }

    if (packet.type === 'vote' && this.isHost) {
      const existing = this.members.get(packet.id);
      if (existing) {
        this.members.set(packet.id, { ...existing, voteArena: packet.arena });
        this.broadcastRoster(30);
        this.emitState();
      }
      return;
    }

    if (packet.type === 'leave') {
      if (this.isHost) {
        this.members.delete(packet.id);
        this.broadcastRoster(30);
        this.emitState();
      } else {
        const left = this.members.get(packet.id);
        if (left?.isHost) {
          this.errorMessage = 'Host left the party.';
          this.leaveRoom(true);
        }
      }
      return;
    }

    if (packet.type === 'roster' && !this.isHost) {
      this.members.clear();
      packet.members.forEach((m) => this.members.set(m.id, m));
      this.fillWithBots = packet.fillWithBots;
      this.botCount = packet.botCount;
      this.gameMode = packet.gameMode;
      this.selectedArena = packet.selectedArena;
      this.emitState();
    }

    this.callbacks.onPacket(packet, fromId);
  }

  public dispose(): void {
    this.leaveRoom(false);
  }
}
