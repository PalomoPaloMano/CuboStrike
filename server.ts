import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { WebSocketServer, WebSocket } from 'ws';
import {
  MAPS,
  WEAPONS,
  GUN_GAME_ORDER,
  type GameMode,
  type MapId,
  type ServerRoomSummary,
  type Team,
  type WeaponId,
} from './src/shared/gameData.ts';

const PORT = Number(process.env.PORT) || 3000;

interface PlayerState {
  id: string;
  name: string;
  clanTag?: string;
  mmr: number;
  team: Team;
  isBot: boolean;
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
  // Bot AI fields
  botTargetIdx?: number;
  botLastShot?: number;
  botStrafeDir?: number;
  botStrafeUntil?: number;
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

interface GrenadeEntity {
  id: string;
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
    phase: 'live',
    phaseEndsAt: Date.now() + (opts.mode === 'tdm' || opts.mode === 'gungame' ? 300_000 : 115_000),
    bomb: { status: 'none', x: 0, y: 0, z: 0, site: 'A', plantedAt: 0, explodeAt: 0 },
    grenades: [],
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

// Seed default fast servers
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
  id: 'eu-gungame-dust2',
  name: '[EU-West] Carrera de Armamento · VoxDust II',
  region: 'EU-West',
  mapId: 'dust2',
  mode: 'gungame',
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
  if (mode === 'tdm') return [team === 'CT' ? 'm4a1' : 'ak47', team === 'CT' ? 'usp' : 'glock', 'knife', 'he'];
  return [team === 'CT' ? 'usp' : 'glock', 'knife'];
}

function defaultActiveWeapon(team: Team, mode: GameMode): WeaponId {
  if (mode === 'gungame') return GUN_GAME_ORDER[0];
  if (mode === 'tdm') return team === 'CT' ? 'm4a1' : 'ak47';
  return team === 'CT' ? 'usp' : 'glock';
}

function rebalanceBots(room: Room) {
  const humansCT = [...room.players.values()].filter((p) => !p.isBot && p.team === 'CT').length;
  const humansT = [...room.players.values()].filter((p) => !p.isBot && p.team === 'T').length;
  const targetPerTeam = room.fillBots ? Math.min(4, Math.floor(room.maxPlayers / 2)) : 0;

  // Remove excess bots if humans joined
  for (const [id, p] of room.players) {
    if (!p.isBot) continue;
    const countTeam = [...room.players.values()].filter((x) => x.team === p.team).length;
    if (countTeam > targetPerTeam || !room.fillBots) {
      room.players.delete(id);
    }
  }

  if (!room.fillBots) return;

  const ensureTeamBots = (team: Team, humanCount: number) => {
    let current = [...room.players.values()].filter((p) => p.team === team).length;
    let botIdx = 0;
    while (current < targetPerTeam && botIdx < 5) {
      const botId = `bot_${team}_${botIdx}`;
      if (!room.players.has(botId)) {
        const sp = getSpawnPoint(room.mapId, team, botIdx + humanCount);
        const startWeapons =
          room.mode === 'gungame'
            ? [GUN_GAME_ORDER[0], 'knife'] as WeaponId[]
            : [team === 'CT' ? 'm4a1' : 'ak47', team === 'CT' ? 'usp' : 'glock', 'knife'] as WeaponId[];
        room.players.set(botId, {
          id: botId,
          name: (team === 'CT' ? BOT_NAMES_CT : BOT_NAMES_T)[botIdx % 5],
          mmr: 1000 + botIdx * 120,
          team,
          isBot: true,
          alive: true,
          hp: 100,
          armor: 50,
          helmet: true,
          money: 2400,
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
        });
        current++;
      }
      botIdx++;
    }
  };

  ensureTeamBots('CT', humansCT);
  ensureTeamBots('T', humansT);
}

// Ray vs AABB intersection helper for server-side hit validation & LOS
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
  // Check floor y = 0
  if (dy < -1e-5 && oy > 0) {
    const tFloor = -oy / dy;
    if (tFloor > 0 && tFloor < best) best = tFloor;
  }
  return best;
}

function resolveCollisionCircle(mapId: MapId, x: number, z: number, radius = 0.55): { x: number; z: number } {
  const map = MAPS[mapId];
  let nx = Math.max(map.bounds.minX + radius, Math.min(map.bounds.maxX - radius, x));
  let nz = Math.max(map.bounds.minZ + radius, Math.min(map.bounds.maxZ - radius, z));

  for (const b of map.blocks) {
    // Only collide with blocks above foot level (y - h/2 < 1.5 and y + h/2 > 0.45)
    if (b.y - b.h / 2 > 1.5 || b.y + b.h / 2 < 0.45) continue;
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
  const isCasualOrDeathmatch = room.mode === 'tdm' || room.mode === 'gungame';
  room.roundNumber += 1;
  room.bomb = { status: 'none', x: 0, y: 0, z: 0, site: 'A', plantedAt: 0, explodeAt: 0 };
  room.grenades = [];
  room.phase = isCasualOrDeathmatch ? 'live' : 'freeze';
  room.phaseEndsAt = Date.now() + (isCasualOrDeathmatch ? 300_000 : 4_000);

  let idxCT = 0;
  let idxT = 0;
  for (const p of room.players.values()) {
    const sp = getSpawnPoint(room.mapId, p.team, p.team === 'CT' ? idxCT++ : idxT++);
    p.x = sp.x;
    p.y = sp.y;
    p.z = sp.z;
    p.yaw = sp.yaw;
    p.pitch = 0;
    p.crouch = false;
    p.hp = 100;
    p.alive = true;
    p.respawnAt = 0;
    if (p.isBot) {
      p.armor = 50;
      p.helmet = true;
      p.botTargetIdx = Math.floor(Math.random() * MAPS[room.mapId].waypoints.length);
    }
    if (!p.alive || p.ownedWeapons.length === 0) {
      p.ownedWeapons = defaultWeaponsForTeam(p.team, room.mode);
      p.activeWeapon = defaultActiveWeapon(p.team, room.mode);
    }
  }
  broadcast(room, { type: 'round_reset', roundNumber: room.roundNumber, phase: room.phase, phaseEndsAt: room.phaseEndsAt });
}

function finishMatch(room: Room, winnerTeam: Team) {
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

  // Reset room scores after 8 seconds
  setTimeout(() => {
    if (!rooms.has(room.id)) return;
    room.roundCT = 0;
    room.roundT = 0;
    room.roundNumber = 0;
    for (const p of room.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      p.headshots = 0;
      p.plants = 0;
      p.defuses = 0;
      p.money = 800;
      p.gunGameLevel = 0;
      p.gunGameKillsAtLevel = 0;
      p.ownedWeapons = defaultWeaponsForTeam(p.team, room.mode);
      p.activeWeapon = defaultActiveWeapon(p.team, room.mode);
    }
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

  const roundsToWin = room.mode === 'competitive' ? 7 : 5;
  if (room.roundCT >= roundsToWin || room.roundT >= roundsToWin) {
    finishMatch(room, room.roundCT >= roundsToWin ? 'CT' : 'T');
    return;
  }

  room.phase = 'round_end';
  room.phaseEndsAt = Date.now() + 4_000;
}

function applyDamage(room: Room, attacker: PlayerState, victim: PlayerState, rawDamage: number, headshot: boolean, weaponId: WeaponId) {
  if (!victim.alive || victim.team === attacker.team) return;

  let dmg = rawDamage;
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

    if (room.mode === 'tdm' || room.mode === 'gungame') {
      victim.respawnAt = Date.now() + 2500;
      if (room.mode === 'tdm') {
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
          }
        }
      }
    }

    broadcast(room, {
      type: 'killfeed',
      attackerId: attacker.id,
      attackerName: attacker.clanTag ? `[${attacker.clanTag}] ${attacker.name}` : attacker.name,
      attackerTeam: attacker.team,
      victimId: victim.id,
      victimName: victim.clanTag ? `[${victim.clanTag}] ${victim.name}` : victim.name,
      victimTeam: victim.team,
      weaponId,
      headshot,
    });

    // Check round elimination in Defusal / Competitive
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

function handleShoot(room: Room, shooter: PlayerState, origin: { x: number; y: number; z: number }, dir: { x: number; y: number; z: number }, weaponId: WeaponId) {
  if (!shooter.alive || room.phase === 'freeze' || room.phase === 'round_end' || room.phase === 'match_end') return;
  const w = WEAPONS[weaponId];
  if (!w) return;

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

    const headMinY = target.crouch ? target.y + 1.0 : target.y + 1.38;
    const headMaxY = target.crouch ? target.y + 1.42 : target.y + 1.84;
    const bodyMaxY = headMinY;

    const tHead = rayIntersectsAABB(
      origin.x,
      origin.y,
      origin.z,
      dx,
      dy,
      dz,
      target.x - 0.34,
      headMinY,
      target.z - 0.34,
      target.x + 0.34,
      headMaxY,
      target.z + 0.34,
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
      target.x - 0.44,
      target.y,
      target.z - 0.44,
      target.x + 0.44,
      bodyMaxY,
      target.z + 0.44,
      bestDist
    );

    if (tBody !== null && tBody < bestDist) {
      bestDist = tBody;
      bestPlayer = target;
      bestHeadshot = false;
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

function tickRoom(room: Room, now: number) {
  const dt = Math.min(0.1, (now - room.lastTick) / 1000);
  room.lastTick = now;

  // Phase transitions
  if (room.phase === 'freeze' && now >= room.phaseEndsAt) {
    room.phase = 'live';
    room.phaseEndsAt = now + 115_000;
    broadcast(room, { type: 'phase_change', phase: 'live', phaseEndsAt: room.phaseEndsAt });
  } else if (room.phase === 'live' && now >= room.phaseEndsAt) {
    if (room.mode === 'tdm' || room.mode === 'gungame') {
      finishMatch(room, room.roundCT >= room.roundT ? 'CT' : 'T');
    } else if (room.bomb.status !== 'planted') {
      endRound(room, 'CT', 'Tiempo agotado');
    }
  } else if (room.phase === 'round_end' && now >= room.phaseEndsAt) {
    startNewRound(room);
  }

  // Bomb countdown
  if (room.bomb.status === 'planted' && now >= room.bomb.explodeAt) {
    room.bomb.status = 'exploded';
    broadcast(room, { type: 'bomb_exploded', x: room.bomb.x, y: room.bomb.y, z: room.bomb.z });
    // Damage players near bomb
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

  // Defusal progress check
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

  // Respawns in TDM / GunGame
  if (room.mode === 'tdm' || room.mode === 'gungame') {
    for (const p of room.players.values()) {
      if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) {
        const sp = getSpawnPoint(room.mapId, p.team, Math.floor(Math.random() * 5));
        p.x = sp.x;
        p.y = sp.y;
        p.z = sp.z;
        p.yaw = sp.yaw;
        p.hp = 100;
        p.armor = 50;
        p.alive = true;
        p.respawnAt = 0;
      }
    }
  }

  // Grenade physics & explosions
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
      broadcast(room, { type: 'explosion', x: g.x, y: g.y, z: g.z });
      const owner = room.players.get(g.ownerId);
      for (const target of room.players.values()) {
        if (!target.alive) continue;
        const dist = Math.hypot(target.x - g.x, target.y + 0.9 - g.y, target.z - g.z);
        if (dist < 7.5 && owner && target.team !== owner.team) {
          const dmg = Math.round(88 * (1 - dist / 7.5));
          applyDamage(room, owner, target, dmg, false, 'he');
        }
      }
      room.grenades.splice(i, 1);
    }
  }

  // Bot AI update (only if human clients are in room to save CPU)
  if (room.clients.size > 0 && room.phase === 'live') {
    const map = MAPS[room.mapId];
    for (const bot of room.players.values()) {
      if (!bot.isBot || !bot.alive) continue;

      // Find nearest visible enemy
      let visibleEnemy: PlayerState | null = null;
      let nearestDist = 48;
      for (const other of room.players.values()) {
        if (other.team === bot.team || !other.alive) continue;
        const d = Math.hypot(other.x - bot.x, other.z - bot.z);
        if (d < nearestDist) {
          const dx = other.x - bot.x;
          const dy = other.y + 1.35 - (bot.y + 1.55);
          const dz = other.z - bot.z;
          const len = Math.hypot(dx, dy, dz) || 1;
          const wallD = getWallHitDistance(room.mapId, bot.x, bot.y + 1.55, bot.z, dx / len, dy / len, dz / len, len);
          if (wallD >= len - 0.6) {
            nearestDist = d;
            visibleEnemy = other;
          }
        }
      }

      if (visibleEnemy) {
        const dx = visibleEnemy.x - bot.x;
        const dz = visibleEnemy.z - bot.z;
        const dy = visibleEnemy.y + 1.25 - (bot.y + 1.55);
        bot.yaw = Math.atan2(-dx, -dz);
        bot.pitch = Math.atan2(dy, Math.hypot(dx, dz));

        // Strafe while engaging
        if (!bot.botStrafeUntil || now > bot.botStrafeUntil) {
          bot.botStrafeDir = Math.random() > 0.5 ? 1 : -1;
          bot.botStrafeUntil = now + 700 + Math.random() * 800;
        }
        const strafeSpeed = 3.4 * dt * (bot.botStrafeDir ?? 1);
        const nx = bot.x + Math.cos(bot.yaw) * strafeSpeed;
        const nz = bot.z - Math.sin(bot.yaw) * strafeSpeed;
        const col = resolveCollisionCircle(room.mapId, nx, nz);
        bot.x = col.x;
        bot.z = col.z;

        const wId = bot.activeWeapon;
        const fireCooldown = Math.max(0.28, WEAPONS[wId].fireRate * 2.4) * 1000;
        if (!bot.botLastShot || now - bot.botLastShot > fireCooldown) {
          bot.botLastShot = now;
          const spread = 0.055;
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
        // Patrol waypoints or objective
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
          const col = resolveCollisionCircle(room.mapId, nx, nz);
          if (Math.hypot(col.x - bot.x, col.z - bot.z) < speed * 0.25) {
            bot.botTargetIdx = Math.floor(Math.random() * map.waypoints.length);
          }
          bot.x = col.x;
          bot.z = col.z;
        }
      }
    }
  }

  // Broadcast world snapshot if humans connected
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
      grenades: room.grenades.map((g) => ({ id: g.id, x: g.x, y: g.y, z: g.z })),
      players: [...room.players.values()].map((p) => ({
        id: p.id,
        name: p.name,
        clanTag: p.clanTag,
        mmr: p.mmr,
        team: p.team,
        isBot: p.isBot,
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
}, 50); // 20Hz authoritative server tick

async function startServer() {
  const app = express();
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

  app.post('/api/servers', (req, res) => {
    const { name, mapId, mode, fillBots, password, region } = req.body ?? {};
    if (!name || typeof name !== 'string' || !MAPS[mapId as MapId]) {
      res.status(400).json({ error: 'Datos de sala inválidos' });
      return;
    }
    const id = `room_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const validMode: GameMode = ['defusal', 'tdm', 'gungame', 'competitive'].includes(mode) ? mode : 'defusal';
    const room = createRoom({
      id,
      name: name.slice(0, 38),
      region: typeof region === 'string' ? region.slice(0, 16) : 'Custom',
      mapId: mapId as MapId,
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
        const roomId = String(msg.roomId || '');
        const room = rooms.get(roomId);
        if (!room) {
          ws.send(JSON.stringify({ type: 'error', message: 'Servidor no encontrado' }));
          return;
        }
        if (room.password && String(msg.password || '') !== room.password) {
          ws.send(JSON.stringify({ type: 'error', message: 'Contraseña incorrecta' }));
          return;
        }

        // Leave previous room if any
        if (currentRoom && clientId) {
          currentRoom.players.delete(clientId);
          currentRoom.clients.delete(clientId);
          rebalanceBots(currentRoom);
        }

        clientId = String(msg.playerId || `p_${Math.random().toString(36).slice(2, 9)}`);
        currentRoom = room;

        const ctCount = [...room.players.values()].filter((p) => !p.isBot && p.team === 'CT').length;
        const tCount = [...room.players.values()].filter((p) => !p.isBot && p.team === 'T').length;
        const requestedTeam = msg.team === 'CT' || msg.team === 'T' ? (msg.team as Team) : ctCount <= tCount ? 'CT' : 'T';
        const sp = getSpawnPoint(room.mapId, requestedTeam, ctCount + tCount);

        const player: PlayerState = {
          id: clientId,
          name: String(msg.name || 'Operador').slice(0, 20),
          clanTag: typeof msg.clanTag === 'string' && msg.clanTag ? msg.clanTag.slice(0, 5) : undefined,
          mmr: Number(msg.mmr) || 1000,
          team: requestedTeam,
          isBot: false,
          alive: true,
          hp: 100,
          armor: room.mode === 'tdm' ? 50 : 0,
          helmet: room.mode === 'tdm',
          money: room.mode === 'defusal' || room.mode === 'competitive' ? 800 : 16000,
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
        broadcast(room, { type: 'peer_joined', peerId: clientId, name: player.name, team: player.team }, clientId);
        return;
      }

      if (!currentRoom || !clientId) return;
      const player = currentRoom.players.get(clientId);
      if (!player) return;

      switch (msg.type) {
        case 'move': {
          if (!player.alive) return;
          if (currentRoom.phase !== 'freeze') {
            player.x = Number(msg.x) || player.x;
            player.y = Number(msg.y) || 0;
            player.z = Number(msg.z) || player.z;
          }
          player.yaw = Number(msg.yaw) || 0;
          player.pitch = Number(msg.pitch) || 0;
          player.crouch = Boolean(msg.crouch);
          if (typeof msg.activeWeapon === 'string' && player.ownedWeapons.includes(msg.activeWeapon as WeaponId)) {
            player.activeWeapon = msg.activeWeapon as WeaponId;
          }
          break;
        }
        case 'shoot': {
          const origin = msg.origin as { x: number; y: number; z: number };
          const dir = msg.dir as { x: number; y: number; z: number };
          const weaponId = msg.weaponId as WeaponId;
          if (origin && dir && weaponId && player.ownedWeapons.includes(weaponId)) {
            handleShoot(currentRoom, player, origin, dir, weaponId);
          }
          break;
        }
        case 'throw_he': {
          if (!player.alive || !player.ownedWeapons.includes('he') || currentRoom.phase === 'freeze') return;
          player.ownedWeapons = player.ownedWeapons.filter((w) => w !== 'he');
          player.activeWeapon = player.ownedWeapons[0] || 'knife';
          const dir = msg.dir as { x: number; y: number; z: number };
          const len = Math.hypot(dir.x, dir.y, dir.z) || 1;
          currentRoom.grenades.push({
            id: `he_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            ownerId: player.id,
            team: player.team,
            x: player.x,
            y: player.y + 1.5,
            z: player.z,
            vx: (dir.x / len) * 18,
            vy: (dir.y / len) * 14 + 4,
            vz: (dir.z / len) * 18,
            explodeAt: Date.now() + 2100,
          });
          break;
        }
        case 'buy': {
          if (currentRoom.mode === 'gungame') return;
          const item = String(msg.item || '');
          if (item === 'kevlar') {
            if (player.money >= 650 && player.armor < 100) {
              player.money -= 650;
              player.armor = 100;
            }
          } else if (item === 'helmet') {
            if (player.money >= 1000 && (!player.helmet || player.armor < 100)) {
              player.money -= 1000;
              player.armor = 100;
              player.helmet = true;
            }
          } else if (WEAPONS[item as WeaponId]) {
            const w = WEAPONS[item as WeaponId];
            if (player.money >= w.price) {
              player.money -= w.price;
              player.ownedWeapons = player.ownedWeapons.filter((wid) => WEAPONS[wid].slot !== w.slot);
              player.ownedWeapons.push(w.id);
              player.activeWeapon = w.id;
            }
          }
          sendTo(currentRoom, player.id, {
            type: 'inventory_sync',
            money: player.money,
            armor: player.armor,
            helmet: player.helmet,
            ownedWeapons: player.ownedWeapons,
            activeWeapon: player.activeWeapon,
          });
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
              senderName: player.clanTag ? `[${player.clanTag}] ${player.name}` : player.name,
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
