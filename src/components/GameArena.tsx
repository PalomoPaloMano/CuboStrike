import { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Crosshair,
  Mic,
  MicOff,
  Shield,
  ShoppingCart,
  Volume2,
  VolumeX,
  LogOut,
  Send,
  Settings,
  Bomb,
  Trophy,
} from 'lucide-react';
import {
  MAPS,
  WEAPONS,
  getRankForMmr,
  type GameMode,
  type MapId,
  type Team,
  type WeaponId,
} from '../shared/gameData';
import { getBlockMaterial, createSiteDecalTexture } from '../client/voxelMaterials';
import { buildPlayerRig, buildWeaponMesh, type PlayerAvatarRig } from '../client/voxelModels';
import { audioFX } from '../client/audio';
import { VoiceChatManager } from '../client/voiceChat';
import type { PlayerProfile } from '../client/firebaseService';

export interface MatchOverPayload {
  winnerTeam: Team;
  won: boolean;
  mapId: MapId;
  mode: GameMode;
  stats: {
    kills: number;
    deaths: number;
    headshots: number;
    plants: number;
    defuses: number;
    mmrDelta: number;
    coinsEarned: number;
    xpEarned: number;
  };
}

interface GameArenaProps {
  roomId: string;
  roomName: string;
  password?: string;
  preferredTeam?: Team;
  profile: PlayerProfile;
  onMatchOver: (payload: MatchOverPayload) => void;
  onExit: () => void;
}

interface RemotePlayerSnapshot {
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
  gunGameLevel: number;
  speaking: boolean;
}

interface KillFeedEntry {
  id: string;
  attackerName: string;
  attackerTeam: Team;
  victimName: string;
  victimTeam: Team;
  weaponId: WeaponId;
  headshot: boolean;
}

interface ChatMsg {
  id: string;
  senderName: string;
  team: Team;
  scope: 'all' | 'team';
  text: string;
}

const isSoftwareGl = (() => {
  if (typeof document === 'undefined') return false;
  const gl = document.createElement('canvas').getContext('webgl2');
  if (!gl) return true;
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
  const gpu = String(gl.getParameter(param));
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
})();

// Pre-allocated math helpers outside render loop
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export function GameArena({
  roomId,
  roomName,
  password,
  preferredTeam,
  profile,
  onMatchOver,
  onExit,
}: GameArenaProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement>(null);

  const [connected, setConnected] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [showBuyMenu, setShowBuyMenu] = useState(false);
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showChatInput, setShowChatInput] = useState(false);
  const [chatText, setChatText] = useState('');
  const [chatScope, setChatScope] = useState<'all' | 'team'>('all');
  const [scoped, setScoped] = useState(false);

  // HUD live states
  const [myId, setMyId] = useState('');
  const [myTeam, setMyTeam] = useState<Team>('CT');
  const [mapId, setMapId] = useState<MapId>('dust2');
  const [mode, setMode] = useState<GameMode>('competitive');
  const [hp, setHp] = useState(100);
  const [armor, setArmor] = useState(0);
  const [helmet, setHelmet] = useState(false);
  const [money, setMoney] = useState(800);
  const [alive, setAlive] = useState(true);
  const [activeWeapon, setActiveWeapon] = useState<WeaponId>('usp');
  const [ownedWeapons, setOwnedWeapons] = useState<WeaponId[]>(['usp', 'knife']);
  const [ammoInMag, setAmmoInMag] = useState(12);
  const [ammoReserve, setAmmoReserve] = useState(36);
  const [reloading, setReloading] = useState(false);
  const [roundCT, setRoundCT] = useState(0);
  const [roundT, setRoundT] = useState(0);
  const [phase, setPhase] = useState<string>('live');
  const [timeLeftSec, setTimeLeftSec] = useState(115);
  const [bombStatus, setBombStatus] = useState<'none' | 'planted' | 'defused' | 'exploded'>('none');
  const [bombSite, setBombSite] = useState<'A' | 'B'>('A');
  const [bombTimerSec, setBombTimerSec] = useState(0);
  const [roundBanner, setRoundBanner] = useState<string | null>(null);
  const [matchBanner, setMatchBanner] = useState<MatchOverPayload | null>(null);
  const [pingMs, setPingMs] = useState(24);
  const [hitMarker, setHitMarker] = useState<'none' | 'body' | 'head'>('none');
  const [damageFlash, setDamageFlash] = useState(false);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [playersList, setPlayersList] = useState<RemotePlayerSnapshot[]>([]);
  const [objectiveHint, setObjectiveHint] = useState<string | null>(null);

  // Voice & Settings state
  const [micStatus, setMicStatus] = useState<'off' | 'connecting' | 'ready' | 'denied'>('off');
  const [pttMode, setPttMode] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);
  const [sensitivity, setSensitivity] = useState(1.0);
  const [crosshairColor, setCrosshairColor] = useState('#22D3EE');

  // Mutable refs for 60fps loop access
  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<VoiceChatManager | null>(null);
  const sensitivityRef = useRef(sensitivity);
  sensitivityRef.current = sensitivity;

  const gameRef = useRef({
    myId: '',
    myTeam: 'CT' as Team,
    mapId: 'dust2' as MapId,
    mode: 'competitive' as GameMode,
    phase: 'live',
    phaseEndsAt: Date.now() + 115000,
    alive: true,
    x: 0,
    y: 0,
    z: 0,
    vy: 0,
    yaw: 0,
    pitch: 0,
    grounded: true,
    crouch: false,
    activeWeapon: 'usp' as WeaponId,
    ownedWeapons: ['usp', 'knife'] as WeaponId[],
    ammoMap: new Map<WeaponId, { mag: number; reserve: number }>(),
    reloadingUntil: 0,
    lastShotAt: 0,
    recoilPitch: 0,
    inspectUntil: 0,
    scoped: false,
    spreadAccum: 0,
    mouseDown: false,
    keys: {} as Record<string, boolean>,
    remotePlayers: new Map<string, RemotePlayerSnapshot>(),
    bomb: { status: 'none' as 'none' | 'planted' | 'defused' | 'exploded', x: 0, y: 0, z: 0, site: 'A' as 'A' | 'B', explodeAt: 0 },
    grenades: [] as Array<{ id: string; x: number; y: number; z: number }>,
    lastFootstepAt: 0,
    lastBombBeepAt: 0,
    defusingHeld: false,
    showBuyMenu: false,
    showChatInput: false,
    showSettings: false,
  });

  // Sync modal flags to ref
  useEffect(() => {
    gameRef.current.showBuyMenu = showBuyMenu;
    gameRef.current.showChatInput = showChatInput;
    gameRef.current.showSettings = showSettings;
    if (showBuyMenu || showChatInput || showSettings) {
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }, [showBuyMenu, showChatInput, showSettings]);

  const initWeaponAmmo = useCallback((wId: WeaponId) => {
    const def = WEAPONS[wId];
    gameRef.current.ammoMap.set(wId, { mag: def.magSize, reserve: def.reserveAmmo });
  }, []);

  const switchWeapon = useCallback(
    (wId: WeaponId) => {
      if (!gameRef.current.ownedWeapons.includes(wId)) return;
      gameRef.current.activeWeapon = wId;
      gameRef.current.reloadingUntil = 0;
      gameRef.current.scoped = false;
      setScoped(false);
      setReloading(false);
      setActiveWeapon(wId);
      if (!gameRef.current.ammoMap.has(wId)) initWeaponAmmo(wId);
      const a = gameRef.current.ammoMap.get(wId)!;
      setAmmoInMag(a.mag);
      setAmmoReserve(a.reserve);
      audioFX.playUiTick(720);
    },
    [initWeaponAmmo]
  );

  const buyItem = useCallback((item: string) => {
    wsRef.current?.send(JSON.stringify({ type: 'buy', item }));
    audioFX.playUiTick(960);
  }, []);

  const sendChat = useCallback(() => {
    if (!chatText.trim()) {
      setShowChatInput(false);
      return;
    }
    wsRef.current?.send(JSON.stringify({ type: 'chat:send', text: chatText.trim(), scope: chatScope }));
    setChatText('');
    setShowChatInput(false);
  }, [chatText, chatScope]);

  const toggleVoice = useCallback(async () => {
    const vc = voiceRef.current;
    if (!vc) return;
    if (vc.enabled) {
      vc.disableMic();
    } else {
      await vc.enableMic();
    }
  }, []);

  // Main WebSocket + Three.js Scene Effect
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const voice = new VoiceChatManager();
    voice.setPushToTalk(pttMode);
    voice.onStatusChange = (st) => setMicStatus(st);
    voice.onSpeakingChange = (sp) => setIsSpeaking(sp);
    voiceRef.current = voice;

    // 1. Setup Three.js Renderer & Scene
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.08, 220);
    scene.add(camera);

    // First-person viewmodel holder attached to camera
    const vmRoot = new THREE.Group();
    camera.add(vmRoot);

    const muzzleFlashLight = new THREE.PointLight(0xffb703, 0, 7);
    muzzleFlashLight.position.set(0.2, -0.1, -0.8);
    camera.add(muzzleFlashLight);

    // World groups
    const mapGroup = new THREE.Group();
    scene.add(mapGroup);
    const actorsGroup = new THREE.Group();
    scene.add(actorsGroup);
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);

    // Planted C4 mesh
    const c4Group = new THREE.Group();
    const c4Body = new THREE.Mesh(
      new THREE.BoxGeometry(0.32, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.6 })
    );
    const c4Led = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.05, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    c4Led.position.set(0, 0.09, 0);
    c4Group.add(c4Body, c4Led);
    c4Group.visible = false;
    scene.add(c4Group);

    // Dynamic tracers / sparks
    const activeTracers: Array<{ mesh: THREE.Mesh; expiresAt: number }> = [];
    const grenadeMeshes = new Map<string, THREE.Mesh>();
    const avatarRigs = new Map<string, PlayerAvatarRig>();

    let currentVmWeapon: WeaponId | null = null;
    let currentVmSkin: string | undefined;
    let vmMesh: THREE.Group | null = null;

    const rebuildViewmodel = (wId: WeaponId, skinId?: string) => {
      if (vmMesh) vmRoot.remove(vmMesh);
      vmMesh = buildWeaponMesh(wId, skinId);
      if (wId === 'knife') {
        vmMesh.position.set(0.28, -0.24, -0.45);
        vmMesh.rotation.set(0.15, -0.4, 0.25);
      } else if (wId === 'he') {
        vmMesh.position.set(0.3, -0.25, -0.45);
      } else {
        vmMesh.position.set(0.26, -0.22, -0.46);
      }
      vmRoot.add(vmMesh);
      currentVmWeapon = wId;
      currentVmSkin = skinId;
    };

    const rebuildMapScene = (mId: MapId) => {
      while (mapGroup.children.length > 0) {
        mapGroup.remove(mapGroup.children[0]);
      }
      const mDef = MAPS[mId];
      scene.background = new THREE.Color(mDef.skyColor);
      scene.fog = new THREE.FogExp2(mDef.fogColor, 0.011);

      const hemi = new THREE.HemisphereLight(mDef.ambientColor, 0x1e293b, 0.85);
      mapGroup.add(hemi);

      const sun = new THREE.DirectionalLight(mDef.sunColor, 1.55);
      sun.position.set(28, 46, 22);
      sun.castShadow = !isSoftwareGl;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.left = -45;
      sun.shadow.camera.right = 45;
      sun.shadow.camera.top = 45;
      sun.shadow.camera.bottom = -45;
      sun.shadow.bias = -0.0005;
      mapGroup.add(sun);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      // Extended horizon ground plane (prevents floating arena void)
      const horizonFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(320, 320),
        getBlockMaterial(mDef.floorMaterial, maxAniso)
      );
      horizonFloor.rotation.x = -Math.PI / 2;
      horizonFloor.position.y = -0.02;
      horizonFloor.receiveShadow = true;
      mapGroup.add(horizonFloor);

      // Arena floor
      const arenaW = mDef.bounds.maxX - mDef.bounds.minX;
      const arenaD = mDef.bounds.maxZ - mDef.bounds.minZ;
      const arenaFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(arenaW, arenaD),
        getBlockMaterial(mDef.floorMaterial, maxAniso)
      );
      arenaFloor.rotation.x = -Math.PI / 2;
      arenaFloor.position.y = 0;
      arenaFloor.receiveShadow = true;
      mapGroup.add(arenaFloor);

      // Bombsite A & B Ground Markings
      const decalMatA = new THREE.MeshBasicMaterial({
        map: createSiteDecalTexture('A'),
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const decalA = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), decalMatA);
      decalA.rotation.x = -Math.PI / 2;
      decalA.position.set(mDef.siteA.x, mDef.siteA.y + 0.04, mDef.siteA.z);
      mapGroup.add(decalA);

      const decalMatB = new THREE.MeshBasicMaterial({
        map: createSiteDecalTexture('B'),
        transparent: true,
        polygonOffset: true,
        polygonOffsetFactor: -1,
      });
      const decalB = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 5.5), decalMatB);
      decalB.rotation.x = -Math.PI / 2;
      decalB.position.set(mDef.siteB.x, mDef.siteB.y + 0.04, mDef.siteB.z);
      mapGroup.add(decalB);

      // Outer distant voxel silhouette buildings for depth
      const outerMat = new THREE.MeshStandardMaterial({ color: mDef.id === 'dust2' ? 0xb5915b : 0x334155, roughness: 0.9 });
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const dist = 62 + (i % 3) * 14;
        const h = 10 + (i % 4) * 5;
        const bg = new THREE.Mesh(new THREE.BoxGeometry(10, h, 10), outerMat);
        bg.position.set(Math.cos(angle) * dist, h / 2 - 0.1, Math.sin(angle) * dist);
        mapGroup.add(bg);
      }

      // Arena Voxel Blocks
      for (const b of mDef.blocks) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), getBlockMaterial(b.material, maxAniso));
        mesh.position.set(b.x, b.y, b.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mapGroup.add(mesh);
      }
    };

    const spawnTracer = (ox: number, oy: number, oz: number, hx: number, hy: number, hz: number, colorHex: number) => {
      _vec3A.set(ox, oy, oz);
      _vec3B.set(hx, hy, hz);
      const dist = _vec3A.distanceTo(_vec3B);
      if (dist < 0.2) return;
      const geo = new THREE.BoxGeometry(0.035, 0.035, dist);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
      const tracer = new THREE.Mesh(geo, mat);
      tracer.position.copy(_vec3A).lerp(_vec3B, 0.5);
      tracer.lookAt(_vec3B);
      fxGroup.add(tracer);
      activeTracers.push({ mesh: tracer, expiresAt: performance.now() + 75 });
    };

    // 2. Connect WebSocket to Multiplayer Server
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
    wsRef.current = ws;
    voice.attachSocket(ws);

    let pingInterval = 0;

    ws.onopen = () => {
      ws.send(
        JSON.stringify({
          type: 'join',
          roomId,
          password,
          team: preferredTeam,
          playerId: profile.uid,
          name: profile.username,
          clanTag: profile.clanTag,
          mmr: profile.mmr,
          skins: profile.equippedSkins,
        })
      );
      pingInterval = window.setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'ping', t: performance.now() }));
        }
      }, 2500);
    };

    ws.onmessage = (ev) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(ev.data));
      } catch {
        return;
      }

      switch (msg.type) {
        case 'error':
          setJoinError(String(msg.message || 'Error de conexión'));
          break;

        case 'pong':
          setPingMs(Math.max(4, Math.round(performance.now() - Number(msg.t))));
          break;

        case 'joined': {
          const pId = String(msg.playerId);
          const mId = msg.mapId as MapId;
          const mMode = msg.mode as GameMode;
          const team = msg.team as Team;
          gameRef.current.myId = pId;
          gameRef.current.mapId = mId;
          gameRef.current.mode = mMode;
          gameRef.current.myTeam = team;
          setMyId(pId);
          setMapId(mId);
          setMode(mMode);
          setMyTeam(team);
          setConnected(true);
          rebuildMapScene(mId);

          const sp = team === 'CT' ? MAPS[mId].spawnsCT[0] : MAPS[mId].spawnsT[0];
          gameRef.current.x = sp.x;
          gameRef.current.y = sp.y;
          gameRef.current.z = sp.z;
          gameRef.current.yaw = sp.yaw;
          gameRef.current.pitch = 0;

          const peers = (msg.peers as string[]) || [];
          peers.forEach((peerId) => voice.connectToPeer(peerId));
          break;
        }

        case 'peer_joined':
          break;

        case 'peer_left':
          voice.removePeer(String(msg.peerId));
          break;

        case 'rtc:offer':
        case 'rtc:answer':
        case 'rtc:ice':
          voice.handleSignal(msg.type, String(msg.fromId), msg.payload);
          break;

        case 'state': {
          const g = gameRef.current;
          g.phase = String(msg.phase);
          g.phaseEndsAt = Number(msg.phaseEndsAt);
          setPhase(g.phase);
          setRoundCT(Number(msg.roundCT));
          setRoundT(Number(msg.roundT));
          setTimeLeftSec(Math.max(0, Math.ceil((g.phaseEndsAt - Date.now()) / 1000)));

          const bomb = msg.bomb as typeof g.bomb;
          g.bomb = bomb;
          setBombStatus(bomb.status);
          setBombSite(bomb.site);
          if (bomb.status === 'planted') {
            setBombTimerSec(Math.max(0, Math.ceil((bomb.explodeAt - Date.now()) / 1000)));
            c4Group.visible = true;
            c4Group.position.set(bomb.x, bomb.y, bomb.z);
          } else {
            setBombTimerSec(0);
            c4Group.visible = false;
          }

          g.grenades = (msg.grenades as typeof g.grenades) || [];

          const list = (msg.players as RemotePlayerSnapshot[]) || [];
          setPlayersList(list);

          const seen = new Set<string>();
          for (const p of list) {
            if (p.id === g.myId) {
              setHp(p.hp);
              setArmor(p.armor);
              setHelmet(p.helmet);
              setMoney(p.money);
              setAlive(p.alive);
              if (!g.alive && p.alive) {
                // Respawned / new round
                g.x = p.x;
                g.y = p.y;
                g.z = p.z;
                g.yaw = p.yaw;
                g.pitch = 0;
              }
              g.alive = p.alive;
              g.ownedWeapons = p.ownedWeapons;
              setOwnedWeapons(p.ownedWeapons);
              if (!p.ownedWeapons.includes(g.activeWeapon)) {
                g.activeWeapon = p.activeWeapon;
                setActiveWeapon(p.activeWeapon);
                initWeaponAmmo(p.activeWeapon);
                const a = g.ammoMap.get(p.activeWeapon)!;
                setAmmoInMag(a.mag);
                setAmmoReserve(a.reserve);
              }
              continue;
            }
            seen.add(p.id);
            g.remotePlayers.set(p.id, p);
          }
          for (const oldId of g.remotePlayers.keys()) {
            if (!seen.has(oldId)) {
              g.remotePlayers.delete(oldId);
              const rig = avatarRigs.get(oldId);
              if (rig) {
                actorsGroup.remove(rig.root);
                avatarRigs.delete(oldId);
              }
            }
          }
          break;
        }

        case 'inventory_sync': {
          const g = gameRef.current;
          setMoney(Number(msg.money));
          setArmor(Number(msg.armor));
          setHelmet(Boolean(msg.helmet));
          const owned = msg.ownedWeapons as WeaponId[];
          g.ownedWeapons = owned;
          setOwnedWeapons(owned);
          const aw = msg.activeWeapon as WeaponId;
          initWeaponAmmo(aw);
          switchWeapon(aw);
          break;
        }

        case 'shot_fx': {
          const ox = Number(msg.ox);
          const oy = Number(msg.oy);
          const oz = Number(msg.oz);
          const hx = Number(msg.hx);
          const hy = Number(msg.hy);
          const hz = Number(msg.hz);
          const wId = msg.weaponId as WeaponId;
          const dist = Math.hypot(ox - gameRef.current.x, oz - gameRef.current.z);
          audioFX.playGunshot(wId, dist);
          if (wId !== 'knife') {
            spawnTracer(ox, oy, oz, hx, hy, hz, msg.hitPlayer ? 0xef4444 : 0xfbbf24);
          }
          break;
        }

        case 'hit_confirm': {
          const hs = Boolean(msg.headshot);
          audioFX.playHitmarker(hs);
          setHitMarker(hs ? 'head' : 'body');
          setTimeout(() => setHitMarker('none'), 160);
          break;
        }

        case 'damaged': {
          setDamageFlash(true);
          setTimeout(() => setDamageFlash(false), 180);
          break;
        }

        case 'killfeed': {
          const entry: KillFeedEntry = {
            id: `${Date.now()}_${Math.random()}`,
            attackerName: String(msg.attackerName),
            attackerTeam: msg.attackerTeam as Team,
            victimName: String(msg.victimName),
            victimTeam: msg.victimTeam as Team,
            weaponId: msg.weaponId as WeaponId,
            headshot: Boolean(msg.headshot),
          };
          setKillFeed((prev) => [entry, ...prev].slice(0, 5));
          break;
        }

        case 'round_end': {
          const wTeam = msg.winnerTeam as Team;
          setRoundBanner(
            `${wTeam === 'CT' ? 'ANTITERRORISTAS' : 'TERRORISTAS'} GANAN LA RONDA · ${String(msg.reason)}`
          );
          setTimeout(() => setRoundBanner(null), 3600);
          break;
        }

        case 'round_reset': {
          const g = gameRef.current;
          g.phase = String(msg.phase);
          g.phaseEndsAt = Number(msg.phaseEndsAt);
          for (const w of g.ownedWeapons) initWeaponAmmo(w);
          const cur = g.ammoMap.get(g.activeWeapon);
          if (cur) {
            setAmmoInMag(cur.mag);
            setAmmoReserve(cur.reserve);
          }
          setRoundBanner(null);
          break;
        }

        case 'bomb_planted': {
          setRoundBanner(`¡BOMBA C4 PLANTADA EN PUNTO ${String(msg.site)}!`);
          audioFX.playBombBeep();
          setTimeout(() => setRoundBanner(null), 3000);
          break;
        }

        case 'bomb_exploded': {
          audioFX.playExplosion();
          break;
        }

        case 'explosion': {
          audioFX.playExplosion();
          const sphere = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 2.6, 2.6),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.75 })
          );
          sphere.position.set(Number(msg.x), Number(msg.y) + 0.8, Number(msg.z));
          fxGroup.add(sphere);
          activeTracers.push({ mesh: sphere, expiresAt: performance.now() + 260 });
          break;
        }

        case 'chat:msg': {
          const cMsg: ChatMsg = {
            id: `${Date.now()}_${Math.random()}`,
            senderName: String(msg.senderName),
            team: msg.team as Team,
            scope: msg.scope as 'all' | 'team',
            text: String(msg.text),
          };
          setChatMessages((prev) => [...prev.slice(-6), cMsg]);
          break;
        }

        case 'match_over': {
          const payload = msg as unknown as MatchOverPayload;
          setMatchBanner(payload);
          if (document.pointerLockElement) document.exitPointerLock();
          onMatchOver(payload);
          break;
        }
      }
    };

    // 3. Input Handlers (Pointer Lock + WASD + Shoot + Buy + Voice PTT)
    const performShot = () => {
      const g = gameRef.current;
      const now = performance.now();
      if (!g.alive || g.phase === 'freeze' || g.phase === 'round_end' || g.phase === 'match_end') return;
      if (g.reloadingUntil > now) return;

      const w = WEAPONS[g.activeWeapon];
      if (now - g.lastShotAt < w.fireRate * 1000) return;

      if (g.activeWeapon === 'he') {
        g.lastShotAt = now;
        _euler.set(g.pitch, g.yaw, 0, 'YXZ');
        _vec3A.set(0, 0, -1).applyEuler(_euler);
        ws.send(JSON.stringify({ type: 'throw_he', dir: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z } }));
        audioFX.playUiTick(520);
        return;
      }

      if (g.activeWeapon !== 'knife') {
        if (!g.ammoMap.has(g.activeWeapon)) initWeaponAmmo(g.activeWeapon);
        const ammo = g.ammoMap.get(g.activeWeapon)!;
        if (ammo.mag <= 0) {
          // Auto reload
          if (ammo.reserve > 0 && w.reloadTime > 0) {
            g.reloadingUntil = now + w.reloadTime * 1000;
            setReloading(true);
            audioFX.playReload();
          }
          return;
        }
        ammo.mag -= 1;
        setAmmoInMag(ammo.mag);
      }

      g.lastShotAt = now;
      audioFX.playGunshot(g.activeWeapon, 0);

      // Apply recoil kick
      const crouchFactor = g.crouch ? 0.6 : 1;
      const spread = (w.spread + g.spreadAccum) * crouchFactor * (g.scoped ? 0.25 : 1);
      g.recoilPitch = Math.min(0.16, g.recoilPitch + w.recoilKick * 0.55);
      g.spreadAccum = Math.min(0.06, g.spreadAccum + w.recoilKick * 0.35);

      if (g.activeWeapon !== 'knife') {
        muzzleFlashLight.intensity = 4.5;
        setTimeout(() => {
          muzzleFlashLight.intensity = 0;
        }, 45);
      }

      _euler.set(g.pitch + g.recoilPitch * 0.4, g.yaw, 0, 'YXZ');
      _vec3A.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, -1).applyEuler(_euler).normalize();

      const eyeY = g.y + (g.crouch ? 1.15 : 1.62);
      if (g.activeWeapon !== 'knife') {
        spawnTracer(g.x, eyeY - 0.08, g.z, g.x + _vec3A.x * 45, eyeY + _vec3A.y * 45, g.z + _vec3A.z * 45, 0xfde047);
      }

      ws.send(
        JSON.stringify({
          type: 'shoot',
          weaponId: g.activeWeapon,
          origin: { x: g.x, y: eyeY, z: g.z },
          dir: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
        })
      );
    };

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      const g = gameRef.current;
      const sens = 0.0022 * sensitivityRef.current * (g.scoped ? 0.42 : 1);
      g.yaw -= e.movementX * sens;
      g.pitch = Math.max(-1.45, Math.min(1.45, g.pitch - e.movementY * sens));
    };

    const onMouseDown = (e: MouseEvent) => {
      if (gameRef.current.showBuyMenu || gameRef.current.showChatInput || gameRef.current.showSettings) return;
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
        return;
      }
      if (e.button === 0) {
        gameRef.current.mouseDown = true;
        performShot();
      } else if (e.button === 2) {
        const w = WEAPONS[gameRef.current.activeWeapon];
        if (w.hasScope) {
          gameRef.current.scoped = !gameRef.current.scoped;
          setScoped(gameRef.current.scoped);
          audioFX.playUiTick(1100);
        }
      }
    };

    const onMouseUp = (e: MouseEvent) => {
      if (e.button === 0) gameRef.current.mouseDown = false;
    };

    const onContextMenu = (e: MouseEvent) => e.preventDefault();

    const onPointerLockChange = () => {
      setPointerLocked(document.pointerLockElement === renderer.domElement);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const g = gameRef.current;
      if (g.showChatInput) {
        if (e.code === 'Escape') setShowChatInput(false);
        return;
      }

      if (e.code === 'KeyB') {
        setShowBuyMenu((v) => !v);
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
        return;
      }
      if (e.code === 'Enter') {
        setShowChatInput(true);
        return;
      }
      if (e.code === 'KeyV') {
        voice.setPttPressed(true);
        return;
      }

      if (g.showBuyMenu || g.showSettings) return;
      g.keys[e.code] = true;

      if (e.code === 'Digit1') {
        const primary = g.ownedWeapons.find((w) => WEAPONS[w].slot === 1);
        if (primary) switchWeapon(primary);
      } else if (e.code === 'Digit2') {
        const secondary = g.ownedWeapons.find((w) => WEAPONS[w].slot === 2);
        if (secondary) switchWeapon(secondary);
      } else if (e.code === 'Digit3') {
        switchWeapon('knife');
      } else if (e.code === 'Digit4') {
        if (g.ownedWeapons.includes('he')) switchWeapon('he');
      } else if (e.code === 'KeyF') {
        g.inspectUntil = performance.now() + 1400;
      } else if (e.code === 'KeyR') {
        const w = WEAPONS[g.activeWeapon];
        if (!g.ammoMap.has(g.activeWeapon)) initWeaponAmmo(g.activeWeapon);
        const ammo = g.ammoMap.get(g.activeWeapon)!;
        if (w.reloadTime > 0 && ammo.mag < w.magSize && ammo.reserve > 0 && g.reloadingUntil <= performance.now()) {
          g.reloadingUntil = performance.now() + w.reloadTime * 1000;
          setReloading(true);
          audioFX.playReload();
        }
      } else if (e.code === 'KeyE') {
        // Plant or start defuse
        if (g.myTeam === 'T' && g.bomb.status === 'none') {
          ws.send(JSON.stringify({ type: 'plant_bomb' }));
        } else if (g.myTeam === 'CT' && g.bomb.status === 'planted' && !g.defusingHeld) {
          g.defusingHeld = true;
          ws.send(JSON.stringify({ type: 'defuse_start' }));
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      gameRef.current.keys[e.code] = false;
      if (e.code === 'Tab') setShowScoreboard(false);
      if (e.code === 'KeyV') voice.setPttPressed(false);
      if (e.code === 'KeyE' && gameRef.current.defusingHeld) {
        gameRef.current.defusingHeld = false;
        ws.send(JSON.stringify({ type: 'defuse_cancel' }));
      }
    };

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);

    // 4. Local Movement Collision Helper
    const resolveLocalMove = (nx: number, nz: number, py: number): { x: number; z: number } => {
      const mDef = MAPS[gameRef.current.mapId];
      const rad = 0.48;
      let rx = Math.max(mDef.bounds.minX + rad, Math.min(mDef.bounds.maxX - rad, nx));
      let rz = Math.max(mDef.bounds.minZ + rad, Math.min(mDef.bounds.maxZ - rad, nz));

      for (const b of mDef.blocks) {
        if (py >= b.y + b.h / 2 - 0.12 || py + 1.75 <= b.y - b.h / 2) continue;
        const minX = b.x - b.w / 2;
        const maxX = b.x + b.w / 2;
        const minZ = b.z - b.d / 2;
        const maxZ = b.z + b.d / 2;
        const cx = Math.max(minX, Math.min(rx, maxX));
        const cz = Math.max(minZ, Math.min(rz, maxZ));
        const dx = rx - cx;
        const dz = rz - cz;
        const dSq = dx * dx + dz * dz;
        if (dSq < rad * rad) {
          const d = Math.sqrt(dSq) || 0.001;
          rx += (dx / d) * (rad - d);
          rz += (dz / d) * (rad - d);
        }
      }
      return { x: rx, z: rz };
    };

    const getFloorHeightAt = (px: number, pz: number, py: number): number => {
      const mDef = MAPS[gameRef.current.mapId];
      let floorY = 0;
      for (const b of mDef.blocks) {
        const top = b.y + b.h / 2;
        if (top <= py + 0.55 && top > floorY) {
          if (px >= b.x - b.w / 2 - 0.3 && px <= b.x + b.w / 2 + 0.3 && pz >= b.z - b.d / 2 - 0.3 && pz <= b.z + b.d / 2 + 0.3) {
            floorY = top;
          }
        }
      }
      return floorY;
    };

    // 5. Game Loop
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let lastNetSend = 0;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.05, clock.getDelta());
      const now = performance.now();
      const g = gameRef.current;

      // Update FOV for AWP Scope
      const targetFov = g.scoped ? 26 : 75;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
        camera.updateProjectionMatrix();
      }

      // Reload completion check
      if (g.reloadingUntil > 0 && now >= g.reloadingUntil) {
        g.reloadingUntil = 0;
        setReloading(false);
        const w = WEAPONS[g.activeWeapon];
        const ammo = g.ammoMap.get(g.activeWeapon);
        if (ammo) {
          const need = w.magSize - ammo.mag;
          const take = Math.min(need, ammo.reserve);
          ammo.mag += take;
          ammo.reserve -= take;
          setAmmoInMag(ammo.mag);
          setAmmoReserve(ammo.reserve);
        }
      }

      // Auto-fire for automatic weapons
      if (g.mouseDown && WEAPONS[g.activeWeapon].auto && document.pointerLockElement === renderer.domElement) {
        performShot();
      }

      // Decay recoil & spread
      g.recoilPitch = THREE.MathUtils.damp(g.recoilPitch, 0, 12, dt);
      g.spreadAccum = THREE.MathUtils.damp(g.spreadAccum, 0, 8, dt);

      // Local Physics & Movement
      let moving = false;
      if (g.alive && g.phase !== 'freeze' && g.phase !== 'round_end' && g.phase !== 'match_end') {
        const k = g.keys;
        g.crouch = Boolean(k['ControlLeft'] || k['KeyC']);
        const walking = Boolean(k['ShiftLeft']);

        let fwd = (k['KeyW'] ? 1 : 0) - (k['KeyS'] ? 1 : 0);
        let strafe = (k['KeyD'] ? 1 : 0) - (k['KeyA'] ? 1 : 0);
        if (fwd !== 0 || strafe !== 0) {
          moving = true;
          const len = Math.hypot(fwd, strafe);
          fwd /= len;
          strafe /= len;

          const baseSpeed = 6.6 * WEAPONS[g.activeWeapon].moveMult;
          const speed = baseSpeed * (g.crouch ? 0.56 : walking ? 0.65 : 1.0);
          const sinY = Math.sin(g.yaw);
          const cosY = Math.cos(g.yaw);
          const vx = (-sinY * fwd + cosY * strafe) * speed * dt;
          const vz = (-cosY * fwd - sinY * strafe) * speed * dt;
          const res = resolveLocalMove(g.x + vx, g.z + vz, g.y);
          g.x = res.x;
          g.z = res.z;

          if (g.grounded && !walking && !g.crouch && now - g.lastFootstepAt > 360) {
            g.lastFootstepAt = now;
            audioFX.playFootstep();
          }
        }

        if (k['Space'] && g.grounded) {
          g.vy = 6.6;
          g.grounded = false;
        }
        g.vy -= 18.5 * dt;
        g.y += g.vy * dt;
        const floorY = getFloorHeightAt(g.x, g.z, g.y);
        if (g.y <= floorY) {
          g.y = floorY;
          g.vy = 0;
          g.grounded = true;
        }
      }

      // Objective Hint check
      const mDef = MAPS[g.mapId];
      if ((g.mode === 'defusal' || g.mode === 'competitive') && g.alive) {
        if (g.myTeam === 'T' && g.bomb.status === 'none') {
          const nearSite =
            Math.hypot(g.x - mDef.siteA.x, g.z - mDef.siteA.z) <= mDef.siteA.radius ||
            Math.hypot(g.x - mDef.siteB.x, g.z - mDef.siteB.z) <= mDef.siteB.radius;
          setObjectiveHint(nearSite ? 'Mantén o pulsa [E] para plantar la Bomba C4' : null);
        } else if (g.myTeam === 'CT' && g.bomb.status === 'planted') {
          const nearBomb = Math.hypot(g.x - g.bomb.x, g.z - g.bomb.z) <= 3.1;
          setObjectiveHint(nearBomb ? 'Mantén [E] 4s para desactivar la Bomba C4' : null);
        } else {
          setObjectiveHint(null);
        }
      } else {
        setObjectiveHint(null);
      }

      // Update camera transform
      const eyeOffset = g.crouch ? 1.15 : 1.62;
      camera.position.set(g.x, g.y + eyeOffset, g.z);
      _euler.set(g.pitch + g.recoilPitch, g.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);

      // Update First-Person Viewmodel
      const eqSkin = profile.equippedSkins[g.activeWeapon];
      if (currentVmWeapon !== g.activeWeapon || currentVmSkin !== eqSkin) {
        rebuildViewmodel(g.activeWeapon, eqSkin);
      }
      vmRoot.visible = g.alive && !g.scoped;
      if (vmRoot.visible) {
        const bob = moving && g.grounded ? Math.sin(now * 0.012) * 0.014 : Math.sin(now * 0.002) * 0.003;
        const kickBack = Math.min(0.12, g.recoilPitch * 0.9);
        const reloadDip = g.reloadingUntil > now ? -0.18 * Math.sin(((g.reloadingUntil - now) / 1000) * Math.PI) : 0;
        const inspectSpin = g.inspectUntil > now ? Math.sin(((g.inspectUntil - now) / 1400) * Math.PI) * 0.65 : 0;
        vmRoot.position.set(moving ? Math.cos(now * 0.006) * 0.008 : 0, bob + reloadDip, kickBack);
        vmRoot.rotation.set(g.recoilPitch * 1.4, inspectSpin, inspectSpin * 0.4);
      }

      // Bomb LED blink & beep
      if (g.bomb.status === 'planted') {
        const rem = Math.max(0.1, (g.bomb.explodeAt - Date.now()) / 1000);
        const interval = rem < 5 ? 180 : rem < 15 ? 420 : 850;
        if (now - g.lastBombBeepAt > interval) {
          g.lastBombBeepAt = now;
          audioFX.playBombBeep();
          (c4Led.material as THREE.MeshBasicMaterial).color.setHex(0xffffff);
          setTimeout(() => (c4Led.material as THREE.MeshBasicMaterial).color.setHex(0xef4444), 70);
        }
      }

      // Sync Remote Players & Bots
      for (const rp of g.remotePlayers.values()) {
        let rig = avatarRigs.get(rp.id);
        if (!rig) {
          rig = buildPlayerRig(rp.team);
          actorsGroup.add(rig.root);
          avatarRigs.set(rp.id, rig);
        }
        rig.root.visible = rp.alive;
        if (!rp.alive) continue;

        const prevX = rig.root.position.x;
        const prevZ = rig.root.position.z;
        rig.root.position.lerp(_vec3A.set(rp.x, rp.y, rp.z), 0.35);
        rig.root.rotation.y = rp.yaw;
        rig.root.scale.y = rp.crouch ? 0.72 : 1.0;
        rig.headGroup.rotation.x = rp.pitch * 0.7;
        rig.rightArmGroup.rotation.x = rp.pitch * 0.6;

        const speedMoved = Math.hypot(rig.root.position.x - prevX, rig.root.position.z - prevZ);
        if (speedMoved > 0.01) {
          const swing = Math.sin(now * 0.014) * 0.55;
          rig.leftLeg.rotation.x = swing;
          rig.rightLeg.rotation.x = -swing;
        } else {
          rig.leftLeg.rotation.x *= 0.85;
          rig.rightLeg.rotation.x *= 0.85;
        }

        const rSkin = rp.skins?.[rp.activeWeapon];
        if (rig.currentWeaponId !== rp.activeWeapon || rig.currentSkinId !== rSkin) {
          while (rig.weaponMount.children.length > 0) rig.weaponMount.remove(rig.weaponMount.children[0]);
          const wm = buildWeaponMesh(rp.activeWeapon, rSkin);
          wm.scale.setScalar(0.85);
          rig.weaponMount.add(wm);
          rig.currentWeaponId = rp.activeWeapon;
          rig.currentSkinId = rSkin;
        }
      }

      // Sync Grenade Meshes
      const activeGIds = new Set<string>();
      for (const gr of g.grenades) {
        activeGIds.add(gr.id);
        let gm = grenadeMeshes.get(gr.id);
        if (!gm) {
          gm = new THREE.Mesh(
            new THREE.BoxGeometry(0.22, 0.26, 0.22),
            new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.4 })
          );
          fxGroup.add(gm);
          grenadeMeshes.set(gr.id, gm);
        }
        gm.position.set(gr.x, gr.y, gr.z);
        gm.rotation.x += dt * 8;
        gm.rotation.z += dt * 6;
      }
      for (const [id, gm] of grenadeMeshes) {
        if (!activeGIds.has(id)) {
          fxGroup.remove(gm);
          grenadeMeshes.delete(id);
        }
      }

      // Cleanup expired tracers
      for (let i = activeTracers.length - 1; i >= 0; i--) {
        if (now >= activeTracers[i].expiresAt) {
          fxGroup.remove(activeTracers[i].mesh);
          activeTracers[i].mesh.geometry.dispose();
          activeTracers.splice(i, 1);
        }
      }

      // Send movement state to server at 25Hz
      if (ws.readyState === WebSocket.OPEN && g.myId && now - lastNetSend > 40) {
        lastNetSend = now;
        ws.send(
          JSON.stringify({
            type: 'move',
            x: g.x,
            y: g.y,
            z: g.z,
            yaw: g.yaw,
            pitch: g.pitch,
            crouch: g.crouch,
            activeWeapon: g.activeWeapon,
          })
        );
      }

      // Draw Tactical Radar Minimap
      const radar = radarCanvasRef.current;
      if (radar) {
        const rctx = radar.getContext('2d');
        if (rctx) {
          const rs = radar.width;
          rctx.clearRect(0, 0, rs, rs);
          rctx.fillStyle = 'rgba(11, 14, 20, 0.88)';
          rctx.fillRect(0, 0, rs, rs);
          const scale = rs / 92;
          const cx = rs / 2;
          const cy = rs / 2;

          // Map blocks
          rctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
          for (const b of mDef.blocks) {
            rctx.fillRect(cx + (b.x - b.w / 2) * scale, cy + (b.z - b.d / 2) * scale, b.w * scale, b.d * scale);
          }

          // Sites A & B
          rctx.font = 'bold 10px Chakra Petch, sans-serif';
          rctx.fillStyle = '#F59E0B';
          rctx.fillText('A', cx + mDef.siteA.x * scale - 4, cy + mDef.siteA.z * scale + 3);
          rctx.fillStyle = '#38BDF8';
          rctx.fillText('B', cx + mDef.siteB.x * scale - 4, cy + mDef.siteB.z * scale + 3);

          // Teammates
          for (const rp of g.remotePlayers.values()) {
            if (!rp.alive || rp.team !== g.myTeam) continue;
            rctx.fillStyle = rp.team === 'CT' ? '#38BDF8' : '#F59E0B';
            rctx.beginPath();
            rctx.arc(cx + rp.x * scale, cy + rp.z * scale, 3, 0, Math.PI * 2);
            rctx.fill();
          }

          // Bomb if planted
          if (g.bomb.status === 'planted') {
            rctx.fillStyle = '#EF4444';
            rctx.fillRect(cx + g.bomb.x * scale - 3, cy + g.bomb.z * scale - 3, 6, 6);
          }

          // Self arrow
          rctx.save();
          rctx.translate(cx + g.x * scale, cy + g.z * scale);
          rctx.rotate(-g.yaw);
          rctx.fillStyle = '#22C55E';
          rctx.beginPath();
          rctx.moveTo(0, -5);
          rctx.lineTo(4, 4);
          rctx.lineTo(-4, 4);
          rctx.closePath();
          rctx.fill();
          rctx.restore();
        }
      }

      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearInterval(pingInterval);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      window.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      ws.close();
      voice.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [roomId, password, preferredTeam, profile.uid, profile.username, profile.clanTag, profile.mmr, profile.equippedSkins, initWeaponAmmo, switchWeapon, onMatchOver]);

  const speakingPlayers = playersList.filter((p) => p.speaking);
  const ctPlayers = playersList.filter((p) => p.team === 'CT').sort((a, b) => b.kills - a.kills);
  const tPlayers = playersList.filter((p) => p.team === 'T').sort((a, b) => b.kills - a.kills);

  const buyableWeapons: WeaponId[] = ['usp', 'glock', 'deagle', 'mp5', 'p90', 'ak47', 'm4a1', 'awp', 'he'];

  return (
    <div className="fixed inset-0 bg-[#0B0E14] select-none overflow-hidden">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Red Damage Vignette */}
      {damageFlash && (
        <div className="pointer-events-none fixed inset-0 border-[18px] border-red-600/50 bg-red-600/15 transition-opacity" />
      )}

      {/* AWP Sniper Scope Overlay */}
      {scoped && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="w-full h-full bg-black/75 flex items-center justify-center">
            <div className="relative w-[70vh] h-[70vh] rounded-full border-4 border-black bg-transparent shadow-[0_0_0_100vmax_rgba(0,0,0,0.94)]">
              <div className="absolute inset-x-0 top-1/2 h-[1.5px] bg-black/90" />
              <div className="absolute inset-y-0 left-1/2 w-[1.5px] bg-black/90" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500" />
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Center Crosshair & Hitmarker */}
      {!scoped && alive && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div className="relative w-8 h-8 flex items-center justify-center">
            <div className="absolute w-2.5 h-[2px] -left-0.5" style={{ backgroundColor: crosshairColor }} />
            <div className="absolute w-2.5 h-[2px] -right-0.5" style={{ backgroundColor: crosshairColor }} />
            <div className="absolute h-2.5 w-[2px] -top-0.5" style={{ backgroundColor: crosshairColor }} />
            <div className="absolute h-2.5 w-[2px] -bottom-0.5" style={{ backgroundColor: crosshairColor }} />
            {hitMarker !== 'none' && (
              <div
                className={`absolute w-5 h-5 rotate-45 border-2 ${
                  hitMarker === 'head' ? 'border-red-500 scale-125' : 'border-white'
                }`}
              />
            )}
          </div>
        </div>
      )}

      {/* Top-Left Tactical Radar & Server Info */}
      <div className="fixed top-4 left-4 z-10 flex flex-col gap-2 pointer-events-none">
        <div className="relative border border-white/15 bg-[#0B0E14]/80 rounded-lg overflow-hidden">
          <canvas ref={radarCanvasRef} width={152} height={152} className="block" />
          <div className="px-2 py-1 text-[11px] font-mono-num text-slate-300 border-t border-white/10 flex items-center justify-between">
            <span className="truncate max-w-[100px]">{MAPS[mapId].name}</span>
            <span className="text-emerald-400">{pingMs}ms</span>
          </div>
        </div>
      </div>

      {/* Top-Center Match Score & Round Timer */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-10 pointer-events-none flex flex-col items-center gap-1.5">
        <div className="flex items-center bg-[#121721]/90 border border-white/15 rounded-lg overflow-hidden shadow-lg">
          <div className="px-4 py-1.5 bg-sky-500/20 border-r border-white/10 text-center">
            <div className="text-[10px] text-sky-300 font-semibold">CT</div>
            <div className="text-xl font-display font-bold text-white font-mono-num">{roundCT}</div>
          </div>
          <div className="px-5 py-1.5 text-center min-w-[92px]">
            {bombStatus === 'planted' ? (
              <div className="flex flex-col items-center text-red-400">
                <Bomb className="w-4 h-4 mb-0.5" />
                <span className="text-sm font-mono-num font-bold">{bombTimerSec}s · {bombSite}</span>
              </div>
            ) : (
              <>
                <div className="text-[10px] text-slate-400 uppercase">{phase === 'freeze' ? 'Compra' : mode}</div>
                <div className="text-xl font-display font-bold text-amber-400 font-mono-num">
                  {Math.floor(timeLeftSec / 60)}:{String(timeLeftSec % 60).padStart(2, '0')}
                </div>
              </>
            )}
          </div>
          <div className="px-4 py-1.5 bg-amber-500/20 border-l border-white/10 text-center">
            <div className="text-[10px] text-amber-300 font-semibold">T</div>
            <div className="text-xl font-display font-bold text-white font-mono-num">{roundT}</div>
          </div>
        </div>

        {roundBanner && (
          <div className="px-5 py-2 bg-[#0B0E14]/95 border border-amber-500/60 text-amber-300 font-display font-bold text-sm tracking-wide rounded-md">
            {roundBanner}
          </div>
        )}
        {objectiveHint && (
          <div className="px-4 py-1.5 bg-amber-500 text-black font-semibold text-xs rounded">
            {objectiveHint}
          </div>
        )}
      </div>

      {/* Top-Right Killfeed & Action Buttons */}
      <div className="fixed top-4 right-4 z-10 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <button
            onClick={toggleVoice}
            className={`px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              micStatus === 'ready'
                ? isSpeaking
                  ? 'bg-emerald-500 text-black border-emerald-400'
                  : 'bg-[#121721]/90 text-emerald-400 border-emerald-500/40'
                : 'bg-[#121721]/90 text-slate-300 border-white/15 hover:border-amber-500/50'
            }`}
            title="Activar/Desactivar Chat de Voz"
          >
            {micStatus === 'ready' ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            <span>{micStatus === 'ready' ? (pttMode ? 'Voz [V]' : 'Voz Activa') : 'Activar Voz'}</span>
          </button>

          <button
            onClick={() => setShowBuyMenu((v) => !v)}
            className="px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 bg-[#121721]/90 text-amber-400 border border-white/15 hover:border-amber-500/50"
          >
            <ShoppingCart className="w-3.5 h-3.5" />
            <span>Tienda [B]</span>
          </button>

          <button
            onClick={() => setShowSettings((v) => !v)}
            className="p-1.5 rounded bg-[#121721]/90 text-slate-300 border border-white/15 hover:text-white"
            title="Ajustes"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={onExit}
            className="px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 bg-red-950/80 text-red-300 border border-red-500/30 hover:bg-red-900"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Salir</span>
          </button>
        </div>

        <div className="flex flex-col items-end gap-1 pointer-events-none mt-1">
          {killFeed.map((kf) => (
            <div
              key={kf.id}
              className="px-2.5 py-1 rounded bg-[#0B0E14]/85 border border-white/10 text-xs flex items-center gap-2"
            >
              <span className={kf.attackerTeam === 'CT' ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {kf.attackerName}
              </span>
              <span className="text-slate-400 text-[11px]">
                [{WEAPONS[kf.weaponId].name}]{kf.headshot ? ' HS' : ''}
              </span>
              <span className={kf.victimTeam === 'CT' ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom-Left Health, Armor, Money & Voice Activity */}
      <div className="fixed bottom-4 left-4 z-10 flex flex-col gap-2 pointer-events-none">
        {(speakingPlayers.length > 0 || isSpeaking) && (
          <div className="flex flex-col gap-1">
            {isSpeaking && (
              <div className="px-2.5 py-1 rounded bg-emerald-500/90 text-black text-xs font-bold flex items-center gap-1.5 w-fit">
                <Mic className="w-3 h-3" /> {profile.username} (Tú)
              </div>
            )}
            {speakingPlayers
              .filter((p) => p.id !== myId)
              .map((p) => (
                <div
                  key={p.id}
                  className="px-2.5 py-1 rounded bg-[#121721]/90 border border-emerald-500/50 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 w-fit"
                >
                  <Mic className="w-3 h-3" /> {p.name}
                </div>
              ))}
          </div>
        )}

        {/* Chat Feed */}
        <div className="flex flex-col gap-1 max-w-xs">
          {chatMessages.map((c) => (
            <div key={c.id} className="px-2 py-0.5 rounded bg-[#0B0E14]/75 text-xs">
              <span className="text-slate-400 mr-1">{c.scope === 'team' ? '[EQUIPO]' : '[TODOS]'}</span>
              <span className={c.team === 'CT' ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {c.senderName}:
              </span>{' '}
              <span className="text-slate-100">{c.text}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 px-4 py-2.5 rounded-lg bg-[#121721]/90 border border-white/15">
          <div>
            <div className="text-[10px] text-slate-400">SALUD</div>
            <div className={`text-2xl font-display font-bold font-mono-num ${hp > 35 ? 'text-white' : 'text-red-500'}`}>
              {hp}
            </div>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="flex items-center gap-1.5">
            <Shield className={`w-4 h-4 ${helmet ? 'text-sky-400' : 'text-slate-400'}`} />
            <div className="text-xl font-display font-bold text-slate-200 font-mono-num">{armor}</div>
          </div>
          <div className="w-px h-8 bg-white/10" />
          <div className="text-xl font-display font-bold text-emerald-400 font-mono-num">${money}</div>
        </div>
      </div>

      {/* Bottom-Right Weapon & Ammo */}
      <div className="fixed bottom-4 right-4 z-10 flex flex-col items-end gap-2 pointer-events-none">
        <div className="flex items-center gap-1.5">
          {ownedWeapons.map((wId) => (
            <div
              key={wId}
              className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                activeWeapon === wId
                  ? 'bg-amber-500 text-black border-amber-400'
                  : 'bg-[#121721]/85 text-slate-300 border-white/10'
              }`}
            >
              {WEAPONS[wId].slot}. {WEAPONS[wId].name}
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 rounded-lg bg-[#121721]/90 border border-white/15 flex items-baseline gap-2">
          <span className="text-xs text-amber-400 font-semibold mr-2">{WEAPONS[activeWeapon].name}</span>
          {activeWeapon === 'knife' ? (
            <span className="text-lg font-display font-bold text-slate-200">∞</span>
          ) : reloading ? (
            <span className="text-sm font-display font-bold text-amber-400">RECARGANDO...</span>
          ) : (
            <>
              <span className="text-2xl font-display font-bold text-white font-mono-num">{ammoInMag}</span>
              <span className="text-sm text-slate-400 font-mono-num">/ {ammoReserve}</span>
            </>
          )}
        </div>
      </div>

      {/* Click-to-Lock Prompt when unlocked and no modal open */}
      {connected && !pointerLocked && !showBuyMenu && !showSettings && !showChatInput && !matchBanner && (
        <div
          onClick={() => mountRef.current?.querySelector('canvas')?.requestPointerLock?.()}
          className="fixed inset-0 z-20 flex items-center justify-center bg-black/45 cursor-pointer"
        >
          <div className="px-8 py-6 rounded-xl bg-[#121721] border border-amber-500/50 text-center max-w-md shadow-2xl">
            <Crosshair className="w-10 h-10 text-amber-400 mx-auto mb-3" />
            <h2 className="text-xl font-display font-bold text-white mb-1">{roomName}</h2>
            <p className="text-sm text-slate-300 mb-4">
              Haz clic en cualquier lugar para apuntar y disparar.
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs text-slate-400 text-left bg-[#0B0E14] p-3 rounded-lg border border-white/10">
              <span>WASD · Moverse</span>
              <span>Clic Izq · Disparar</span>
              <span>Clic Der · Mira AWP</span>
              <span>R · Recargar</span>
              <span>1 / 2 / 3 / 4 · Armas</span>
              <span>B · Tienda CS</span>
              <span>E · Plantar / Desactivar</span>
              <span>V · Chat de Voz</span>
              <span>F · Inspeccionar Skin</span>
              <span>Tab · Marcador</span>
            </div>
          </div>
        </div>
      )}

      {/* Spectator / Dead Banner */}
      {connected && !alive && !matchBanner && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-10 px-5 py-2 rounded bg-red-950/90 border border-red-500/40 text-red-200 text-sm font-semibold">
          {mode === 'tdm' || mode === 'gungame' ? 'Eliminado · Reapareciendo en 2.5s...' : 'Eliminado · Esperando siguiente ronda'}
        </div>
      )}

      {/* Buy Menu [B] */}
      {showBuyMenu && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-3xl bg-[#121721] border border-white/15 rounded-xl p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/10">
              <div>
                <h2 className="text-xl font-display font-bold text-white">Armería Táctica de Partida</h2>
                <p className="text-xs text-slate-400">
                  Equipo {myTeam === 'CT' ? 'Antiterrorista' : 'Terrorista'} · Fondos disponibles:{' '}
                  <span className="text-emerald-400 font-mono-num font-bold">${money}</span>
                </p>
              </div>
              <button
                onClick={() => setShowBuyMenu(false)}
                className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Cerrar [B]
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
              {buyableWeapons.map((wId) => {
                const w = WEAPONS[wId];
                const canAfford = money >= w.price;
                const alreadyOwned = ownedWeapons.includes(wId);
                return (
                  <button
                    key={wId}
                    disabled={!canAfford}
                    onClick={() => buyItem(wId)}
                    className={`p-3 rounded-lg border text-left transition-colors ${
                      alreadyOwned
                        ? 'bg-amber-500/15 border-amber-500/60'
                        : canAfford
                        ? 'bg-[#0B0E14] border-white/10 hover:border-amber-500/50'
                        : 'bg-[#0B0E14]/40 border-white/5 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-display font-bold text-white">{w.name}</span>
                      <span className="text-xs font-mono-num text-emerald-400 font-bold">${w.price}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {w.category} · Daño {w.damage}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <button
                disabled={money < 650}
                onClick={() => buyItem('kevlar')}
                className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-sky-400/50 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="text-sm font-semibold text-white">Chaleco Kevlar (100)</span>
                <span className="text-xs font-mono-num text-emerald-400 font-bold">$650</span>
              </button>
              <button
                disabled={money < 1000}
                onClick={() => buyItem('helmet')}
                className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-sky-400/50 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="text-sm font-semibold text-white">Kevlar + Casco Táctico</span>
                <span className="text-xs font-mono-num text-emerald-400 font-bold">$1000</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scoreboard [Tab] */}
      {showScoreboard && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-3xl bg-[#121721]/95 border border-white/15 rounded-xl p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/10">
              <span className="font-display font-bold text-lg text-white">{roomName}</span>
              <span className="text-xs text-slate-400 font-mono-num">
                CT {roundCT} — {roundT} T · Ping {pingMs}ms
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                { title: 'Antiterroristas (CT)', list: ctPlayers, color: 'text-sky-400' },
                { title: 'Terroristas (T)', list: tPlayers, color: 'text-amber-400' },
              ].map((teamGroup) => (
                <div key={teamGroup.title} className="bg-[#0B0E14] rounded-lg border border-white/10 p-3">
                  <div className={`text-xs font-bold mb-2 ${teamGroup.color}`}>{teamGroup.title}</div>
                  <div className="space-y-1.5">
                    {teamGroup.list.map((p) => {
                      const rank = getRankForMmr(p.mmr);
                      const isMuted = voiceRef.current?.isPeerMuted(p.id);
                      return (
                        <div key={p.id} className="flex items-center justify-between text-xs py-1 border-b border-white/5 last:border-0">
                          <div className="flex items-center gap-2 truncate">
                            <span className="text-[10px] font-semibold" style={{ color: rank.color }}>
                              {rank.name}
                            </span>
                            <span className={`truncate ${p.alive ? 'text-white' : 'text-slate-500 line-through'}`}>
                              {p.clanTag ? `[${p.clanTag}] ` : ''}
                              {p.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-3 font-mono-num text-slate-300 shrink-0">
                            <span>
                              {p.kills}/{p.deaths}
                            </span>
                            {!p.isBot && p.id !== myId && (
                              <button
                                onClick={() => voiceRef.current?.togglePeerMute(p.id)}
                                className="text-slate-400 hover:text-white pointer-events-auto"
                                title="Silenciar jugador"
                              >
                                {isMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5" />}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* In-Game Text Chat Input [Enter] */}
      {showChatInput && (
        <div className="fixed bottom-24 left-4 z-30 flex items-center gap-2 bg-[#121721] border border-amber-500/50 rounded-lg p-2">
          <button
            onClick={() => setChatScope((s) => (s === 'all' ? 'team' : 'all'))}
            className="px-2 py-1 rounded bg-slate-800 text-xs font-semibold text-amber-400"
          >
            {chatScope === 'all' ? 'Todos' : 'Equipo'}
          </button>
          <input
            autoFocus
            value={chatText}
            onChange={(e) => setChatText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') sendChat();
            }}
            placeholder="Escribe un mensaje..."
            className="bg-transparent text-sm text-white outline-none w-60"
          />
          <button onClick={sendChat} className="p-1.5 rounded bg-amber-500 text-black">
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#121721] border border-white/15 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-display font-bold text-white">Ajustes de Combate y Voz</h3>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Sensibilidad del Ratón ({sensitivity.toFixed(1)}x)
              </label>
              <input
                type="range"
                min="0.3"
                max="2.5"
                step="0.1"
                value={sensitivity}
                onChange={(e) => setSensitivity(Number(e.target.value))}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Color de Mira</label>
              <div className="flex gap-2">
                {['#22D3EE', '#22C55E', '#F59E0B', '#EF4444', '#FFFFFF'].map((c) => (
                  <button
                    key={c}
                    onClick={() => setCrosshairColor(c)}
                    className={`w-7 h-7 rounded border-2 ${crosshairColor === c ? 'border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-white/10">
              <span className="text-sm text-slate-200">Modo de Micrófono</span>
              <button
                onClick={() => {
                  const next = !pttMode;
                  setPttMode(next);
                  voiceRef.current?.setPushToTalk(next);
                }}
                className="px-3 py-1.5 rounded bg-slate-800 text-xs font-semibold text-amber-400"
              >
                {pttMode ? 'Pulsar para hablar [V]' : 'Micrófono Abierto'}
              </button>
            </div>

            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-200">Audio del Juego</span>
              <button
                onClick={() => {
                  const next = !soundMuted;
                  setSoundMuted(next);
                  audioFX.muted = next;
                }}
                className="px-3 py-1.5 rounded bg-slate-800 text-xs font-semibold text-slate-200"
              >
                {soundMuted ? 'Silenciado' : 'Activo'}
              </button>
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
              <button
                onClick={() => setShowSettings(false)}
                className="px-4 py-2 rounded bg-amber-500 text-black text-xs font-bold"
              >
                Volver a la Partida
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Match Over Summary Modal */}
      {matchBanner && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-4">
          <div className="w-full max-w-md bg-[#121721] border border-amber-500/50 rounded-xl p-6 text-center space-y-4">
            <Trophy className={`w-12 h-12 mx-auto ${matchBanner.won ? 'text-amber-400' : 'text-slate-400'}`} />
            <div>
              <h2 className="text-2xl font-display font-bold text-white">
                {matchBanner.won ? '¡VICTORIA DE EQUIPO!' : 'DERROTA'}
              </h2>
              <p className="text-xs text-slate-400">
                {MAPS[matchBanner.mapId].name} · {matchBanner.mode.toUpperCase()}
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2 bg-[#0B0E14] p-3 rounded-lg border border-white/10 text-xs">
              <div>
                <div className="text-slate-400">K / D</div>
                <div className="text-base font-bold text-white font-mono-num">
                  {matchBanner.stats.kills} / {matchBanner.stats.deaths}
                </div>
              </div>
              <div>
                <div className="text-slate-400">MMR</div>
                <div className={`text-base font-bold font-mono-num ${matchBanner.stats.mmrDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                  {matchBanner.stats.mmrDelta >= 0 ? `+${matchBanner.stats.mmrDelta}` : matchBanner.stats.mmrDelta}
                </div>
              </div>
              <div>
                <div className="text-slate-400">CuboCoins</div>
                <div className="text-base font-bold text-amber-400 font-mono-num">+{matchBanner.stats.coinsEarned}</div>
              </div>
            </div>

            <button
              onClick={onExit}
              className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm"
            >
              Volver al Lobby
            </button>
          </div>
        </div>
      )}

      {/* Connection Error Modal */}
      {joinError && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
          <div className="bg-[#121721] border border-red-500/40 rounded-xl p-6 max-w-sm text-center space-y-4">
            <p className="text-red-300 font-semibold">{joinError}</p>
            <button onClick={onExit} className="px-5 py-2 rounded bg-slate-800 text-white text-sm font-semibold">
              Regresar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
