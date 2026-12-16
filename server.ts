import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import {
  ALL_MAP_IDS,
  CREATOR_EMAIL,
  MAPS,
  WEAPONS,
  GUN_GAME_ORDER,
  STARTING_MATCH_MONEY,
  getCharacterById,
  type GameMode,
  type MapId,
  type ServerRoomSummary,
  type Team,
  type WeaponId,
} from './src/shared/gameData.ts';

let firebaseApiKey = '';
try {
  const cfgRaw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
  const cfg = JSON.parse(cfgRaw) as { apiKey?: string };
  firebaseApiKey = cfg.apiKey || '';
} catch {
  firebaseApiKey = '';
}

interface VerifiedAuthUser {
  uid: string;
  email?: string;
  emailVerified: boolean;
  isCreator: boolean;
}

const BANS_FILE_PATH = '/tmp/cubostrike_bans.json';
const bannedUsers = new Map<string, { name: string; reason: string }>();

function loadPersistentBans() {
  try {
    if (fs.existsSync(BANS_FILE_PATH)) {
      const raw = fs.readFileSync(BANS_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, { name: string; reason: string }>;
      for (const [uid, info] of Object.entries(parsed)) {
        if (uid && info?.reason) bannedUsers.set(uid, info);
      }
    }
  } catch {}
}

function savePersistentBans() {
  try {
    const obj: Record<string, { name: string; reason: string }> = {};
    for (const [uid, info] of bannedUsers.entries()) {
      obj[uid] = info;
    }
    fs.writeFileSync(BANS_FILE_PATH, JSON.stringify(obj, null, 2), 'utf8');
  } catch {}
}

loadPersistentBans();

async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedAuthUser | null> {
  if (!idToken || !firebaseApiKey) return null;
  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseApiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    const emailVerified = Boolean(u.emailVerified);
    const isCreator =
      emailVerified &&
      Boolean(u.email) &&
      u.email!.toLowerCase() === CREATOR_EMAIL.toLowerCase();
    return {
      uid: u.localId,
      email: u.email,
      emailVerified,
      isCreator,
    };
  } catch {
    return null;
  }
}

function pickRandomMap(exclude?: MapId): MapId {
  const pool = exclude ? ALL_MAP_IDS.filter((m) => m !== exclude) : ALL_MAP_IDS;
  return pool[Math.floor(Math.random() * pool.length)];
}

const PORT = Number(process.env.PORT) || 3000;

interface PlayerState {
  id: string;
  uid?: string;
  numericUid?: number;
  characterId: string;
  name: string;
  clanTag?: string;
  mmr: number;
  team: Team;
  isBot: boolean;
  isCreator?: boolean;
  alive: boolean;
  hp: number;
  armor: number;
  helmet: boolean;
  money: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  crouch: boolean;
  activeWeapon: WeaponId;
  ownedWeapons: WeaponId[];
  skins: Record<string, string>;
  kills: number;
  deaths: number;
  headshots: number;
  plants: number;
  defuses: number;
  gunGameLevel: number;
  gunGameKillsAtLevel: number;
  respawnAt: number;
  speaking: boolean;
  botTargetIdx?: number;
  botLastShot?: number;
  botStrafeDir?: number;
  botStrafeUntil?: number;
  botFlashedUntil?: number;
  botReactionUntil?: number;
  botHasTarget?: boolean;
}

interface BombState {
  status: 'none' | 'planted' | 'defused' | 'exploded';
  x: number;
  y: number;
  z: number;
  site: 'A' | 'B';
  plantedAt: number;
  explodeAt: number;
  plantedBy?: string;
  defusingBy?: string;
  defuseStartedAt?: number;
}

type GrenadeKind = 'he' | 'smoke' | 'flash';

interface GrenadeEntity {
  id: string;
  kind: GrenadeKind;
  ownerId: string;
  team: Team;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  explodeAt: number;
}

interface SmokeCloud {
  id: string;
  x: number;
  y: number;
  z: number;
  radius: number;
  expiresAt: number;
}

interface Room {
  id: string;
  name: string;
  region: string;
  mapId: MapId;
  mode: GameMode;
  maxPlayers: number;
  fillBots: boolean;
  password?: string;
  roundCT: number;
  roundT: number;
  roundNumber: number;
  phase: 'warmup' | 'freeze' | 'live' | 'round_end' | 'match_end';
  phaseEndsAt: number;
  bomb: BombState;
  grenades: GrenadeEntity[];
  smokes: SmokeCloud[];
  players: Map<string, PlayerState>;
  clients: Map<string, WebSocket>;
  lastTick: number;
}

const BOT_NAMES_CT = ['[BOT] Bravo-1', '[BOT] ViperCT', '[BOT] Shield9', '[BOT] ApexEU', '[BOT] Echo'];
const BOT_NAMES_T = ['[BOT] RazorX', '[BOT] Cobra7', '[BOT] Bandit', '[BOT] PyroVox', '[BOT] Phantom'];

const rooms = new Map<string, Room>();

function createRoom(opts: {
  id: string;
  name: string;
  region: string;
  mapId: MapId;
  mode: GameMode;
  maxPlayers?: number;
  fillBots?: boolean;
  password?: string;
}): Room {
  const room: Room = {
    id: opts.id,
    name: opts.name,
    region: opts.region,
    mapId: opts.mapId,
    mode: opts.mode,
    maxPlayers: opts.maxPlayers ?? 10,
    fillBots: opts.fillBots ?? true,
    password: opts.password,
    roundCT: 0,
    roundT: 0,
    roundNumber: 1,
    phase: opts.mode === 'competitive' || opts.mode === 'defusal' ? 'freeze' : 'live',
    phaseEndsAt:
      Date.now() +
      (opts.mode === 'training'
        ? 999_000
        : opts.mode === 'tdm' || opts.mode === 'gungame'
        ? 300_000
        : 20_000),
    bomb: { status: 'none', x: 0, y: 0, z: 0, site: 'A', plantedAt: 0, explodeAt: 0 },
    grenades: [],
    smokes: [],
    players: new Map(),
    clients: new Map(),
    lastTick: Date.now(),
  };
  if (room.fillBots) {
    rebalanceBots(room);
  }
  rooms.set(room.id, room);
  return room;
}

// Seed default fast servers across all 10 maps
createRoom({
  id: 'eu-comp-dust2',
  name: '[EU-Madrid] Competitivo 5v5 · VoxDust II',
  region: 'EU-West',
  mapId: 'dust2',
  mode: 'competitive',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'latam-comp-mirage',
  name: '[LATAM-Sur] Competitivo 5v5 · VoxMirage',
  region: 'LATAM',
  mapId: 'mirage',
  mode: 'competitive',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'eu-comp-train',
  name: '[EU-West] Competitivo 5v5 · Estación Train',
  region: 'EU-West',
  mapId: 'train',
  mode: 'competitive',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'latam-defusal-overpass',
  name: '[LATAM-Sur] Desactivar Bomba · VoxOverpass',
  region: 'LATAM',
  mapId: 'overpass',
  mode: 'defusal',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'eu-defusal-inferno',
  name: '[EU-West] Desactivar Bomba · CuboInferno',
  region: 'EU-West',
  mapId: 'inferno',
  mode: 'defusal',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'na-defusal-vertigo',
  name: '[NA-East] Desactivar Bomba · Rascacielos Vertigo',
  region: 'NA-East',
  mapId: 'vertigo',
  mode: 'defusal',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'latam-defusal-nuke',
  name: '[LATAM-Sur] Desactivar Bomba · Reactor Nuke',
  region: 'LATAM',
  mapId: 'nuke',
  mode: 'defusal',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'na-tdm-warehouse',
  name: '[NA-East] Duelo Rápido · CuboWarehouse',
  region: 'NA-East',
  mapId: 'warehouse',
  mode: 'tdm',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'eu-tdm-iceworld',
  name: '[EU-Madrid] Duelo Glacial · Fy_CuboIce',
  region: 'EU-West',
  mapId: 'iceworld',
  mode: 'tdm',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'latam-tdm-aztec',
  name: '[LATAM-Sur] Duelo de Templo · Ruinas Aztecas',
  region: 'LATAM',
  mapId: 'aztec',
  mode: 'tdm',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'eu-gungame-dust2',
  name: '[EU-West] Carrera de Armamento · Rotación Azar',
  region: 'EU-West',
  mapId: pickRandomMap(),
  mode: 'gungame',
  maxPlayers: 10,
  fillBots: true,
});

createRoom({
  id: 'global-training-arena',
  name: '[Entrenamiento] Campo de Tiro y Práctica Libre',
  region: 'Global',
  mapId: 'dust2',
  mode: 'training',
  maxPlayers: 10,
  fillBots: true,
});

function getSpawnPoint(mapId: MapId, team: Team, idx: number) {
  const map = MAPS[mapId];
  const list = team === 'CT' ? map.spawnsCT : map.spawnsT;
  return list[Math.abs(idx) % list.length];
}

function defaultWeaponsForTeam(team: Team, mode: GameMode): WeaponId[] {
  if (mode === 'gungame') return [GUN_GAME_ORDER[0], 'knife'];
  if (mode === 'tdm' || mode === 'training') {
    return [team === 'CT' ? 'm4a1' : 'ak47', team === 'CT' ? 'usp' : 'glock', 'knife', 'he', 'smoke', 'flash'];
  }
  return [team === 'CT' ? 'usp' : 'glock', 'knife'];
}

function defaultActiveWeapon(team: Team, mode: GameMode): WeaponId {
  if (mode === 'gungame') return GUN_GAME_ORDER[0];
  if (mode === 'tdm' || mode === 'training') return team === 'CT' ? 'm4a1' : 'ak47';
  return team === 'CT' ? 'usp' : 'glock';
}

function syncInventory(room: Room, player: PlayerState) {
  if (player.isBot) return;
  sendTo(room, player.id, {
    type: 'inventory_sync',
    money: player.money,
    armor: player.armor,
    helmet: player.helmet,
    ownedWeapons: player.ownedWeapons,
    activeWeapon: player.activeWeapon,
  });
}

function rebalanceBots(room: Room) {
  const humansCT = [...room.players.values()].filter((p) => !p.isBot && p.team === 'CT').length;
  const humansT = [...room.players.values()].filter((p) => !p.isBot && p.team === 'T').length;
  const targetPerTeam = room.fillBots ? Math.min(4, Math.floor(room.maxPlayers / 2)) : 0;

  for (const [id, p] of room.players) {
    if (!p.isBot) continue;
    const countTeam = [...room.players.values()].filter((x) => x.team === p.team).length;
    if (countTeam > targetPerTeam || !room.fillBots) {
      room.players.delete(id);
    }
  }

  if (!room.fillBots) return;

  const ensureTeamBots = (team: Team, humanCount: number) => {
    const teamTarget = room.mode === 'training' && humanCount === 0 ? 5 : targetPerTeam;
    let current = [...room.players.values()].filter((p) => p.team === team).length;
    let botIdx = 0;
    while (current < teamTarget && botIdx < 5) {
      const botId = `bot_${team}_${botIdx}`;
      if (!room.players.has(botId)) {
        const sp = getSpawnPoint(room.mapId, team, botIdx + humanCount);
        const isCasual = room.mode === 'tdm' || room.mode === 'gungame' || room.mode === 'training';
        const startWeapons: WeaponId[] =
          room.mode === 'gungame'
            ? [GUN_GAME_ORDER[0], 'knife']
            : room.mode === 'tdm' || room.mode === 'training'
            ? [team === 'CT' ? 'm4a1' : 'ak47', team === 'CT' ? 'usp' : 'glock', 'knife']
            : room.roundNumber <= 1
            ? [team === 'CT' ? 'usp' : 'glock', 'knife']
            : [team === 'CT' ? 'mp5' : 'mac10', team === 'CT' ? 'usp' : 'glock', 'knife'];
        room.players.set(botId, {
          id: botId,
          characterId: 'recruit',
          name: (team === 'CT' ? BOT_NAMES_CT : BOT_NAMES_T)[botIdx % 5],
          mmr: 100 + botIdx * 90,
          team,
          isBot: true,
          alive: true,
          hp: 100,
          armor: isCasual ? 15 : 0,
          helmet: false,
          money: isCasual ? 16000 : STARTING_MATCH_MONEY,
          x: sp.x,
          y: sp.y,
          z: sp.z,
          yaw: sp.yaw,
          pitch: 0,
          crouch: false,
          activeWeapon: startWeapons[0],
          ownedWeapons: startWeapons,
          skins: {},
          kills: 0,
          deaths: 0,
          headshots: 0,
          plants: 0,
          defuses: 0,
          gunGameLevel: 0,
          gunGameKillsAtLevel: 0,
          respawnAt: 0,
          speaking: false,
          botTargetIdx: botIdx % MAPS[room.mapId].waypoints.length,
          botLastShot: 0,
          botStrafeDir: botIdx % 2 === 0 ? 1 : -1,
          botStrafeUntil: 0,
          botHasTarget: false,
          botReactionUntil: 0,
        });
        current++;
      }
      botIdx++;
    }
  };

  ensureTeamBots('CT', humansCT);
  ensureTeamBots('T', humansT);
}

function rayIntersectsAABB(
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  minX: number,
  minY: number,
  minZ: number,
  maxX: number,
  maxY: number,
  maxZ: number,
  maxDist: number
): number | null {
  let tmin = 0;
  let tmax = maxDist;

  const checkAxis = (o: number, d: number, min: number, max: number) => {
    if (Math.abs(d) < 1e-6) {
      return o >= min && o <= max;
    }
    let t1 = (min - o) / d;
    let t2 = (max - o) / d;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    return tmin <= tmax;
  };

  if (!checkAxis(ox, dx, minX, maxX)) return null;
  if (!checkAxis(oy, dy, minY, maxY)) return null;
  if (!checkAxis(oz, dz, minZ, maxZ)) return null;
  return tmin >= 0 && tmin <= maxDist ? tmin : null;
}

function rayHitsSmoke(
  smokes: SmokeCloud[],
  ox: number,
  oy: number,
  oz: number,
  dx: number,
  dy: number,
  dz: number,
  maxDist: number
): boolean {
  for (const s of smokes) {
    const cx = s.x - ox;
    const cy = s.y + 1.2 - oy;
    const cz = s.z - oz;
    const tca = cx * dx + cy * dy + cz * dz;
    if (tca < 0 || tca > maxDist) continue;
    const d2 = cx * cx + cy * cy + cz * cz - tca * tca;
    if (d2 <= s.radius * s.radius * 0.72) {
      return true;
    }
  }
  return false;
}

function getWallHitDistance(mapId: MapId, ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, maxDist: number): number {
  const map = MAPS[mapId];
  let best = maxDist;
  for (const b of map.blocks) {
    const t = rayIntersectsAABB(
      ox,
      oy,
      oz,
      dx,
      dy,
      dz,
      b.x - b.w / 2,
      b.y - b.h / 2,
      b.z - b.d / 2,
      b.x + b.w / 2,
      b.y + b.h / 2,
      b.z + b.d / 2,
      best
    );
    if (t !== null && t < best) best = t;
  }
  if (dy < -1e-5 && oy > 0) {
    const tFloor = -oy / dy;
    if (tFloor > 0 && tFloor < best) best = tFloor;
  }
  return best;
}

function resolveCollisionCircle(mapId: MapId, x: number, z: number, radius = 0.55, py = 0): { x: number; z: number } {
  const map = MAPS[mapId];
  let nx = Math.max(map.bounds.minX + radius, Math.min(map.bounds.maxX - radius, x));
  let nz = Math.max(map.bounds.minZ + radius, Math.min(map.bounds.maxZ - radius, z));

  for (const b of map.blocks) {
    const top = b.y + b.h / 2;
    if (top - py <= 0.72 || py + 1.75 <= b.y - b.h / 2) continue;
    const minX = b.x - b.w / 2;
    const maxX = b.x + b.w / 2;
    const minZ = b.z - b.d / 2;
    const maxZ = b.z + b.d / 2;
    const closestX = Math.max(minX, Math.min(nx, maxX));
    const closestZ = Math.max(minZ, Math.min(nz, maxZ));
    const distX = nx - closestX;
    const distZ = nz - closestZ;
    const distSq = distX * distX + distZ * distZ;
    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = radius - dist;
      nx += (distX / dist) * overlap;
      nz += (distZ / dist) * overlap;
    }
  }
  return { x: nx, z: nz };
}

function getFloorHeightAt(mapId: MapId, x: number, z: number, curY = 0): number {
  const map = MAPS[mapId];
  let floorY = 0;
  for (const b of map.blocks) {
    const minX = b.x - b.w / 2;
    const maxX = b.x + b.w / 2;
    const minZ = b.z - b.d / 2;
    const maxZ = b.z + b.d / 2;
    if (x >= minX && x <= maxX && z >= minZ && z <= maxZ) {
      const topY = b.y + b.h / 2;
      if (topY > floorY && topY <= curY + 0.85 && topY <= 12) {
        floorY = topY;
      }
    }
  }
  return floorY;
}

function broadcast(room: Room, payload: unknown, excludeId?: string) {
  const raw = JSON.stringify(payload);
  for (const [cid, ws] of room.clients) {
    if (cid === excludeId) continue;
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(raw);
    }
  }
}

function sendTo(room: Room, clientId: string, payload: unknown) {
  const ws = room.clients.get(clientId);
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function startNewRound(room: Room) {
  const isCasualOrDeathmatch = room.mode === 'tdm' || room.mode === 'gungame' || room.mode === 'training';
  room.roundNumber += 1;
  room.bomb = { status: 'none', x: 0, y: 0, z: 0, site: 'A', plantedAt: 0, explodeAt: 0, defusingBy: undefined, defuseStartedAt: undefined };
  room.grenades = [];
  room.smokes = [];
  room.phase = isCasualOrDeathmatch ? 'live' : 'freeze';
  room.phaseEndsAt = Date.now() + (room.mode === 'training' ? 999_000 : isCasualOrDeathmatch ? 300_000 : 20_000);

  let idxCT = 0;
  let idxT = 0;
  for (const p of room.players.values()) {
    const wasDead = !p.alive;
    const ch = getCharacterById(p.characterId);
    const sp = getSpawnPoint(room.mapId, p.team, p.team === 'CT' ? idxCT++ : idxT++);
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.crouch = false;
    p.hp = 100 + (p.isBot ? 0 : ch.hpBonus);
    p.alive = true;
    p.respawnAt = 0;
    p.botFlashedUntil = 0;
    p.botHasTarget = false;
    p.botReactionUntil = 0;

    if (wasDead || p.ownedWeapons.length === 0) {
      const baseArmor = isCasualOrDeathmatch ? (p.isBot ? 15 : 50) : 0;
      p.armor = p.isBot ? baseArmor : Math.max(baseArmor, ch.armorBonus);
      p.helmet = !p.isBot && isCasualOrDeathmatch;
      p.ownedWeapons = defaultWeaponsForTeam(p.team, room.mode);
      p.activeWeapon = defaultActiveWeapon(p.team, room.mode);
    } else if (!p.isBot && ch.armorBonus > 0 && p.armor < ch.armorBonus) {
      p.armor = ch.armorBonus;
    }

    if (p.isBot) {
      p.botTargetIdx = Math.floor(Math.random() * MAPS[room.mapId].waypoints.length);
      // Fair bot economy matching player economy, lighter armor so shots register clearly
      if (!isCasualOrDeathmatch && room.mode !== 'gungame' && room.roundNumber >= 2) {
        if (p.money >= 3400 && !p.ownedWeapons.some((w) => WEAPONS[w]?.slot === 1)) {
          const rifle: WeaponId = p.team === 'CT' ? 'famas' : 'galil';
          p.money -= WEAPONS[rifle].price;
          p.ownedWeapons = [rifle, ...p.ownedWeapons];
          p.activeWeapon = rifle;
        } else if (p.money >= 1600 && !p.ownedWeapons.some((w) => WEAPONS[w]?.slot === 1)) {
          const smg: WeaponId = p.team === 'CT' ? 'ump45' : 'mac10';
          p.money -= WEAPONS[smg].price;
          p.ownedWeapons = [smg, ...p.ownedWeapons];
          p.activeWeapon = smg;
        }
        p.armor = 0;
        p.helmet = false;
      }
    }
    syncInventory(room, p);
  }
  broadcast(room, { type: 'round_reset', roundNumber: room.roundNumber, phase: room.phase, phaseEndsAt: room.phaseEndsAt });
}

function finishMatch(room: Room, winnerTeam: Team) {
  if (room.phase === 'match_end') return;
  room.phase = 'match_end';
  room.phaseEndsAt = Date.now() + 8_000;

  for (const p of room.players.values()) {
    if (p.isBot) continue;
    const won = p.team === winnerTeam;
    const isComp = room.mode === 'competitive';
    const mmrDelta = isComp ? (won ? 28 + Math.min(10, Math.floor(p.kills / 2)) : -18) : won ? 10 : 4;
    const coinsEarned = (won ? 180 : 90) + p.kills * 12 + p.headshots * 10 + (p.plants + p.defuses) * 35;
    const xpEarned = (won ? 240 : 120) + p.kills * 20;

    sendTo(room, p.id, {
      type: 'match_over',
      winnerTeam,
      won,
      mapId: room.mapId,
      mode: room.mode,
      stats: {
        kills: p.kills,
        deaths: p.deaths,
        headshots: p.headshots,
        plants: p.plants,
        defuses: p.defuses,
        mmrDelta,
        coinsEarned,
        xpEarned,
      },
    });
  }

  setTimeout(() => {
    if (!rooms.has(room.id)) return;
    room.mapId = pickRandomMap(room.mapId);
    const modeLabel =
      room.mode === 'competitive'
        ? 'Competitivo 5v5'
        : room.mode === 'defusal'
        ? 'Desactivar Bomba'
        : room.mode === 'tdm'
        ? 'Duelo por Equipos'
        : 'Carrera de Armamento';
    room.name = `[${room.region}] ${modeLabel} · ${MAPS[room.mapId].name}`;
    room.roundCT = 0;
    room.roundT = 0;
    room.roundNumber = 0;
    for (const p of room.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.headshots = 0;
      p.plants = 0;
      p.defuses = 0;
      p.alive = false;
      p.armor = room.mode === 'tdm' ? 50 : 0;
      p.helmet = room.mode === 'tdm';
      p.money = room.mode === 'defusal' || room.mode === 'competitive' ? STARTING_MATCH_MONEY : 16000;
      p.gunGameLevel = 0;
      p.gunGameKillsAtLevel = 0;
      p.ownedWeapons = defaultWeaponsForTeam(p.team, room.mode);
      p.activeWeapon = defaultActiveWeapon(p.team, room.mode);
    }
    broadcast(room, { type: 'map_changed', mapId: room.mapId, roomName: room.name });
    startNewRound(room);
  }, 8_000);
}

function endRound(room: Room, winnerTeam: Team, reason: string) {
  if (room.phase === 'round_end' || room.phase === 'match_end') return;
  if (winnerTeam === 'CT') room.roundCT += 1;
  else room.roundT += 1;

  for (const p of room.players.values()) {
    const bonus = p.team === winnerTeam ? 3250 : 1900;
    p.money = Math.min(16000, p.money + bonus);
  }

  broadcast(room, {
    type: 'round_end',
    winnerTeam,
    reason,
    roundCT: room.roundCT,
    roundT: room.roundT,
  });

  const roundsToWin = 5;
  if (room.roundCT >= roundsToWin || room.roundT >= roundsToWin) {
    finishMatch(room, room.roundCT >= roundsToWin ? 'CT' : 'T');
    return;
  }

  room.phase = 'round_end';
  room.phaseEndsAt = Date.now() + 4_000;
}

function applyDamage(room: Room, attacker: PlayerState, victim: PlayerState, rawDamage: number, headshot: boolean, weaponId: WeaponId) {
  if (room.phase === 'round_end' || room.phase === 'match_end' || !victim.alive || victim.team === attacker.team) return;

  let dmg = rawDamage;
  if (room.mode === 'training' && attacker.isBot && !victim.isBot) {
    dmg *= 0.3;
  }
  if (headshot && victim.helmet) dmg *= 0.8;
  else if (!headshot && victim.armor > 0) dmg *= 0.72;

  dmg = Math.round(dmg);
  if (victim.armor > 0) {
    victim.armor = Math.max(0, victim.armor - Math.round(dmg * 0.4));
  }
  victim.hp -= dmg;

  if (!attacker.isBot) {
    sendTo(room, attacker.id, {
      type: 'hit_confirm',
      targetId: victim.id,
      damage: dmg,
      headshot,
      killed: victim.hp <= 0,
    });
  }
  if (!victim.isBot) {
    sendTo(room, victim.id, {
      type: 'damaged',
      fromId: attacker.id,
      fromX: attacker.x,
      fromZ: attacker.z,
      damage: dmg,
    });
  }

  if (victim.hp <= 0) {
    victim.hp = 0;
    victim.alive = false;
    victim.deaths += 1;
    attacker.kills += 1;
    if (headshot) attacker.headshots += 1;

    const wDef = WEAPONS[weaponId];
    attacker.money = Math.min(16000, attacker.money + wDef.killReward);

    if (!attacker.isBot) {
      const attackerChar = getCharacterById(attacker.characterId);
      if (attackerChar.killHeal > 0) {
        attacker.hp = Math.min(100 + attackerChar.hpBonus, attacker.hp + attackerChar.killHeal);
      }
    }

    if (room.mode === 'tdm' || room.mode === 'gungame' || room.mode === 'training') {
      victim.respawnAt = Date.now() + (room.mode === 'training' ? 1200 : 2500);
      if (room.mode === 'training') {
        if (!attacker.isBot) {
          attacker.money = 16000;
          attacker.hp = Math.min(100 + getCharacterById(attacker.characterId).hpBonus, attacker.hp + 35);
          if (attacker.team === 'CT') room.roundCT += 1;
          else room.roundT += 1;
        }
      } else if (room.mode === 'tdm') {
        if (attacker.team === 'CT') room.roundCT += 1;
        else room.roundT += 1;
        if (room.roundCT >= 25 || room.roundT >= 25) {
          finishMatch(room, attacker.team);
        }
      } else if (room.mode === 'gungame') {
        attacker.gunGameKillsAtLevel += 1;
        const needed = attacker.gunGameLevel === GUN_GAME_ORDER.length - 1 ? 1 : 2;
        if (attacker.gunGameKillsAtLevel >= needed) {
          attacker.gunGameKillsAtLevel = 0;
          attacker.gunGameLevel += 1;
          if (attacker.gunGameLevel >= GUN_GAME_ORDER.length) {
            finishMatch(room, attacker.team);
          } else {
            const nextW = GUN_GAME_ORDER[attacker.gunGameLevel];
            attacker.ownedWeapons = [nextW, 'knife'];
            attacker.activeWeapon = nextW;
            syncInventory(room, attacker);
          }
        }
      }
    }

    broadcast(room, {
      type: 'killfeed',
      attackerId: attacker.id,
      attackerName: attacker.name,
      attackerTag: attacker.clanTag || undefined,
      attackerTeam: attacker.team,
      attackerIsCreator: Boolean(attacker.isCreator),
      victimId: victim.id,
      victimName: victim.name,
      victimTag: victim.clanTag || undefined,
      victimTeam: victim.team,
      victimIsCreator: Boolean(victim.isCreator),
      weaponId,
      headshot,
    });

    if (room.mode === 'defusal' || room.mode === 'competitive') {
      const aliveCT = [...room.players.values()].filter((p) => p.team === 'CT' && p.alive).length;
      const aliveT = [...room.players.values()].filter((p) => p.team === 'T' && p.alive).length;
      if (aliveCT === 0) {
        endRound(room, 'T', 'Todos los Antiterroristas eliminados');
      } else if (aliveT === 0 && room.bomb.status !== 'planted') {
        endRound(room, 'CT', 'Todos los Terroristas eliminados');
      }
    }
  }
}

function handleSingleRayShot(
  room: Room,
  shooter: PlayerState,
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  weaponId: WeaponId,
  clientHit?: { targetId: string; headshot: boolean }
) {
  const w = WEAPONS[weaponId];
  const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const dz = dir.z / len;

  const wallDist = getWallHitDistance(room.mapId, origin.x, origin.y, origin.z, dx, dy, dz, w.range);

  let bestPlayer: PlayerState | null = null;
  let bestDist = wallDist;
  let bestHeadshot = false;

  for (const target of room.players.values()) {
    if (target.id === shooter.id || !target.alive || target.team === shooter.team) continue;

    const headMinY = target.crouch ? target.y + 0.95 : target.y + 1.32;
    const headMaxY = target.crouch ? target.y + 1.48 : target.y + 1.9;
    const bodyMinY = target.y - 0.1;
    const bodyMaxY = headMinY;

    const tHead = rayIntersectsAABB(
      origin.x,
      origin.y,
      origin.z,
      dx,
      dy,
      dz,
      target.x - 0.38,
      headMinY,
      target.z - 0.38,
      target.x + 0.38,
      headMaxY,
      target.z + 0.38,
      bestDist
    );

    if (tHead !== null && tHead < bestDist) {
      bestDist = tHead;
      bestPlayer = target;
      bestHeadshot = true;
      continue;
    }

    const tBody = rayIntersectsAABB(
      origin.x,
      origin.y,
      origin.z,
      dx,
      dy,
      dz,
      target.x - 0.52,
      bodyMinY,
      target.z - 0.52,
      target.x + 0.52,
      bodyMaxY,
      target.z + 0.52,
      bestDist
    );

    if (tBody !== null && tBody < bestDist) {
      bestDist = tBody;
      bestPlayer = target;
      bestHeadshot = false;
    }
  }

  // Lag-compensated client-hit verification (prevents missed shots on moving bots/peers due to visual lerp)
  if (!bestPlayer && !shooter.isBot && clientHit && clientHit.targetId) {
    const target = room.players.get(clientHit.targetId);
    if (target && target.id !== shooter.id && target.alive && target.team !== shooter.team) {
      const targetCenterY = target.y + (clientHit.headshot ? (target.crouch ? 1.15 : 1.56) : target.crouch ? 0.65 : 1.0);
      const tx = target.x - origin.x;
      const ty = targetCenterY - origin.y;
      const tz = target.z - origin.z;
      const targetDist = Math.hypot(tx, ty, tz) || 0.001;
      if (targetDist <= w.range + 2.5) {
        const wallTowardTarget = getWallHitDistance(
          room.mapId,
          origin.x,
          origin.y,
          origin.z,
          tx / targetDist,
          ty / targetDist,
          tz / targetDist,
          targetDist
        );
        if (wallTowardTarget >= targetDist - 0.9) {
          bestPlayer = target;
          bestDist = targetDist;
          bestHeadshot = Boolean(clientHit.headshot);
        }
      }
    }
  }

  broadcast(
    room,
    {
      type: 'shot_fx',
      shooterId: shooter.id,
      weaponId,
      ox: origin.x,
      oy: origin.y,
      oz: origin.z,
      hx: origin.x + dx * bestDist,
      hy: origin.y + dy * bestDist,
      hz: origin.z + dz * bestDist,
      hitPlayer: Boolean(bestPlayer),
    },
    shooter.isBot ? undefined : shooter.id
  );

  if (bestPlayer) {
    const dmg = bestHeadshot ? w.damage * w.headshotMult : w.damage;
    applyDamage(room, shooter, bestPlayer, dmg, bestHeadshot, weaponId);
  }
}

function handleShoot(
  room: Room,
  shooter: PlayerState,
  origin: { x: number; y: number; z: number },
  dir: { x: number; y: number; z: number },
  weaponId: WeaponId,
  clientHit?: { targetId: string; headshot: boolean }
) {
  if (!shooter.alive || room.phase === 'freeze' || room.phase === 'round_end' || room.phase === 'match_end') return;
  const w = WEAPONS[weaponId];
  if (!w || weaponId === 'gloves' || w.slot === 4) return;
  if (
    !Number.isFinite(origin.x) ||
    !Number.isFinite(origin.y) ||
    !Number.isFinite(origin.z) ||
    !Number.isFinite(dir.x) ||
    !Number.isFinite(dir.y) ||
    !Number.isFinite(dir.z)
  ) {
    return;
  }

  const pellets = w.pellets ?? 1;
  if (pellets === 1) {
    handleSingleRayShot(room, shooter, origin, dir, weaponId, clientHit);
  } else {
    for (let i = 0; i < pellets; i++) {
      handleSingleRayShot(
        room,
        shooter,
        origin,
        {
          x: dir.x + (Math.random() - 0.5) * w.spread,
          y: dir.y + (Math.random() - 0.5) * w.spread,
          z: dir.z + (Math.random() - 0.5) * w.spread,
        },
        weaponId,
        i === 0 ? clientHit : undefined
      );
    }
  }
}

function tickRoom(room: Room, now: number) {
  const dt = Math.min(0.1, (now - room.lastTick) / 1000);
  room.lastTick = now;

  // Expire smoke clouds
  room.smokes = room.smokes.filter((s) => now < s.expiresAt);

  if (room.phase === 'freeze' && now >= room.phaseEndsAt) {
    room.phase = 'live';
    room.phaseEndsAt = now + 115_000;
    broadcast(room, { type: 'phase_change', phase: 'live', phaseEndsAt: room.phaseEndsAt });
  } else if (room.phase === 'live' && now >= room.phaseEndsAt) {
    if (room.mode === 'training') {
      room.phaseEndsAt = now + 999_000;
    } else if (room.mode === 'tdm' || room.mode === 'gungame') {
      finishMatch(room, room.roundCT >= room.roundT ? 'CT' : 'T');
    } else if (room.bomb.status !== 'planted') {
      endRound(room, 'CT', 'Tiempo agotado');
    }
  } else if (room.phase === 'round_end' && now >= room.phaseEndsAt) {
    startNewRound(room);
  }

  if (room.bomb.status === 'planted' && now >= room.bomb.explodeAt) {
    room.bomb.status = 'exploded';
    broadcast(room, { type: 'bomb_exploded', x: room.bomb.x, y: room.bomb.y, z: room.bomb.z });
    for (const p of room.players.values()) {
      if (!p.alive) continue;
      const dist = Math.hypot(p.x - room.bomb.x, p.z - room.bomb.z);
      if (dist < 14) {
        p.hp = 0;
        p.alive = false;
        p.deaths += 1;
      }
    }
    endRound(room, 'T', 'Bomba C4 detonada');
  }

  if (room.bomb.status === 'planted' && room.bomb.defusingBy && room.bomb.defuseStartedAt) {
    const defuser = room.players.get(room.bomb.defusingBy);
    if (!defuser || !defuser.alive || Math.hypot(defuser.x - room.bomb.x, defuser.z - room.bomb.z) > 3.2) {
      room.bomb.defusingBy = undefined;
      room.bomb.defuseStartedAt = undefined;
    } else if (now - room.bomb.defuseStartedAt >= 4000) {
      room.bomb.status = 'defused';
      defuser.defuses += 1;
      broadcast(room, { type: 'bomb_defused', by: defuser.name });
      endRound(room, 'CT', 'Bomba C4 desactivada');
    }
  }

  if (room.mode === 'tdm' || room.mode === 'gungame' || room.mode === 'training') {
    for (const p of room.players.values()) {
      if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) {
        const ch = getCharacterById(p.characterId);
        const sp = getSpawnPoint(room.mapId, p.team, Math.floor(Math.random() * 5));
        p.x = sp.x;
        p.y = sp.y;
        p.z = sp.z;
        p.yaw = sp.yaw;
        p.pitch = 0;
        p.crouch = false;
        p.hp = 100 + (p.isBot ? 0 : ch.hpBonus);
        p.armor = room.mode === 'training' && p.isBot ? 0 : p.isBot ? 15 : Math.max(50, ch.armorBonus);
        p.helmet = !p.isBot && (room.mode === 'tdm' || room.mode === 'training');
        p.alive = true;
        p.respawnAt = 0;
        if (!p.isBot && room.mode === 'training') {
          p.money = 16000;
          syncInventory(room, p);
        }
      }
    }
  }

  // Grenade physics & detonations (HE, Smoke, Flash)
  for (let i = room.grenades.length - 1; i >= 0; i--) {
    const g = room.grenades[i];
    g.vy -= 18 * dt;
    g.x += g.vx * dt;
    g.y += g.vy * dt;
    g.z += g.vz * dt;
    if (g.y < 0.2) {
      g.y = 0.2;
      g.vy *= -0.45;
      g.vx *= 0.65;
      g.vz *= 0.65;
    }
    const resolved = resolveCollisionCircle(room.mapId, g.x, g.z, 0.25);
    if (resolved.x !== g.x) g.vx *= -0.5;
    if (resolved.z !== g.z) g.vz *= -0.5;
    g.x = resolved.x;
    g.z = resolved.z;

    if (now >= g.explodeAt) {
      if (g.kind === 'he') {
        broadcast(room, { type: 'explosion', x: g.x, y: g.y, z: g.z });
        const owner = room.players.get(g.ownerId);
        for (const target of room.players.values()) {
          if (!target.alive) continue;
          const dist = Math.hypot(target.x - g.x, target.y + 0.9 - g.y, target.z - g.z);
          if (dist < 7.8 && owner && target.team !== owner.team) {
            const dmg = Math.round(90 * (1 - dist / 7.8));
            applyDamage(room, owner, target, dmg, false, 'he');
          }
        }
      } else if (g.kind === 'smoke') {
        const smoke: SmokeCloud = {
          id: `smk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x: g.x,
          y: Math.max(0.2, g.y),
          z: g.z,
          radius: 4.8,
          expiresAt: now + 14_000,
        };
        room.smokes.push(smoke);
        broadcast(room, { type: 'smoke_detonate', ...smoke });
      } else if (g.kind === 'flash') {
        broadcast(room, { type: 'flash_detonate', x: g.x, y: g.y, z: g.z });
        // Flash bots in range with LOS
        for (const target of room.players.values()) {
          if (!target.isBot || !target.alive) continue;
          const dx = g.x - target.x;
          const dy = g.y - (target.y + 1.5);
          const dz = g.z - target.z;
          const dist = Math.hypot(dx, dy, dz) || 1;
          if (dist < 18) {
            const wallD = getWallHitDistance(room.mapId, target.x, target.y + 1.5, target.z, dx / dist, dy / dist, dz / dist, dist);
            if (wallD >= dist - 0.5) {
              target.botFlashedUntil = now + 3200;
            }
          }
        }
      }
      room.grenades.splice(i, 1);
    }
  }

  // Bot AI update
  if (room.clients.size > 0 && room.phase === 'live') {
    const map = MAPS[room.mapId];
    for (const bot of room.players.values()) {
      if (!bot.isBot || !bot.alive) continue;
      if (bot.botFlashedUntil && now < bot.botFlashedUntil) continue; // Blinded by flashbang!

      let visibleEnemy: PlayerState | null = null;
      let nearestDist = 30;
      for (const other of room.players.values()) {
        if (other.team === bot.team || !other.alive) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < nearestDist) {
          const dx = other.x - bot.x;
          const dy = other.y + 1.35 - (bot.y + 1.55);
          const dz = other.z - bot.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          const wallD = getWallHitDistance(room.mapId, bot.x, bot.y + 1.55, bot.z, dx / len, dy / len, dz / len, len);
          const blockedBySmoke = rayHitsSmoke(room.smokes, bot.x, bot.y + 1.55, bot.z, dx / len, dy / len, dz / len, len);
          if (wallD >= len - 0.6 && !blockedBySmoke) {
            nearestDist = d;
            visibleEnemy = other;
          }
        }
      }

      if (visibleEnemy) {
        if (!bot.botHasTarget) {
          bot.botHasTarget = true;
          bot.botReactionUntil = now + 750 + Math.random() * 600;
        }

        const dx = visibleEnemy.x - bot.x;
        const dz = visibleEnemy.z - bot.z;
        const dy = visibleEnemy.y + 1.0 - (bot.y + 1.55);
        bot.yaw = Math.atan2(-dx, -dz);
        bot.pitch = Math.atan2(dy, Math.hypot(dx, dz));

        if (!bot.botStrafeUntil || now > bot.botStrafeUntil) {
          bot.botStrafeDir = Math.random() > 0.5 ? 1 : -1;
          bot.botStrafeUntil = now + 900 + Math.random() * 900;
        }
        const strafeSpeed = 2.2 * dt * (bot.botStrafeDir ?? 1);
        const nx = bot.x + Math.cos(bot.yaw) * strafeSpeed;
        const nz = bot.z - Math.sin(bot.yaw) * strafeSpeed;
        const col = resolveCollisionCircle(room.mapId, nx, nz, 0.55, bot.y);
        bot.x = col.x;
        bot.z = col.z;
        bot.y = getFloorHeightAt(room.mapId, bot.x, bot.z, bot.y);

        const wId = bot.activeWeapon;
        const baseCooldown = Math.max(0.65, WEAPONS[wId].fireRate * 5.2) * 1000;
        const fireCooldown = room.mode === 'training' ? baseCooldown * 2.1 : baseCooldown;
        if (now >= (bot.botReactionUntil || 0) && (!bot.botLastShot || now - bot.botLastShot > fireCooldown)) {
          bot.botLastShot = now + Math.random() * 180;
          const spread = room.mode === 'training' ? 0.42 : 0.22;
          const len = Math.hypot(dx, dy, dz) || 1;
          handleShoot(
            room,
            bot,
            { x: bot.x, y: bot.y + 1.55, z: bot.z },
            {
              x: dx / len + (Math.random() - 0.5) * spread,
              y: dy / len + (Math.random() - 0.5) * spread,
              z: dz / len + (Math.random() - 0.5) * spread,
            },
            wId
          );
        }
      } else {
        bot.botHasTarget = false;
        let goal = map.waypoints[bot.botTargetIdx ?? 0];
        if ((room.mode === 'defusal' || room.mode === 'competitive') && room.bomb.status === 'planted' && bot.team === 'CT') {
          goal = { x: room.bomb.x, z: room.bomb.z };
        }
        const dx = goal.x - bot.x;
        const dz = goal.z - bot.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 1.8) {
          bot.botTargetIdx = Math.floor(Math.random() * map.waypoints.length);
        } else {
          const speed = 4.6 * dt;
          bot.yaw = Math.atan2(-dx, -dz);
          bot.pitch = 0;
          const nx = bot.x + (dx / dist) * speed;
          const nz = bot.z + (dz / dist) * speed;
          const col = resolveCollisionCircle(room.mapId, nx, nz, 0.55, bot.y);
          if (Math.hypot(col.x - bot.x, col.z - bot.z) < speed * 0.25) {
            bot.botTargetIdx = Math.floor(Math.random() * map.waypoints.length);
          }
          bot.x = col.x;
          bot.z = col.z;
          bot.y = getFloorHeightAt(room.mapId, bot.x, bot.z, bot.y);
        }
      }
    }
  }

  if (room.clients.size > 0) {
    broadcast(room, {
      type: 'state',
      serverTime: now,
      phase: room.phase,
      phaseEndsAt: room.phaseEndsAt,
      roundCT: room.roundCT,
      roundT: room.roundT,
      roundNumber: room.roundNumber,
      bomb: room.bomb,
      grenades: room.grenades.map((g) => ({ id: g.id, kind: g.kind, x: g.x, y: g.y, z: g.z })),
      smokes: room.smokes,
      players: [...room.players.values()].map((p) => ({
        id: p.id,
        numericUid: p.numericUid,
        characterId: p.characterId,
        name: p.name,
        clanTag: p.clanTag,
        mmr: p.mmr,
        team: p.team,
        isBot: p.isBot,
        isCreator: Boolean(p.isCreator),
        alive: p.alive,
        hp: p.hp,
        armor: p.armor,
        helmet: p.helmet,
        money: p.money,
        x: Number(p.x.toFixed(3)),
        y: Number(p.y.toFixed(3)),
        z: Number(p.z.toFixed(3)),
        yaw: Number(p.yaw.toFixed(3)),
        pitch: Number(p.pitch.toFixed(3)),
        crouch: p.crouch,
        activeWeapon: p.activeWeapon,
        ownedWeapons: p.ownedWeapons,
        skins: p.skins,
        kills: p.kills,
        deaths: p.deaths,
        headshots: p.headshots,
        gunGameLevel: p.gunGameLevel,
        speaking: p.speaking,
      })),
    });
  }
}

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    tickRoom(room, now);
  }
}, 50);

async function startServer() {
  const app = express();
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });
  app.use(express.json());

  app.get('/api/servers', (_req, res) => {
    const list: ServerRoomSummary[] = [...rooms.values()].map((r) => ({
      id: r.id,
      name: r.name,
      region: r.region,
      mapId: r.mapId,
      mode: r.mode,
      playerCount: [...r.players.values()].filter((p) => !p.isBot).length,
      maxPlayers: r.maxPlayers,
      fillBots: r.fillBots,
      hasPassword: Boolean(r.password),
      roundCT: r.roundCT,
      roundT: r.roundT,
    }));
    res.json({ servers: list });
  });

  app.get('/api/servers/:id', (req, res) => {
    const rawId = String(req.params.id || '').trim().toLowerCase();
    if (!rawId) {
      res.status(400).json({ error: 'ID de sala requerido' });
      return;
    }
    const found =
      rooms.get(rawId) ||
      [...rooms.values()].find(
        (r) =>
          r.id.toLowerCase() === rawId ||
          r.id.toLowerCase().endsWith(rawId) ||
          r.name.toLowerCase().includes(rawId)
      );
    if (!found) {
      res.status(404).json({ error: 'No se encontró ninguna sala con ese ID o nombre.' });
      return;
    }
    res.json({
      server: {
        id: found.id,
        name: found.name,
        region: found.region,
        mapId: found.mapId,
        mode: found.mode,
        playerCount: [...found.players.values()].filter((p) => !p.isBot).length,
        maxPlayers: found.maxPlayers,
        fillBots: found.fillBots,
        hasPassword: Boolean(found.password),
        roundCT: found.roundCT,
        roundT: found.roundT,
      },
    });
  });

  app.post('/api/servers/join', (req, res) => {
    const rawQuery = String(req.body?.query || req.body?.roomIdOrName || '').trim().toLowerCase();
    const rawPass = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    if (!rawQuery) {
      res.status(400).json({ error: 'Ingresa el ID o nombre de la sala.' });
      return;
    }
    const found =
      rooms.get(rawQuery) ||
      [...rooms.values()].find(
        (r) =>
          r.id.toLowerCase() === rawQuery ||
          r.id.toLowerCase().endsWith(rawQuery) ||
          r.name.toLowerCase().includes(rawQuery)
      );
    if (!found) {
      res.status(404).json({ error: 'Sala no encontrada. Verifica el ID o nombre exacto.' });
      return;
    }
    const humanCount = [...found.players.values()].filter((p) => !p.isBot).length;
    if (humanCount >= found.maxPlayers) {
      res.status(400).json({ error: 'La sala está llena.' });
      return;
    }
    if (found.password && rawPass !== found.password) {
      res.status(401).json({
        error: rawPass ? 'Contraseña incorrecta.' : 'Esta sala requiere contraseña.',
        requiresPassword: true,
      });
      return;
    }
    res.json({
      server: {
        id: found.id,
        name: found.name,
        region: found.region,
        mapId: found.mapId,
        mode: found.mode,
        playerCount: humanCount,
        maxPlayers: found.maxPlayers,
        fillBots: found.fillBots,
        hasPassword: Boolean(found.password),
        roundCT: found.roundCT,
        roundT: found.roundT,
      },
      password: found.password ? rawPass : '',
    });
  });

  app.get('/api/online-players', (_req, res) => {
    const players: Array<{
      uid: string;
      numericUid?: number;
      name: string;
      roomId: string;
      roomName: string;
      hasPassword: boolean;
    }> = [];
    for (const room of rooms.values()) {
      for (const p of room.players.values()) {
        if (p.isBot) continue;
        players.push({
          uid: p.uid || p.id,
          numericUid: p.numericUid,
          name: p.name,
          roomId: room.id,
          roomName: room.name,
          hasPassword: Boolean(room.password),
        });
      }
    }
    res.json({ players });
  });

  app.post('/api/quickplay', (req, res) => {
    const reqMode = req.body?.mode;
    const validMode: GameMode = ['defusal', 'tdm', 'gungame', 'competitive', 'training'].includes(reqMode)
      ? reqMode
      : 'competitive';

    const candidates = [...rooms.values()].filter(
      (r) => r.mode === validMode && !r.password
    );
    const emptyCandidates = candidates.filter(
      (r) => [...r.players.values()].filter((p) => !p.isBot).length === 0
    );

    const modeTitle =
      validMode === 'competitive'
        ? 'Competitivo 5v5'
        : validMode === 'defusal'
        ? 'Desactivar Bomba'
        : validMode === 'tdm'
        ? 'Duelo por Equipos'
        : validMode === 'training'
        ? 'Entrenamiento Libre'
        : 'Carrera de Armamento';

    let chosen: Room | undefined;
    if (emptyCandidates.length > 0) {
      chosen = emptyCandidates[Math.floor(Math.random() * emptyCandidates.length)];
      chosen.mapId = pickRandomMap(chosen.mapId);
      chosen.name = `[${chosen.region}] ${modeTitle} · ${MAPS[chosen.mapId].name}`;
      chosen.roundCT = 0;
      chosen.roundT = 0;
      chosen.roundNumber = 1;
      chosen.bomb = { status: 'none', x: 0, y: 0, z: 0, site: 'A', plantedAt: 0, explodeAt: 0 };
      chosen.grenades = [];
      chosen.smokes = [];
      chosen.players.clear();
      rebalanceBots(chosen);
    } else if (candidates.length > 0) {
      const openRoom = candidates.find(
        (r) => [...r.players.values()].filter((p) => !p.isBot).length < r.maxPlayers
      );
      if (openRoom) {
        chosen = openRoom;
      }
    }

    if (!chosen) {
      const nextMap = pickRandomMap();
      chosen = createRoom({
        id: `auto_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        name: `[Auto-Azar] ${modeTitle} · ${MAPS[nextMap].name}`,
        region: 'Auto',
        mapId: nextMap,
        mode: validMode,
        maxPlayers: 10,
        fillBots: true,
      });
    }

    res.json({
      server: {
        id: chosen.id,
        name: chosen.name,
        region: chosen.region,
        mapId: chosen.mapId,
        mode: chosen.mode,
        playerCount: [...chosen.players.values()].filter((p) => !p.isBot).length,
        maxPlayers: chosen.maxPlayers,
        fillBots: chosen.fillBots,
        hasPassword: Boolean(chosen.password),
        roundCT: chosen.roundCT,
        roundT: chosen.roundT,
      },
    });
  });

  app.post('/api/servers', (req, res) => {
    const { name, mapId, mode, fillBots, password, region } = req.body ?? {};
    if (!name || typeof name !== 'string') {
      res.status(400).json({ error: 'Datos de sala inválidos' });
      return;
    }
    const resolvedMapId: MapId =
      mapId === 'random' || !mapId || !MAPS[mapId as MapId]
        ? pickRandomMap()
        : (mapId as MapId);
    let id = `sala-${Math.floor(1000 + Math.random() * 9000)}`;
    while (rooms.has(id)) {
      id = `sala-${Math.floor(1000 + Math.random() * 9000)}`;
    }
    const validMode: GameMode = ['defusal', 'tdm', 'gungame', 'competitive', 'training'].includes(mode) ? mode : 'defusal';
    const room = createRoom({
      id,
      name: name.slice(0, 38),
      region: typeof region === 'string' ? region.slice(0, 16) : 'Custom',
      mapId: resolvedMapId,
      mode: validMode,
      maxPlayers: 10,
      fillBots: Boolean(fillBots),
      password: typeof password === 'string' && password.trim() ? password.trim().slice(0, 20) : undefined,
    });
    res.json({
      server: {
        id: room.id,
        name: room.name,
        region: room.region,
        mapId: room.mapId,
        mode: room.mode,
        playerCount: 0,
        maxPlayers: room.maxPlayers,
        fillBots: room.fillBots,
        hasPassword: Boolean(room.password),
        roundCT: room.roundCT,
        roundT: room.roundT,
      },
    });
  });

  app.post('/api/creator/action', async (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    const verified = await verifyFirebaseIdToken(token);
    if (!verified || !verified.isCreator) {
      res.status(403).json({ error: 'Acceso restringido al Creador verificado' });
      return;
    }

    const { action, targetId, targetName, reason, message, mapId } = req.body ?? {};
    if (action === 'list_online') {
      const online: Array<{
        id: string;
        numericUid?: number;
        name: string;
        team: Team;
        roomId: string;
        roomName: string;
        isCreator: boolean;
      }> = [];
      for (const room of rooms.values()) {
        for (const p of room.players.values()) {
          if (p.isBot) continue;
          online.push({
            id: p.uid || p.id,
            numericUid: p.numericUid,
            name: p.name,
            team: p.team,
            roomId: room.id,
            roomName: room.name,
            isCreator: Boolean(p.isCreator),
          });
        }
      }
      res.json({ online });
      return;
    }

    if (action === 'list_bans') {
      const bans = [...bannedUsers.entries()].map(([uid, info]) => ({
        uid,
        username: info.name,
        reason: info.reason,
      }));
      res.json({ bans });
      return;
    }

    if (action === 'ban' && typeof targetId === 'string' && targetId.trim()) {
      const cleanId = targetId.trim();
      const cleanReason =
        typeof reason === 'string' && reason.trim()
          ? reason.trim().slice(0, 180)
          : 'Baneado por el Creador';
      bannedUsers.set(cleanId, {
        name: typeof targetName === 'string' ? targetName.slice(0, 24) : 'Operador',
        reason: cleanReason,
      });
      savePersistentBans();

      for (const room of rooms.values()) {
        for (const [pid, p] of [...room.players.entries()]) {
          if (!p.isBot && !p.isCreator && (pid === cleanId || p.uid === cleanId)) {
            const clientWs = room.clients.get(pid);
            if (clientWs && clientWs.readyState === WebSocket.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: `Has sido baneado por el Creador. Motivo: ${cleanReason}`,
                })
              );
              clientWs.close();
            }
            room.players.delete(pid);
            room.clients.delete(pid);
            broadcast(room, { type: 'peer_left', peerId: pid });
            rebalanceBots(room);
          }
        }
      }
      res.json({ ok: true });
      return;
    }

    if (action === 'unban' && typeof targetId === 'string' && targetId.trim()) {
      bannedUsers.delete(targetId.trim());
      savePersistentBans();
      res.json({ ok: true });
      return;
    }

    if (action === 'assign_tag' && typeof targetId === 'string' && typeof req.body.tag === 'string') {
      const cleanId = targetId.trim();
      const cleanTag = req.body.tag.trim().slice(0, 8);
      for (const room of rooms.values()) {
        let changed = false;
        for (const p of room.players.values()) {
          if (p.id === cleanId || p.uid === cleanId) {
            p.clanTag = cleanTag;
            changed = true;
          }
        }
        if (changed) {
          broadcast(room, {
            type: 'player_tag_updated',
            targetId: cleanId,
            tag: cleanTag,
          });
        }
      }
      res.json({ ok: true });
      return;
    }

    if (action === 'announce' && typeof message === 'string' && message.trim()) {
      const text = message.trim().slice(0, 160);
      for (const room of rooms.values()) {
        if (room.clients.size > 0) {
          broadcast(room, { type: 'creator_announcement', text, by: 'Creador' });
        }
      }
      res.json({ ok: true });
      return;
    }

    if (action === 'change_map' && typeof mapId === 'string' && MAPS[mapId as MapId]) {
      const targetMap = mapId as MapId;
      const activeRooms = [...rooms.values()].filter((r) => r.clients.size > 0);
      const targetRooms = activeRooms.length > 0 ? activeRooms : [...rooms.values()].slice(0, 4);
      for (const room of targetRooms) {
        room.mapId = targetMap;
        const modeLabel =
          room.mode === 'competitive'
            ? 'Competitivo 5v5'
            : room.mode === 'defusal'
            ? 'Desactivar Bomba'
            : room.mode === 'tdm'
            ? 'Duelo por Equipos'
            : room.mode === 'training'
            ? 'Entrenamiento Libre'
            : 'Carrera de Armamento';
        room.name = `[${room.region}] ${modeLabel} · ${MAPS[targetMap].name}`;
        room.roundCT = 0;
        room.roundT = 0;
        room.roundNumber = 0;
        for (const p of room.players.values()) {
          p.alive = false;
          p.armor = room.mode === 'tdm' ? 50 : 0;
          p.helmet = room.mode === 'tdm';
          p.gunGameLevel = 0;
          p.gunGameKillsAtLevel = 0;
          p.money =
            room.mode === 'defusal' || room.mode === 'competitive'
              ? STARTING_MATCH_MONEY
              : 16000;
          p.ownedWeapons = defaultWeaponsForTeam(p.team, room.mode);
          p.activeWeapon = defaultActiveWeapon(p.team, room.mode);
        }
        broadcast(room, { type: 'map_changed', mapId: room.mapId, roomName: room.name });
        startNewRound(room);
      }
      res.json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Acción de creador no válida' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentRoom: Room | null = null;
    let clientId = '';

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', t: msg.t }));
        return;
      }

      if (msg.type === 'join') {
        void (async () => {
          const roomId = String(msg.roomId || '');
          const room = rooms.get(roomId);
          if (!room) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'error', message: 'Servidor no encontrado' }));
            }
            return;
          }
          if (room.password && String(msg.password || '') !== room.password) {
            if (ws.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: 'error', message: 'Contraseña incorrecta' }));
            }
            return;
          }

          const verified =
            typeof msg.idToken === 'string' && msg.idToken
              ? await verifyFirebaseIdToken(msg.idToken)
              : null;
          if (ws.readyState !== WebSocket.OPEN) return;

          const effectiveUid = verified?.uid;
          const requestedPlayerId = String(msg.playerId || '');
          const banRecord =
            (effectiveUid ? bannedUsers.get(effectiveUid) : undefined) ||
            (requestedPlayerId ? bannedUsers.get(requestedPlayerId) : undefined);

          if (banRecord && !verified?.isCreator) {
            ws.send(
              JSON.stringify({
                type: 'error',
                message: `Tu cuenta está baneada de los servidores. Motivo: ${banRecord.reason}`,
              })
            );
            return;
          }

          const humanCount = [...room.players.values()].filter((p) => !p.isBot).length;
          if (humanCount >= room.maxPlayers) {
            ws.send(JSON.stringify({ type: 'error', message: 'La sala está llena' }));
            return;
          }

          if (currentRoom && clientId) {
            currentRoom.players.delete(clientId);
            currentRoom.clients.delete(clientId);
            rebalanceBots(currentRoom);
          }

          clientId = effectiveUid || requestedPlayerId || `p_${Math.random().toString(36).slice(2, 9)}`;
          currentRoom = room;

          const ctCount = [...room.players.values()].filter((p) => !p.isBot && p.team === 'CT').length;
          const tCount = [...room.players.values()].filter((p) => !p.isBot && p.team === 'T').length;
          const requestedTeam =
            msg.team === 'CT' || msg.team === 'T' ? (msg.team as Team) : ctCount <= tCount ? 'CT' : 'T';
          const sp = getSpawnPoint(room.mapId, requestedTeam, ctCount + tCount);

          const ch = getCharacterById(typeof msg.characterId === 'string' ? msg.characterId : 'recruit');
          const parsedMmr = Number(msg.mmr);
          const resolvedMmr = Number.isFinite(parsedMmr) ? Math.max(0, Math.min(10000, Math.round(parsedMmr))) : 0;
          const parsedNumericUid = Number(msg.numericUid);
          const baseArmor = room.mode === 'tdm' || room.mode === 'training' ? 50 : 0;

          const player: PlayerState = {
            id: clientId,
            uid: effectiveUid,
            numericUid: verified?.isCreator ? 1 : Number.isFinite(parsedNumericUid) ? parsedNumericUid : undefined,
            characterId: ch.id,
            name: String(msg.name || 'Operador').slice(0, 20),
            clanTag: typeof msg.clanTag === 'string' && msg.clanTag ? msg.clanTag.slice(0, 8) : undefined,
            mmr: resolvedMmr,
            team: requestedTeam,
            isBot: false,
            isCreator: Boolean(verified?.isCreator),
            alive: true,
            hp: 100 + ch.hpBonus,
            armor: Math.max(baseArmor, ch.armorBonus),
            helmet: room.mode === 'tdm' || room.mode === 'training',
            money: room.mode === 'defusal' || room.mode === 'competitive' ? STARTING_MATCH_MONEY : 16000,
            x: sp.x,
            y: sp.y,
            z: sp.z,
            yaw: sp.yaw,
            pitch: 0,
            crouch: false,
            activeWeapon: defaultActiveWeapon(requestedTeam, room.mode),
            ownedWeapons: defaultWeaponsForTeam(requestedTeam, room.mode),
            skins: typeof msg.skins === 'object' && msg.skins ? (msg.skins as Record<string, string>) : {},
            kills: 0,
            deaths: 0,
            headshots: 0,
            plants: 0,
            defuses: 0,
            gunGameLevel: 0,
            gunGameKillsAtLevel: 0,
            respawnAt: 0,
            speaking: false,
          };

          room.clients.set(clientId, ws);
          room.players.set(clientId, player);
          rebalanceBots(room);

          // If first human joins a fresh round in competitive/defusal, reset into full 20s buy freeze phase
          if (
            humanCount === 0 &&
            room.roundCT === 0 &&
            room.roundT === 0 &&
            (room.mode === 'competitive' || room.mode === 'defusal')
          ) {
            room.phase = 'freeze';
            room.phaseEndsAt = Date.now() + 20_000;
          }

          ws.send(
            JSON.stringify({
              type: 'joined',
              playerId: clientId,
              roomId: room.id,
              mapId: room.mapId,
              mode: room.mode,
              team: player.team,
              peers: [...room.clients.keys()].filter((id) => id !== clientId),
            })
          );
          syncInventory(room, player);
          broadcast(room, { type: 'peer_joined', peerId: clientId, name: player.name, team: player.team }, clientId);
        })();
        return;
      }

      if (!currentRoom || !clientId) return;
      const player = currentRoom.players.get(clientId);
      if (!player) return;

      switch (msg.type) {
        case 'move': {
          if (!player.alive) return;
          if (currentRoom.phase !== 'freeze') {
            const bounds = MAPS[currentRoom.mapId].bounds;
            const nx = Number(msg.x);
            const ny = Number(msg.y);
            const nz = Number(msg.z);
            if (Number.isFinite(nx)) {
              player.x = Math.max(bounds.minX + 0.4, Math.min(bounds.maxX - 0.4, nx));
            }
            if (Number.isFinite(ny)) {
              player.y = Math.max(0, Math.min(14, ny));
            }
            if (Number.isFinite(nz)) {
              player.z = Math.max(bounds.minZ + 0.4, Math.min(bounds.maxZ - 0.4, nz));
            }
          }
          const nyaw = Number(msg.yaw);
          const npitch = Number(msg.pitch);
          if (Number.isFinite(nyaw)) player.yaw = nyaw;
          if (Number.isFinite(npitch)) player.pitch = Math.max(-1.55, Math.min(1.55, npitch));
          player.crouch = Boolean(msg.crouch);
          if (
            typeof msg.activeWeapon === 'string' &&
            msg.activeWeapon !== 'gloves' &&
            player.ownedWeapons.includes(msg.activeWeapon as WeaponId)
          ) {
            player.activeWeapon = msg.activeWeapon as WeaponId;
          }
          break;
        }
        case 'shoot': {
          const origin = msg.origin as { x: number; y: number; z: number };
          const dir = msg.dir as { x: number; y: number; z: number };
          const weaponId = msg.weaponId as WeaponId;
          const clientHit =
            msg.clientHit && typeof (msg.clientHit as { targetId?: unknown }).targetId === 'string'
              ? {
                  targetId: String((msg.clientHit as { targetId: string }).targetId),
                  headshot: Boolean((msg.clientHit as { headshot?: unknown }).headshot),
                }
              : undefined;
          if (
            origin &&
            dir &&
            weaponId &&
            weaponId !== 'gloves' &&
            WEAPONS[weaponId] &&
            WEAPONS[weaponId].slot !== 4 &&
            player.ownedWeapons.includes(weaponId)
          ) {
            handleShoot(currentRoom, player, origin, dir, weaponId, clientHit);
          }
          break;
        }
        case 'switch_team': {
          const prevTeam = player.team;
          const nextTeam: Team = msg.team === 'CT' || msg.team === 'T' ? (msg.team as Team) : prevTeam === 'CT' ? 'T' : 'CT';
          if (nextTeam === prevTeam) return;
          if (currentRoom.bomb.defusingBy === player.id) {
            currentRoom.bomb.defusingBy = undefined;
            currentRoom.bomb.defuseStartedAt = undefined;
          }
          player.team = nextTeam;
          const sp = getSpawnPoint(currentRoom.mapId, nextTeam, Math.floor(Math.random() * 5));
          player.x = sp.x;
          player.y = sp.y;
          player.z = sp.z;
          player.yaw = sp.yaw;
          player.pitch = 0;
          player.crouch = false;
          const spawnAlive =
            currentRoom.mode === 'tdm' ||
            currentRoom.mode === 'gungame' ||
            currentRoom.phase === 'freeze';
          const ch = getCharacterById(player.characterId);
          player.alive = spawnAlive;
          player.hp = 100 + ch.hpBonus;
          player.armor = Math.max(currentRoom.mode === 'tdm' ? 50 : 0, ch.armorBonus);
          player.helmet = currentRoom.mode === 'tdm';
          if (currentRoom.mode === 'gungame') {
            const ggWeapon = GUN_GAME_ORDER[player.gunGameLevel] || GUN_GAME_ORDER[0];
            player.ownedWeapons = [ggWeapon, 'knife'];
            player.activeWeapon = ggWeapon;
          } else {
            player.ownedWeapons = defaultWeaponsForTeam(nextTeam, currentRoom.mode);
            player.activeWeapon = defaultActiveWeapon(nextTeam, currentRoom.mode);
          }
          rebalanceBots(currentRoom);
          sendTo(currentRoom, player.id, {
            type: 'team_switched',
            team: nextTeam,
            x: player.x,
            y: player.y,
            z: player.z,
            yaw: player.yaw,
            alive: player.alive,
          });
          syncInventory(currentRoom, player);
          if ((currentRoom.mode === 'defusal' || currentRoom.mode === 'competitive') && currentRoom.phase === 'live') {
            const alivePrev = [...currentRoom.players.values()].filter((p) => p.team === prevTeam && p.alive).length;
            if (alivePrev === 0 && !(prevTeam === 'T' && currentRoom.bomb.status === 'planted')) {
              endRound(currentRoom, nextTeam, 'Cambio de equipo en ronda activa');
            }
          }
          break;
        }
        case 'throw_he':
        case 'throw_grenade': {
          const kind: GrenadeKind =
            msg.kind === 'smoke' || msg.kind === 'flash' ? msg.kind : 'he';
          if (!player.alive || !player.ownedWeapons.includes(kind) || currentRoom.phase === 'freeze') return;
          const dir = msg.dir as { x: number; y: number; z: number } | undefined;
          if (!dir || !Number.isFinite(dir.x) || !Number.isFinite(dir.y) || !Number.isFinite(dir.z)) return;
          player.ownedWeapons = player.ownedWeapons.filter((w) => w !== kind);
          player.activeWeapon = player.ownedWeapons[0] || 'knife';
          const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
          currentRoom.grenades.push({
            id: `${kind}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            kind,
            ownerId: player.id,
            team: player.team,
            x: player.x,
            y: player.y + 1.5,
            z: player.z,
            vx: (dir.x / len) * 18,
            vy: (dir.y / len) * 13.5 + 4,
            vz: (dir.z / len) * 18,
            explodeAt: Date.now() + (kind === 'flash' ? 1600 : kind === 'smoke' ? 1850 : 2100),
          });
          syncInventory(currentRoom, player);
          break;
        }
        case 'buy': {
          if (currentRoom.mode === 'gungame') return;
          const isTraining = currentRoom.mode === 'training';
          const item = String(msg.item || '');
          if (item === 'kevlar') {
            if ((isTraining || player.money >= 650) && player.armor < 100) {
              if (!isTraining) player.money -= 650;
              player.armor = 100;
            }
          } else if (item === 'helmet') {
            if ((isTraining || player.money >= 1000) && (!player.helmet || player.armor < 100)) {
              if (!isTraining) player.money -= 1000;
              player.armor = 100;
              player.helmet = true;
            }
          } else if (item !== 'gloves' && WEAPONS[item as WeaponId]) {
            const w = WEAPONS[item as WeaponId];
            if ((isTraining || player.money >= w.price) && !player.ownedWeapons.includes(w.id)) {
              if (!isTraining) player.money -= w.price;
              player.ownedWeapons = player.ownedWeapons.filter((wid) => WEAPONS[wid].slot !== w.slot);
              player.ownedWeapons.push(w.id);
              player.activeWeapon = w.id;
            }
          }
          if (isTraining) player.money = 16000;
          syncInventory(currentRoom, player);
          break;
        }
        case 'plant_bomb': {
          if (
            (currentRoom.mode !== 'defusal' && currentRoom.mode !== 'competitive') ||
            player.team !== 'T' ||
            !player.alive ||
            currentRoom.bomb.status !== 'none' ||
            currentRoom.phase !== 'live'
          ) {
            return;
          }
          const map = MAPS[currentRoom.mapId];
          const dA = Math.hypot(player.x - map.siteA.x, player.z - map.siteA.z);
          const dB = Math.hypot(player.x - map.siteB.x, player.z - map.siteB.z);
          const site = dA <= map.siteA.radius ? 'A' : dB <= map.siteB.radius ? 'B' : null;
          if (!site) return;

          currentRoom.bomb = {
            status: 'planted',
            x: player.x,
            y: player.y + 0.15,
            z: player.z,
            site,
            plantedAt: Date.now(),
            explodeAt: Date.now() + 40_000,
            plantedBy: player.id,
          };
          player.plants += 1;
          player.money = Math.min(16000, player.money + 300);
          broadcast(currentRoom, { type: 'bomb_planted', site, by: player.name, explodeAt: currentRoom.bomb.explodeAt });
          break;
        }
        case 'defuse_start': {
          if (
            currentRoom.bomb.status !== 'planted' ||
            player.team !== 'CT' ||
            !player.alive ||
            Math.hypot(player.x - currentRoom.bomb.x, player.z - currentRoom.bomb.z) > 3.2
          ) {
            return;
          }
          if (!currentRoom.bomb.defusingBy) {
            currentRoom.bomb.defusingBy = player.id;
            currentRoom.bomb.defuseStartedAt = Date.now();
          }
          break;
        }
        case 'defuse_cancel': {
          if (currentRoom.bomb.defusingBy === player.id) {
            currentRoom.bomb.defusingBy = undefined;
            currentRoom.bomb.defuseStartedAt = undefined;
          }
          break;
        }
        case 'chat:send': {
          const text = String(msg.text || '').trim().slice(0, 140);
          if (!text) return;
          const scope = msg.scope === 'team' ? 'team' : 'all';
          for (const [cid, p] of currentRoom.players) {
            if (p.isBot) continue;
            if (scope === 'team' && p.team !== player.team) continue;
            sendTo(currentRoom, cid, {
              type: 'chat:msg',
              senderId: player.id,
              senderName: player.name,
              senderTag: player.clanTag || undefined,
              senderIsCreator: Boolean(player.isCreator),
              team: player.team,
              scope,
              text,
            });
          }
          break;
        }
        case 'voice:speaking': {
          player.speaking = Boolean(msg.speaking);
          break;
        }
        case 'rtc:offer':
        case 'rtc:answer':
        case 'rtc:ice': {
          const targetId = String(msg.targetId || '');
          if (targetId && currentRoom.clients.has(targetId)) {
            sendTo(currentRoom, targetId, {
              type: msg.type,
              fromId: clientId,
              payload: msg.payload,
            });
          }
          break;
        }
      }
    });

    ws.on('close', () => {
      if (currentRoom && clientId) {
        currentRoom.players.delete(clientId);
        currentRoom.clients.delete(clientId);
        if (currentRoom.bomb.defusingBy === clientId) {
          currentRoom.bomb.defusingBy = undefined;
          currentRoom.bomb.defuseStartedAt = undefined;
        }
        broadcast(currentRoom, { type: 'peer_left', peerId: clientId });
        rebalanceBots(currentRoom);
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`CuboStrike server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
