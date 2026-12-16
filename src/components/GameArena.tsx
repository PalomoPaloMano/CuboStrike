import React, { useEffect, useRef, useState, useCallback } from 'react';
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
  Sliders,
  Users,
  MessageSquare,
  Monitor,
  Smartphone,
  Tablet,
  RotateCw,
  Repeat,
  X,
  Copy,
  CheckCheck,
} from 'lucide-react';
import {
  GUN_GAME_ORDER,
  MAPS,
  WEAPONS,
  STARTING_MATCH_MONEY,
  getCharacterById,
  getRankForMmr,
  type GameMode,
  type MapId,
  type Team,
  type WeaponId,
} from '../shared/gameData';
import {
  formatKeyCode,
  type ControlsSettings,
  type MobileControlId,
} from '../client/controlsConfig';
import { shouldShowMobileHud, useDeviceProfile, triggerAndroidHaptic } from '../client/deviceInfo';
import { getBlockMaterial, createSiteDecalTexture } from '../client/voxelMaterials';
import {
  buildC4BombMesh,
  buildPlayerRig,
  buildThrownGrenadeMesh,
  buildWeaponMesh,
  type PlayerAvatarRig,
} from '../client/voxelModels';
import { audioFX } from '../client/audio';
import { VoiceChatManager } from '../client/voiceChat';
import {
  getAuthIdToken,
  isCreatorProfile,
  type PlayerProfile,
} from '../client/firebaseService';
import { ControlsEditor } from './ControlsEditor';
import { CreatorBadge, TagBadge } from './PlayerAvatar';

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
  controlsSettings: ControlsSettings;
  onUpdateControls: (next: ControlsSettings) => void;
  onMatchOver: (payload: MatchOverPayload) => void;
  onExit: () => void;
}

interface RemotePlayerSnapshot {
  id: string;
  numericUid?: number;
  characterId?: string;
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
  gunGameLevel: number;
  speaking: boolean;
}

interface KillFeedEntry {
  id: string;
  attackerName: string;
  attackerTag?: string;
  attackerTeam: Team;
  attackerIsCreator?: boolean;
  victimName: string;
  victimTag?: string;
  victimTeam: Team;
  victimIsCreator?: boolean;
  weaponId: WeaponId;
  headshot: boolean;
}

interface ChatMsg {
  id: string;
  senderName: string;
  senderTag?: string;
  senderIsCreator?: boolean;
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

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export function GameArena({
  roomId,
  roomName,
  password,
  preferredTeam,
  profile,
  controlsSettings,
  onUpdateControls,
  onMatchOver,
  onExit,
}: GameArenaProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const radarCanvasRef = useRef<HTMLCanvasElement>(null);

  const [connected, setConnected] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [pointerLocked, setPointerLocked] = useState(false);
  const [showBuyMenu, setShowBuyMenu] = useState(false);
  const [buyTab, setBuyTab] = useState<'rifles' | 'smg' | 'pistols' | 'utility'>('rifles');
  const [showScoreboard, setShowScoreboard] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showControlsEditor, setShowControlsEditor] = useState(false);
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
  const [money, setMoney] = useState(STARTING_MATCH_MONEY);
  const [alive, setAlive] = useState(true);
  const [activeWeapon, setActiveWeapon] = useState<WeaponId>('usp');
  const [ownedWeapons, setOwnedWeapons] = useState<WeaponId[]>(['usp', 'knife']);
  const [ammoInMag, setAmmoInMag] = useState(12);
  const [ammoReserve, setAmmoReserve] = useState(36);
  const [reloading, setReloading] = useState(false);
  const [reloadProgress, setReloadProgress] = useState(0);
  const [gunGameLevel, setGunGameLevel] = useState(0);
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
  const [hitDamageBadge, setHitDamageBadge] = useState<{ amount: number; head: boolean } | null>(null);
  const [copiedRoomId, setCopiedRoomId] = useState(false);
  const [damageFlash, setDamageFlash] = useState(false);
  const [damageDirDeg, setDamageDirDeg] = useState<number | null>(null);
  const [killCallout, setKillCallout] = useState<{ text: string; head: boolean } | null>(null);
  const [flashBlindOpacity, setFlashBlindOpacity] = useState(0);
  const [killFeed, setKillFeed] = useState<KillFeedEntry[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([]);
  const [playersList, setPlayersList] = useState<RemotePlayerSnapshot[]>([]);
  const [objectiveHint, setObjectiveHint] = useState<string | null>(null);
  const [creatorAnnouncement, setCreatorAnnouncement] = useState<string | null>(null);
  const [dismissPortraitHint, setDismissPortraitHint] = useState(false);

  // Voice & Settings state
  const [micStatus, setMicStatus] = useState<'off' | 'connecting' | 'ready' | 'denied'>('off');
  const [pttMode, setPttMode] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [soundMuted, setSoundMuted] = useState(false);

  // Touch joystick visual state
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const [touchCrouchActive, setTouchCrouchActive] = useState(false);

  // Mutable refs for 60fps loop access
  const wsRef = useRef<WebSocket | null>(null);
  const voiceRef = useRef<VoiceChatManager | null>(null);
  const controlsRef = useRef(controlsSettings);
  controlsRef.current = controlsSettings;
  const onMatchOverRef = useRef(onMatchOver);
  onMatchOverRef.current = onMatchOver;
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const hitTimerRef = useRef<number | null>(null);
  const dmgTimerRef = useRef<number | null>(null);
  const bannerTimerRef = useRef<number | null>(null);
  const creatorTimerRef = useRef<number | null>(null);
  const calloutTimerRef = useRef<number | null>(null);
  const killStreakRef = useRef(0);

  const device = useDeviceProfile();
  const deviceRef = useRef(device);
  deviceRef.current = device;

  const showMobileHud = shouldShowMobileHud(controlsSettings.mobileMode, device);
  const showMobileHudRef = useRef(showMobileHud);
  showMobileHudRef.current = showMobileHud;

  const touchStateRef = useRef({
    joyTouchId: null as number | null,
    joyOriginX: 0,
    joyOriginY: 0,
    moveFwd: 0,
    moveStrafe: 0,
    lookTouchId: null as number | null,
    lookLastX: 0,
    lookLastY: 0,
    firing: false,
    jumpRequested: false,
    crouching: false,
  });

  const safeSend = useCallback((payload: unknown) => {
    const sock = wsRef.current;
    if (sock && sock.readyState === WebSocket.OPEN) {
      sock.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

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
    meleeSwingUntil: 0,
    scoped: false,
    spreadAccum: 0,
    mouseDown: false,
    keys: {} as Record<string, boolean>,
    remotePlayers: new Map<string, RemotePlayerSnapshot>(),
    bomb: {
      status: 'none' as 'none' | 'planted' | 'defused' | 'exploded',
      x: 0,
      y: 0,
      z: 0,
      site: 'A' as 'A' | 'B',
      explodeAt: 0,
    },
    grenades: [] as Array<{ id: string; kind: 'he' | 'smoke' | 'flash'; x: number; y: number; z: number }>,
    smokes: [] as Array<{ id: string; x: number; y: number; z: number; radius: number; expiresAt: number }>,
    flashLevel: 0,
    lastFootstepAt: 0,
    lastBombBeepAt: 0,
    defusingHeld: false,
    showBuyMenu: false,
    showChatInput: false,
    showSettings: false,
    showControlsEditor: false,
    pendingSpawnSnap: false,
    triggerShotFn: null as (() => void) | null,
    triggerReloadFn: null as (() => void) | null,
  });

  useEffect(() => {
    gameRef.current.showBuyMenu = showBuyMenu;
    gameRef.current.showChatInput = showChatInput;
    gameRef.current.showSettings = showSettings;
    gameRef.current.showControlsEditor = showControlsEditor;
    if (showBuyMenu || showChatInput || showSettings || showControlsEditor) {
      gameRef.current.keys = {};
      gameRef.current.mouseDown = false;
      touchStateRef.current.firing = false;
      touchStateRef.current.moveFwd = 0;
      touchStateRef.current.moveStrafe = 0;
      setJoyKnob({ x: 0, y: 0 });
      if (document.pointerLockElement) document.exitPointerLock();
    }
  }, [showBuyMenu, showChatInput, showSettings, showControlsEditor]);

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

  const buyItem = useCallback(
    (item: string) => {
      if (safeSend({ type: 'buy', item })) {
        audioFX.playUiTick(960);
      }
    },
    [safeSend]
  );

  const sendChat = useCallback(() => {
    if (!chatText.trim()) {
      setShowChatInput(false);
      return;
    }
    safeSend({ type: 'chat:send', text: chatText.trim(), scope: chatScope });
    setChatText('');
    setShowChatInput(false);
  }, [chatText, chatScope, safeSend]);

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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const tier = deviceRef.current.performanceTier;
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && tier !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const targetPr = isSoftwareGl
      ? 1
      : tier === 'low'
      ? 1
      : tier === 'balanced'
      ? Math.min(window.devicePixelRatio, 1.5)
      : Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(targetPr);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && tier !== 'low';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(75, width / height, 0.08, 380);
    scene.add(camera);

    const vmRoot = new THREE.Group();
    camera.add(vmRoot);

    const muzzleFlashLight = new THREE.PointLight(0xffb703, 0, 7);
    muzzleFlashLight.position.set(0.2, -0.1, -0.8);
    camera.add(muzzleFlashLight);

    const mapGroup = new THREE.Group();
    scene.add(mapGroup);
    const actorsGroup = new THREE.Group();
    scene.add(actorsGroup);
    const fxGroup = new THREE.Group();
    scene.add(fxGroup);

    const { group: c4Group, led: c4Led } = buildC4BombMesh();
    c4Group.visible = false;
    scene.add(c4Group);

    // 3D Starburst Muzzle Flash on first-person camera
    const muzzleFlashGroup = new THREE.Group();
    muzzleFlashGroup.position.set(0.24, -0.17, -0.92);
    muzzleFlashGroup.visible = false;
    const mfCoreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.95 });
    const mfOuterMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.85 });
    const mfCore = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.16), mfCoreMat);
    const mfCrossA = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.04), mfOuterMat);
    const mfCrossB = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), mfOuterMat);
    const mfDiagA = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.035), mfCoreMat);
    mfDiagA.rotation.z = Math.PI / 4;
    const mfDiagB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.035), mfCoreMat);
    mfDiagB.rotation.z = -Math.PI / 4;
    muzzleFlashGroup.add(mfCore, mfCrossA, mfCrossB, mfDiagA, mfDiagB);
    camera.add(muzzleFlashGroup);
    let muzzleFlashUntil = 0;

    // Shared FX geometries & materials to prevent GC churn
    const bulletTipGeo = new THREE.BoxGeometry(0.032, 0.032, 0.14);
    const bulletCoreGeo = new THREE.BoxGeometry(0.024, 0.024, 0.55);
    const bulletTailGeo = new THREE.BoxGeometry(0.014, 0.014, 0.9);
    const shellGeo = new THREE.BoxGeometry(0.022, 0.022, 0.062);
    const sparkGeo = new THREE.BoxGeometry(0.045, 0.045, 0.045);
    const impactGeo = new THREE.BoxGeometry(0.09, 0.09, 0.09);

    const bulletTipMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const bulletCoreMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
    const bulletTailMat = new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.72 });
    const bulletRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.85, roughness: 0.25 });
    const impactMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });

    const activeProjectiles: Array<{
      group: THREE.Group;
      start: THREE.Vector3;
      end: THREE.Vector3;
      bornAt: number;
      flightMs: number;
    }> = [];
    const activeTracers: Array<{ mesh: THREE.Mesh; bornAt: number; lifeMs: number }> = [];
    const activeShells: Array<{
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      rx: number;
      rz: number;
      bounced: boolean;
      expiresAt: number;
    }> = [];
    const activeSparks: Array<{
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      expiresAt: number;
    }> = [];
    const wallImpacts: THREE.Mesh[] = [];

    const grenadeMeshes = new Map<string, THREE.Group>();
    const smokeGroups = new Map<string, THREE.Group>();
    const avatarRigs = new Map<string, PlayerAvatarRig>();

    let currentVmWeapon: WeaponId | null = null;
    let currentVmSkin: string | undefined;
    let currentVmTeam: Team | null = null;
    let currentVmGloves: string | undefined;
    let vmMesh: THREE.Group | null = null;

    const rebuildViewmodel = (
      wId: WeaponId,
      skinId: string | undefined,
      team: Team,
      gloveSkinId: string | undefined
    ) => {
      if (vmMesh) vmRoot.remove(vmMesh);
      vmMesh = buildWeaponMesh(wId, skinId, team, gloveSkinId);
      if (wId === 'knife' || wId === 'butterfly' || wId === 'm9bayonet' || wId === 'talon' || wId === 'stiletto') {
        vmMesh.position.set(0.26, -0.22, -0.42);
        vmMesh.rotation.set(0.15, -0.35, 0.2);
      } else if (wId === 'dualies') {
        vmMesh.position.set(0.22, -0.21, -0.44);
      } else if (wId === 'he' || wId === 'smoke' || wId === 'flash') {
        vmMesh.position.set(0.28, -0.24, -0.44);
      } else {
        vmMesh.position.set(0.25, -0.22, -0.45);
      }
      vmRoot.add(vmMesh);
      currentVmWeapon = wId;
      currentVmSkin = skinId;
      currentVmTeam = team;
      currentVmGloves = gloveSkinId;
    };

    const rebuildMapScene = (mId: MapId) => {
      while (mapGroup.children.length > 0) {
        const child = mapGroup.children[0];
        if (child instanceof THREE.Mesh && child.geometry) {
          child.geometry.dispose();
        }
        mapGroup.remove(child);
      }
      const mDef = MAPS[mId];
      scene.background = new THREE.Color(mDef.skyColor);
      scene.fog = new THREE.FogExp2(mDef.fogColor, 0.007);

      const hemi = new THREE.HemisphereLight(mDef.ambientColor, 0x1e293b, 0.85);
      mapGroup.add(hemi);

      const perf = deviceRef.current.performanceTier;
      const sun = new THREE.DirectionalLight(mDef.sunColor, 1.55);
      sun.position.set(36, 58, 28);
      sun.castShadow = !isSoftwareGl && perf !== 'low';
      const smSize = perf === 'high' ? 1024 : 512;
      sun.shadow.mapSize.set(smSize, smSize);
      sun.shadow.camera.left = -78;
      sun.shadow.camera.right = 78;
      sun.shadow.camera.top = 78;
      sun.shadow.camera.bottom = -78;
      sun.shadow.bias = -0.0005;
      mapGroup.add(sun);

      const maxAniso = renderer.capabilities.getMaxAnisotropy();

      const horizonFloor = new THREE.Mesh(
        new THREE.PlaneGeometry(480, 480),
        getBlockMaterial(mDef.floorMaterial, maxAniso)
      );
      horizonFloor.rotation.x = -Math.PI / 2;
      horizonFloor.position.y = -0.02;
      horizonFloor.receiveShadow = true;
      mapGroup.add(horizonFloor);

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

      const outerColor =
        mDef.id === 'dust2' || mDef.id === 'mirage'
          ? 0xb5915b
          : mDef.id === 'iceworld'
          ? 0xbae6fd
          : mDef.id === 'overpass' || mDef.id === 'aztec'
          ? 0x365314
          : mDef.id === 'vertigo'
          ? 0x64748b
          : 0x334155;
      const outerMat = new THREE.MeshStandardMaterial({ color: outerColor, roughness: 0.9 });
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2;
        const dist = 94 + (i % 3) * 18;
        const h = 14 + (i % 4) * 6;
        const bg = new THREE.Mesh(new THREE.BoxGeometry(12, h, 12), outerMat);
        bg.position.set(Math.cos(angle) * dist, h / 2 - 0.1, Math.sin(angle) * dist);
        mapGroup.add(bg);
      }

      for (const b of mDef.blocks) {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), getBlockMaterial(b.material, maxAniso));
        mesh.position.set(b.x, b.y, b.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mapGroup.add(mesh);
      }
    };

    const spawnImpactSparks = (hx: number, hy: number, hz: number, hitPlayer: boolean) => {
      const now = performance.now();
      const color = hitPlayer ? 0xef4444 : 0xfbbf24;
      const count = hitPlayer ? 7 : 6;
      for (let i = 0; i < count; i++) {
        const mat = new THREE.MeshBasicMaterial({ color: i === 0 ? 0xffffff : color, transparent: true, opacity: 0.95 });
        const sp = new THREE.Mesh(sparkGeo, mat);
        sp.position.set(hx, hy, hz);
        fxGroup.add(sp);
        activeSparks.push({
          mesh: sp,
          vx: (Math.random() - 0.5) * 6.5,
          vy: 1.5 + Math.random() * 4.2,
          vz: (Math.random() - 0.5) * 6.5,
          expiresAt: now + 180 + Math.random() * 140,
        });
      }
      if (!hitPlayer) {
        const mark = new THREE.Mesh(impactGeo, impactMat);
        mark.position.set(hx, hy, hz);
        fxGroup.add(mark);
        wallImpacts.push(mark);
        if (wallImpacts.length > 28) {
          const old = wallImpacts.shift();
          if (old) fxGroup.remove(old);
        }
      }
    };

    const ejectShellCasing = () => {
      const g = gameRef.current;
      const eyeY = g.y + (g.crouch ? 1.15 : 1.62);
      _euler.set(g.pitch, g.yaw, 0, 'YXZ');
      const right = new THREE.Vector3(1, 0, 0).applyEuler(_euler);
      const fwd = new THREE.Vector3(0, 0, -1).applyEuler(_euler);
      const up = new THREE.Vector3(0, 1, 0).applyEuler(_euler);

      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(
        g.x + right.x * 0.28 + fwd.x * 0.48,
        eyeY - 0.14 + fwd.y * 0.48,
        g.z + right.z * 0.28 + fwd.z * 0.48
      );
      shell.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      fxGroup.add(shell);

      const speedR = 2.1 + Math.random() * 1.1;
      const speedU = 2.2 + Math.random() * 0.9;
      activeShells.push({
        mesh: shell,
        vx: right.x * speedR + up.x * 0.3 + (Math.random() - 0.5) * 0.5,
        vy: speedU,
        vz: right.z * speedR + up.z * 0.3 + (Math.random() - 0.5) * 0.5,
        rx: 14 + Math.random() * 10,
        rz: 12 + Math.random() * 10,
        bounced: false,
        expiresAt: performance.now() + 950,
      });
    };

    const findLocalWallHitDist = (
      ox: number,
      oy: number,
      oz: number,
      dx: number,
      dy: number,
      dz: number,
      maxDist: number
    ): { dist: number; hitWall: boolean } => {
      const mDef = MAPS[gameRef.current.mapId];
      let best = maxDist;
      let hitWall = false;
      for (const b of mDef.blocks) {
        const minX = b.x - b.w / 2;
        const maxX = b.x + b.w / 2;
        const minY = b.y - b.h / 2;
        const maxY = b.y + b.h / 2;
        const minZ = b.z - b.d / 2;
        const maxZ = b.z + b.d / 2;

        let tmin = 0;
        let tmax = best;
        const axes: Array<[number, number, number, number]> = [
          [ox, dx, minX, maxX],
          [oy, dy, minY, maxY],
          [oz, dz, minZ, maxZ],
        ];
        let valid = true;
        for (const [o, d, bmin, bmax] of axes) {
          if (Math.abs(d) < 1e-6) {
            if (o < bmin || o > bmax) {
              valid = false;
              break;
            }
          } else {
            let t1 = (bmin - o) / d;
            let t2 = (bmax - o) / d;
            if (t1 > t2) {
              const tmp = t1;
              t1 = t2;
              t2 = tmp;
            }
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) {
              valid = false;
              break;
            }
          }
        }
        if (valid && tmin > 0.05 && tmin < best) {
          best = tmin;
          hitWall = true;
        }
      }
      return { dist: best, hitWall };
    };

    const spawnTracer = (
      ox: number,
      oy: number,
      oz: number,
      hx: number,
      hy: number,
      hz: number,
      hitPlayer: boolean,
      spawnImpact = true
    ) => {
      _vec3A.set(ox, oy, oz);
      _vec3B.set(hx, hy, hz);
      const dist = _vec3A.distanceTo(_vec3B);
      if (dist < 0.25) return;

      const now = performance.now();

      // 1. Subtle fading air-vapor tracer line
      const geo = new THREE.BoxGeometry(0.018, 0.018, dist);
      const mat = new THREE.MeshBasicMaterial({
        color: hitPlayer ? 0xf87171 : 0xfde68a,
        transparent: true,
        opacity: 0.42,
      });
      const tracer = new THREE.Mesh(geo, mat);
      tracer.position.copy(_vec3A).lerp(_vec3B, 0.5);
      tracer.lookAt(_vec3B);
      fxGroup.add(tracer);
      activeTracers.push({ mesh: tracer, bornAt: now, lifeMs: 130 });

      // 2. High-velocity 3D voxel bullet projectile with glowing tail
      const proj = new THREE.Group();
      const tip = new THREE.Mesh(bulletTipGeo, bulletTipMat);
      tip.position.z = 0.28;
      const core = new THREE.Mesh(bulletCoreGeo, hitPlayer ? bulletRedMat : bulletCoreMat);
      const tail = new THREE.Mesh(bulletTailGeo, bulletTailMat);
      tail.position.z = -0.58;
      proj.add(tip, core, tail);
      proj.position.copy(_vec3A);
      proj.lookAt(_vec3B);
      fxGroup.add(proj);

      const flightMs = Math.max(45, Math.min(130, dist * 2.6));
      activeProjectiles.push({
        group: proj,
        start: _vec3A.clone(),
        end: _vec3B.clone(),
        bornAt: now,
        flightMs,
      });

      if (spawnImpact && dist < 44) {
        spawnImpactSparks(hx, hy, hz, hitPlayer);
      }
    };

    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${window.location.host}/ws`);
    wsRef.current = ws;
    voice.attachSocket(ws);

    let pingInterval = 0;

    ws.onopen = async () => {
      const p = profileRef.current;
      const idToken = await getAuthIdToken();
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'join',
            roomId,
            password,
            team: preferredTeam,
            playerId: p.uid,
            numericUid: p.numericUid,
            characterId: p.selectedCharacter || 'recruit',
            idToken,
            name: p.username,
            clanTag: p.clanTag,
            mmr: p.mmr,
            skins: p.equippedSkins,
          })
        );
      }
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
          const joinedMap = msg.mapId as MapId;
          const joinedMode = msg.mode as GameMode;
          const team = msg.team as Team;
          const pid = String(msg.playerId);

          gameRef.current.myId = pid;
          gameRef.current.myTeam = team;
          gameRef.current.mapId = joinedMap;
          gameRef.current.mode = joinedMode;

          setMyId(pid);
          setMyTeam(team);
          setMapId(joinedMap);
          setMode(joinedMode);
          setConnected(true);

          const sp = team === 'CT' ? MAPS[joinedMap].spawnsCT[0] : MAPS[joinedMap].spawnsT[0];
          gameRef.current.x = sp.x;
          gameRef.current.y = sp.y;
          gameRef.current.z = sp.z;
          gameRef.current.yaw = sp.yaw;

          rebuildMapScene(joinedMap);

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
          setTimeLeftSec(Math.max(0, Math.ceil((g.phaseEndsAt - Date.now()) / 1000)));
          setRoundCT(Number(msg.roundCT));
          setRoundT(Number(msg.roundT));

          const b = msg.bomb as typeof g.bomb;
          if (b) {
            g.bomb = b;
            setBombStatus(b.status);
            setBombSite(b.site);
            if (b.status === 'planted') {
              setBombTimerSec(Math.max(0, Math.ceil((b.explodeAt - Date.now()) / 1000)));
              c4Group.visible = true;
              c4Group.position.set(b.x, b.y, b.z);
            } else {
              c4Group.visible = false;
            }
          }

          g.grenades = (msg.grenades as typeof g.grenades) || [];
          g.smokes = (msg.smokes as typeof g.smokes) || [];

          const list = (msg.players as RemotePlayerSnapshot[]) || [];
          setPlayersList(list);

          const seen = new Set<string>();
          for (const rp of list) {
            seen.add(rp.id);
            if (rp.id === g.myId) {
              const justRespawned = !g.alive && rp.alive;
              if (g.alive && !rp.alive) {
                killStreakRef.current = 0;
              }
              if (g.pendingSpawnSnap || justRespawned) {
                g.x = rp.x;
                g.y = rp.y;
                g.z = rp.z;
                g.yaw = rp.yaw;
                g.vy = 0;
                g.pendingSpawnSnap = false;
                if (justRespawned) {
                  g.reloadingUntil = 0;
                  setReloading(false);
                  setReloadProgress(0);
                  for (const w of rp.ownedWeapons) initWeaponAmmo(w);
                  const cur = g.ammoMap.get(g.activeWeapon);
                  if (cur) {
                    setAmmoInMag(cur.mag);
                    setAmmoReserve(cur.reserve);
                  }
                }
              }
              g.alive = rp.alive;
              g.ownedWeapons = rp.ownedWeapons;
              if (!rp.ownedWeapons.includes(g.activeWeapon)) {
                switchWeapon(rp.activeWeapon);
              }
              setAlive(rp.alive);
              setHp(rp.hp);
              setArmor(rp.armor);
              setHelmet(rp.helmet);
              setMoney(rp.money);
              setOwnedWeapons(rp.ownedWeapons);
              setGunGameLevel(rp.gunGameLevel || 0);
            } else {
              g.remotePlayers.set(rp.id, rp);
            }
          }

          for (const oldId of [...g.remotePlayers.keys()]) {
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

        case 'team_switched': {
          const g = gameRef.current;
          const nextTeam = msg.team as Team;
          g.myTeam = nextTeam;
          g.x = Number(msg.x);
          g.y = Number(msg.y);
          g.z = Number(msg.z);
          g.yaw = Number(msg.yaw);
          g.vy = 0;
          g.alive = Boolean(msg.alive);
          g.reloadingUntil = 0;
          killStreakRef.current = 0;
          setMyTeam(nextTeam);
          setAlive(g.alive);
          setReloading(false);
          setReloadProgress(0);
          setRoundBanner(
            `Cambiaste al equipo ${nextTeam === 'CT' ? 'Antiterroristas (CT)' : 'Terroristas (T)'}`
          );
          if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
          bannerTimerRef.current = window.setTimeout(() => setRoundBanner(null), 2600);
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
          if (wId !== 'knife' && wId !== 'butterfly' && wId !== 'm9bayonet' && wId !== 'talon' && wId !== 'stiletto' && wId !== 'gloves') {
            spawnTracer(ox, oy, oz, hx, hy, hz, Boolean(msg.hitPlayer), true);
          }
          break;
        }

        case 'hit_confirm': {
          const hs = Boolean(msg.headshot);
          const killed = Boolean(msg.killed);
          const dmgVal = Number(msg.damage) || 0;
          audioFX.playHitmarker(hs);
          triggerAndroidHaptic(killed ? 70 : hs ? 55 : 30);
          setHitMarker(hs ? 'head' : 'body');
          if (dmgVal > 0) {
            setHitDamageBadge({ amount: dmgVal, head: hs });
          }
          if (hitTimerRef.current) clearTimeout(hitTimerRef.current);
          hitTimerRef.current = window.setTimeout(() => {
            setHitMarker('none');
            setHitDamageBadge(null);
          }, 320);

          if (killed) {
            killStreakRef.current += 1;
            const streak = killStreakRef.current;
            const label =
              streak >= 5
                ? `¡IMPARABLE x${streak}!`
                : streak === 4
                ? '¡RACHA CUÁDRUPLE!'
                : streak === 3
                ? '¡TRIPLE BAJA!'
                : streak === 2
                ? '¡DOBLE BAJA!'
                : hs
                ? '¡HEADSHOT!'
                : '¡ELIMINADO!';
            setKillCallout({ text: label, head: hs || streak >= 2 });
            if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
            calloutTimerRef.current = window.setTimeout(() => setKillCallout(null), 1600);
          } else if (hs) {
            setKillCallout({ text: '¡TIRO A LA CABEZA!', head: true });
            if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
            calloutTimerRef.current = window.setTimeout(() => setKillCallout(null), 1000);
          }
          break;
        }

        case 'damaged': {
          const g = gameRef.current;
          const fromX = Number(msg.fromX);
          const fromZ = Number(msg.fromZ);
          if (Number.isFinite(fromX) && Number.isFinite(fromZ)) {
            const toAttX = fromX - g.x;
            const toAttZ = fromZ - g.z;
            const fwdDot = toAttX * -Math.sin(g.yaw) + toAttZ * -Math.cos(g.yaw);
            const rightDot = toAttX * Math.cos(g.yaw) + toAttZ * -Math.sin(g.yaw);
            setDamageDirDeg((Math.atan2(rightDot, fwdDot) * 180) / Math.PI);
          } else {
            setDamageDirDeg(null);
          }
          setDamageFlash(true);
          if (dmgTimerRef.current) clearTimeout(dmgTimerRef.current);
          dmgTimerRef.current = window.setTimeout(() => {
            setDamageFlash(false);
            setDamageDirDeg(null);
          }, 580);
          break;
        }

        case 'killfeed': {
          const entry: KillFeedEntry = {
            id: `${Date.now()}_${Math.random()}`,
            attackerName: String(msg.attackerName),
            attackerTag: msg.attackerTag ? String(msg.attackerTag) : undefined,
            attackerTeam: msg.attackerTeam as Team,
            attackerIsCreator: Boolean(msg.attackerIsCreator),
            victimName: String(msg.victimName),
            victimTag: msg.victimTag ? String(msg.victimTag) : undefined,
            victimTeam: msg.victimTeam as Team,
            victimIsCreator: Boolean(msg.victimIsCreator),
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
          if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
          bannerTimerRef.current = window.setTimeout(() => setRoundBanner(null), 3600);
          break;
        }

        case 'map_changed': {
          const nextMap = msg.mapId as MapId;
          if (MAPS[nextMap]) {
            const g = gameRef.current;
            g.mapId = nextMap;
            g.pendingSpawnSnap = true;
            g.vy = 0;
            g.crouch = false;
            killStreakRef.current = 0;
            g.remotePlayers.clear();
            for (const rig of avatarRigs.values()) {
              actorsGroup.remove(rig.root);
            }
            avatarRigs.clear();
            while (wallImpacts.length > 0) {
              const oldMark = wallImpacts.pop();
              if (oldMark) fxGroup.remove(oldMark);
            }
            for (const gm of grenadeMeshes.values()) fxGroup.remove(gm);
            grenadeMeshes.clear();
            for (const sg of smokeGroups.values()) fxGroup.remove(sg);
            smokeGroups.clear();
            while (activeProjectiles.length > 0) {
              const pr = activeProjectiles.pop();
              if (pr) fxGroup.remove(pr.group);
            }
            c4Group.visible = false;
            setMapId(nextMap);
            setKillFeed([]);
            rebuildMapScene(nextMap);
            setMatchBanner(null);
            setRoundBanner(`Siguiente mapa al azar: ${MAPS[nextMap].name}`);
            if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
            bannerTimerRef.current = window.setTimeout(() => setRoundBanner(null), 3500);
          }
          break;
        }

        case 'round_reset': {
          const g = gameRef.current;
          g.phase = String(msg.phase);
          g.phaseEndsAt = Number(msg.phaseEndsAt);
          g.pendingSpawnSnap = true;
          g.vy = 0;
          g.crouch = false;
          g.recoilPitch = 0;
          g.spreadAccum = 0;
          g.reloadingUntil = 0;
          g.flashLevel = 0;
          killStreakRef.current = 0;
          setReloading(false);
          setReloadProgress(0);
          setFlashBlindOpacity(0);
          setObjectiveHint(null);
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
          if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
          bannerTimerRef.current = window.setTimeout(() => setRoundBanner(null), 3000);
          break;
        }

        case 'bomb_exploded': {
          audioFX.playExplosion();
          break;
        }

        case 'explosion': {
          audioFX.playExplosion();
          const ex = Number(msg.x);
          const ey = Number(msg.y) + 0.8;
          const ez = Number(msg.z);
          const nowExp = performance.now();
          const sphere = new THREE.Mesh(
            new THREE.BoxGeometry(2.8, 2.8, 2.8),
            new THREE.MeshBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.78 })
          );
          sphere.position.set(ex, ey, ez);
          fxGroup.add(sphere);
          activeTracers.push({ mesh: sphere, bornAt: nowExp, lifeMs: 260 });
          for (let i = 0; i < 12; i++) {
            const sp = new THREE.Mesh(
              sparkGeo,
              new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xfef08a : 0xef4444, transparent: true, opacity: 0.95 })
            );
            sp.position.set(ex, ey, ez);
            fxGroup.add(sp);
            activeSparks.push({
              mesh: sp,
              vx: (Math.random() - 0.5) * 11,
              vy: 3 + Math.random() * 6,
              vz: (Math.random() - 0.5) * 11,
              expiresAt: nowExp + 380,
            });
          }
          break;
        }

        case 'smoke_detonate': {
          audioFX.playSmokeHiss();
          break;
        }

        case 'flash_detonate': {
          const fx = Number(msg.x);
          const fy = Number(msg.y);
          const fz = Number(msg.z);
          const g = gameRef.current;
          const dist = Math.hypot(fx - g.x, fy - (g.y + 1.6), fz - g.z);
          if (dist < 24) {
            _euler.set(g.pitch, g.yaw, 0, 'YXZ');
            _vec3A.set(0, 0, -1).applyEuler(_euler);
            _vec3B.set(fx - g.x, fy - (g.y + 1.6), fz - g.z).normalize();
            const facing = Math.max(0.25, _vec3A.dot(_vec3B));
            const intensity = Math.min(1, Math.max(0.15, (1 - dist / 24) * facing * 1.35));
            g.flashLevel = Math.max(g.flashLevel, intensity);
            setFlashBlindOpacity(g.flashLevel);
            audioFX.playFlashbang(intensity);
          } else {
            audioFX.playFlashbang(0.1);
          }
          break;
        }

        case 'chat:msg': {
          const cMsg: ChatMsg = {
            id: `${Date.now()}_${Math.random()}`,
            senderName: String(msg.senderName),
            senderTag: msg.senderTag ? String(msg.senderTag) : undefined,
            senderIsCreator: Boolean(msg.senderIsCreator),
            team: msg.team as Team,
            scope: msg.scope as 'all' | 'team',
            text: String(msg.text),
          };
          setChatMessages((prev) => [...prev.slice(-6), cMsg]);
          break;
        }

        case 'creator_announcement': {
          setCreatorAnnouncement(String(msg.text || ''));
          audioFX.playUiTick(1100);
          if (creatorTimerRef.current) clearTimeout(creatorTimerRef.current);
          creatorTimerRef.current = window.setTimeout(() => setCreatorAnnouncement(null), 8000);
          break;
        }

        case 'match_over': {
          const payload = msg as unknown as MatchOverPayload;
          setMatchBanner(payload);
          if (document.pointerLockElement) document.exitPointerLock();
          onMatchOverRef.current(payload);
          break;
        }
      }
    };

    const triggerReload = () => {
      const g = gameRef.current;
      const w = WEAPONS[g.activeWeapon];
      const myChar = getCharacterById(profileRef.current.selectedCharacter);
      if (!g.ammoMap.has(g.activeWeapon)) initWeaponAmmo(g.activeWeapon);
      const ammo = g.ammoMap.get(g.activeWeapon)!;
      if (w.reloadTime > 0 && ammo.mag < w.magSize && ammo.reserve > 0 && g.reloadingUntil <= performance.now()) {
        g.reloadingUntil = performance.now() + w.reloadTime * 1000 * myChar.reloadMult;
        setReloading(true);
        audioFX.playReload();
      }
    };
    gameRef.current.triggerReloadFn = triggerReload;

    const performShot = () => {
      const g = gameRef.current;
      const now = performance.now();
      if (ws.readyState !== WebSocket.OPEN || !g.myId) return;
      if (!g.alive || g.phase === 'freeze' || g.phase === 'round_end' || g.phase === 'match_end') return;
      if (g.reloadingUntil > now) return;

      const w = WEAPONS[g.activeWeapon];
      if (now - g.lastShotAt < w.fireRate * 1000) return;

      if (g.activeWeapon === 'he' || g.activeWeapon === 'smoke' || g.activeWeapon === 'flash') {
        g.lastShotAt = now;
        _euler.set(g.pitch, g.yaw, 0, 'YXZ');
        _vec3A.set(0, 0, -1).applyEuler(_euler);
        safeSend({
          type: 'throw_grenade',
          kind: g.activeWeapon,
          dir: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
        });
        audioFX.playUiTick(520);
        return;
      }

      const isMelee =
        g.activeWeapon === 'knife' ||
        g.activeWeapon === 'butterfly' ||
        g.activeWeapon === 'm9bayonet' ||
        g.activeWeapon === 'talon' ||
        g.activeWeapon === 'stiletto';

      if (isMelee) {
        g.meleeSwingUntil = now + 260;
      } else {
        if (!g.ammoMap.has(g.activeWeapon)) initWeaponAmmo(g.activeWeapon);
        const ammo = g.ammoMap.get(g.activeWeapon)!;
        if (ammo.mag <= 0) {
          triggerReload();
          return;
        }
        ammo.mag -= 1;
        setAmmoInMag(ammo.mag);
      }

      g.lastShotAt = now;
      audioFX.playGunshot(g.activeWeapon, 0);

      const crouchFactor = g.crouch ? 0.6 : 1;
      const spread = (w.spread + g.spreadAccum) * crouchFactor * (g.scoped ? 0.25 : 1);
      g.recoilPitch = Math.min(0.16, g.recoilPitch + w.recoilKick * 0.55);
      g.spreadAccum = Math.min(0.06, g.spreadAccum + w.recoilKick * 0.35);

      if (!isMelee) {
        muzzleFlashLight.intensity = 4.8;
        muzzleFlashUntil = now + 48;
        muzzleFlashGroup.visible = !g.scoped;
        muzzleFlashGroup.rotation.z = Math.random() * Math.PI * 2;
        const mfScale = 0.85 + Math.random() * 0.45;
        muzzleFlashGroup.scale.setScalar(mfScale);
        setTimeout(() => {
          muzzleFlashLight.intensity = 0;
        }, 48);
        if (!g.scoped) ejectShellCasing();
      }

      _euler.set(g.pitch + g.recoilPitch * 0.4, g.yaw, 0, 'YXZ');
      _vec3A.set((Math.random() - 0.5) * spread, (Math.random() - 0.5) * spread, -1).applyEuler(_euler).normalize();

      const eyeY = g.y + (g.crouch ? 1.15 : 1.62);

      // Client-side hit detection against rendered enemies (makes bot & peer hits match crosshair visuals)
      const rayBoxDist = (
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
      ): number | null => {
        let tmin = 0;
        let tmax = maxDist;
        const axes: Array<[number, number, number, number]> = [
          [ox, dx, minX, maxX],
          [oy, dy, minY, maxY],
          [oz, dz, minZ, maxZ],
        ];
        for (const [o, d, bmin, bmax] of axes) {
          if (Math.abs(d) < 1e-6) {
            if (o < bmin || o > bmax) return null;
          } else {
            let t1 = (bmin - o) / d;
            let t2 = (bmax - o) / d;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) return null;
          }
        }
        return tmin >= 0 && tmin <= maxDist ? tmin : null;
      };

      const mainWallDist = findLocalWallHitDist(g.x, eyeY, g.z, _vec3A.x, _vec3A.y, _vec3A.z, w.range).dist;
      let clientHit: { targetId: string; headshot: boolean } | undefined;
      let closestTargetDist = mainWallDist;
      for (const rp of g.remotePlayers.values()) {
        if (!rp.alive || rp.team === g.myTeam) continue;
        const rig = avatarRigs.get(rp.id);
        const rx = rig ? rig.root.position.x : rp.x;
        const ry = rig ? rig.root.position.y : rp.y;
        const rz = rig ? rig.root.position.z : rp.z;
        const headMinY = rp.crouch ? ry + 0.95 : ry + 1.32;
        const headMaxY = rp.crouch ? ry + 1.48 : ry + 1.9;
        const bodyMinY = ry - 0.1;

        const tHead = rayBoxDist(
          g.x,
          eyeY,
          g.z,
          _vec3A.x,
          _vec3A.y,
          _vec3A.z,
          rx - 0.38,
          headMinY,
          rz - 0.38,
          rx + 0.38,
          headMaxY,
          rz + 0.38,
          closestTargetDist
        );
        if (tHead !== null && tHead < closestTargetDist) {
          closestTargetDist = tHead;
          clientHit = { targetId: rp.id, headshot: true };
          continue;
        }
        const tBody = rayBoxDist(
          g.x,
          eyeY,
          g.z,
          _vec3A.x,
          _vec3A.y,
          _vec3A.z,
          rx - 0.52,
          bodyMinY,
          rz - 0.52,
          rx + 0.52,
          headMinY,
          rz + 0.52,
          closestTargetDist
        );
        if (tBody !== null && tBody < closestTargetDist) {
          closestTargetDist = tBody;
          clientHit = { targetId: rp.id, headshot: false };
        }
      }

      if (!isMelee) {
        const rightVec = new THREE.Vector3(1, 0, 0).applyEuler(_euler);
        const muzzleX = g.scoped ? g.x : g.x + rightVec.x * 0.16;
        const muzzleY = g.scoped ? eyeY - 0.04 : eyeY - 0.12;
        const muzzleZ = g.scoped ? g.z : g.z + rightVec.z * 0.16;
        const pellets = w.pellets ?? 1;
        for (let p = 0; p < pellets; p++) {
          const pDir =
            p === 0
              ? _vec3A
              : new THREE.Vector3(
                  _vec3A.x + (Math.random() - 0.5) * 0.09,
                  _vec3A.y + (Math.random() - 0.5) * 0.09,
                  _vec3A.z + (Math.random() - 0.5) * 0.09
                ).normalize();
          const wallRes = findLocalWallHitDist(g.x, eyeY, g.z, pDir.x, pDir.y, pDir.z, 45);
          const hitDist = p === 0 && clientHit ? Math.min(wallRes.dist, closestTargetDist) : wallRes.dist;
          const isPlayerHit = p === 0 && Boolean(clientHit);
          spawnTracer(
            muzzleX,
            muzzleY,
            muzzleZ,
            g.x + pDir.x * hitDist,
            eyeY + pDir.y * hitDist,
            g.z + pDir.z * hitDist,
            isPlayerHit,
            wallRes.hitWall || isPlayerHit
          );
        }
      }

      safeSend({
        type: 'shoot',
        weaponId: g.activeWeapon,
        origin: { x: g.x, y: eyeY, z: g.z },
        dir: { x: _vec3A.x, y: _vec3A.y, z: _vec3A.z },
        ...(clientHit ? { clientHit } : {}),
      });
    };
    gameRef.current.triggerShotFn = performShot;

    const onMouseMove = (e: MouseEvent) => {
      if (document.pointerLockElement !== renderer.domElement) return;
      const g = gameRef.current;
      const cfg = controlsRef.current;
      const sens = 0.0022 * cfg.mouseSensitivity * (g.scoped ? 0.42 : 1);
      const ySign = cfg.invertY ? -1 : 1;
      g.yaw -= e.movementX * sens;
      g.pitch = Math.max(-1.45, Math.min(1.45, g.pitch - e.movementY * sens * ySign));
    };

    const onMouseDown = (e: MouseEvent) => {
      const g = gameRef.current;
      if (g.showBuyMenu || g.showChatInput || g.showSettings || g.showControlsEditor) return;
      if (showMobileHudRef.current) return; // Mobile uses touch controls
      if (document.pointerLockElement !== renderer.domElement) {
        renderer.domElement.requestPointerLock?.();
        return;
      }
      if (e.button === 0) {
        g.mouseDown = true;
        performShot();
      } else if (e.button === 2) {
        const w = WEAPONS[g.activeWeapon];
        if (w.hasScope) {
          g.scoped = !g.scoped;
          setScoped(g.scoped);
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
      if (g.showControlsEditor) return;
      if (g.showChatInput) {
        if (e.code === 'Escape') setShowChatInput(false);
        return;
      }
      if (e.code === 'Escape') {
        if (g.showBuyMenu) {
          setShowBuyMenu(false);
          return;
        }
        if (g.showSettings) {
          setShowSettings(false);
          return;
        }
      }

      const keysCfg = controlsRef.current.pcKeys;

      if (e.code === keysCfg.buy && g.mode !== 'gungame') {
        setShowBuyMenu((v) => !v);
        return;
      }
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowScoreboard(true);
        return;
      }
      if (e.code === 'Enter') {
        e.preventDefault();
        setShowChatInput(true);
        return;
      }
      if (e.code === keysCfg.voice) {
        voice.setPttPressed(true);
        return;
      }

      if (g.showBuyMenu || g.showSettings) return;
      if (
        e.code === 'Space' ||
        e.code === keysCfg.jump ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }
      g.keys[e.code] = true;

      if (e.code === keysCfg.slot1) {
        const primary = g.ownedWeapons.find((w) => WEAPONS[w].slot === 1);
        if (primary) switchWeapon(primary);
      } else if (e.code === keysCfg.slot2) {
        const secondary = g.ownedWeapons.find((w) => WEAPONS[w].slot === 2);
        if (secondary) switchWeapon(secondary);
      } else if (e.code === keysCfg.slot3) {
        const melee = g.ownedWeapons.find((w) => WEAPONS[w].slot === 3) || 'knife';
        switchWeapon(melee);
      } else if (e.code === keysCfg.slot4) {
        if (g.ownedWeapons.includes('he')) switchWeapon('he');
      } else if (e.code === keysCfg.slot5) {
        if (g.ownedWeapons.includes('smoke')) switchWeapon('smoke');
      } else if (e.code === keysCfg.slot6) {
        if (g.ownedWeapons.includes('flash')) switchWeapon('flash');
      } else if (e.code === keysCfg.inspect) {
        g.inspectUntil = performance.now() + 1400;
      } else if (e.code === keysCfg.reload) {
        triggerReload();
      } else if (e.code === keysCfg.interact) {
        if (g.myTeam === 'T' && g.bomb.status === 'none') {
          safeSend({ type: 'plant_bomb' });
        } else if (g.myTeam === 'CT' && g.bomb.status === 'planted' && !g.defusingHeld) {
          g.defusingHeld = true;
          safeSend({ type: 'defuse_start' });
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      gameRef.current.keys[e.code] = false;
      const keysCfg = controlsRef.current.pcKeys;
      if (e.code === 'Tab') setShowScoreboard(false);
      if (e.code === keysCfg.voice) voice.setPttPressed(false);
      if (e.code === keysCfg.interact && gameRef.current.defusingHeld) {
        gameRef.current.defusingHeld = false;
        safeSend({ type: 'defuse_cancel' });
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

    const onBlur = () => {
      const g = gameRef.current;
      g.keys = {};
      g.mouseDown = false;
      touchStateRef.current.firing = false;
      touchStateRef.current.moveFwd = 0;
      touchStateRef.current.moveStrafe = 0;
      setShowScoreboard(false);
      voice.setPttPressed(false);
      if (g.defusingHeld) {
        g.defusingHeld = false;
        safeSend({ type: 'defuse_cancel' });
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    renderer.domElement.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mouseup', onMouseUp);
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('resize', onResize);
    window.addEventListener('blur', onBlur);

    const resolveLocalMove = (nx: number, nz: number, py: number): { x: number; z: number } => {
      const mDef = MAPS[gameRef.current.mapId];
      const rad = 0.48;
      let rx = Math.max(mDef.bounds.minX + rad, Math.min(mDef.bounds.maxX - rad, nx));
      let rz = Math.max(mDef.bounds.minZ + rad, Math.min(mDef.bounds.maxZ - rad, nz));

      for (const b of mDef.blocks) {
        const top = b.y + b.h / 2;
        if (top - py <= 0.72 || py + 1.75 <= b.y - b.h / 2) continue;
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
        if (top <= py + 0.78 && top > floorY) {
          if (
            px >= b.x - b.w / 2 - 0.3 &&
            px <= b.x + b.w / 2 + 0.3 &&
            pz >= b.z - b.d / 2 - 0.3 &&
            pz <= b.z + b.d / 2 + 0.3
          ) {
            floorY = top;
          }
        }
      }
      return floorY;
    };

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
      const keysCfg = controlsRef.current.pcKeys;
      const ts = touchStateRef.current;

      // Decay flashbang blindness
      if (g.flashLevel > 0) {
        g.flashLevel = Math.max(0, g.flashLevel - dt * 0.42);
        setFlashBlindOpacity(g.flashLevel < 0.02 ? 0 : g.flashLevel);
      }

      // Update FOV for Scope
      const scopeTarget = WEAPONS[g.activeWeapon]?.scopeFov ?? 26;
      const targetFov = g.scoped ? scopeTarget : 75;
      if (Math.abs(camera.fov - targetFov) > 0.2) {
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 14, dt);
        camera.updateProjectionMatrix();
      }

      const myChar = getCharacterById(profileRef.current.selectedCharacter);

      // Reload progress & completion check
      if (g.reloadingUntil > 0) {
        const w = WEAPONS[g.activeWeapon];
        const totalReloadMs = w.reloadTime * 1000 * myChar.reloadMult;
        if (now >= g.reloadingUntil) {
          g.reloadingUntil = 0;
          setReloading(false);
          setReloadProgress(0);
          const ammo = g.ammoMap.get(g.activeWeapon);
          if (ammo) {
            const need = w.magSize - ammo.mag;
            const take = Math.min(need, ammo.reserve);
            ammo.mag += take;
            ammo.reserve -= take;
            setAmmoInMag(ammo.mag);
            setAmmoReserve(ammo.reserve);
          }
        } else if (totalReloadMs > 0) {
          const pct = Math.max(0, Math.min(1, 1 - (g.reloadingUntil - now) / totalReloadMs));
          setReloadProgress(pct);
        }
      }

      // Auto-fire (Desktop mouse OR Mobile Fire Hold)
      const fireHeldDesktop = g.mouseDown && document.pointerLockElement === renderer.domElement;
      const fireHeldMobile = ts.firing && showMobileHudRef.current;
      if ((fireHeldDesktop || fireHeldMobile) && WEAPONS[g.activeWeapon].auto) {
        performShot();
      }

      g.recoilPitch = THREE.MathUtils.damp(g.recoilPitch, 0, 12, dt);
      g.spreadAccum = THREE.MathUtils.damp(g.spreadAccum, 0, 8, dt);

      let moving = false;
      if (g.alive && g.phase !== 'freeze' && g.phase !== 'round_end' && g.phase !== 'match_end') {
        const k = g.keys;
        g.crouch = Boolean(k[keysCfg.crouch] || k['KeyC'] || ts.crouching);
        const walking = Boolean(k[keysCfg.walk]);

        let fwd = (k[keysCfg.forward] ? 1 : 0) - (k[keysCfg.backward] ? 1 : 0) + ts.moveFwd;
        let strafe = (k[keysCfg.right] ? 1 : 0) - (k[keysCfg.left] ? 1 : 0) + ts.moveStrafe;
        if (Math.abs(fwd) > 0.08 || Math.abs(strafe) > 0.08) {
          moving = true;
          const len = Math.max(1, Math.hypot(fwd, strafe));
          fwd /= len;
          strafe /= len;

          const baseSpeed = 6.6 * WEAPONS[g.activeWeapon].moveMult * myChar.speedMult;
          const speed = baseSpeed * (g.crouch ? 0.56 : walking ? 0.65 : 1.0);
          const sinY = Math.sin(g.yaw);
          const cosY = Math.cos(g.yaw);
          const vx = (-sinY * fwd + cosY * strafe) * speed * dt;
          const vz = (-cosY * fwd - sinY * strafe) * speed * dt;
          const res = resolveLocalMove(g.x + vx, g.z + vz, g.y);
          g.x = res.x;
          g.z = res.z;

          if (g.grounded && !walking && !g.crouch && !myChar.silentSteps && now - g.lastFootstepAt > 360) {
            g.lastFootstepAt = now;
            audioFX.playFootstep();
          }
        }

        if ((k[keysCfg.jump] || ts.jumpRequested) && g.grounded) {
          g.vy = 6.6;
          g.grounded = false;
        }
        ts.jumpRequested = false;

        g.vy -= 18.5 * dt;
        g.y += g.vy * dt;
        const floorY = getFloorHeightAt(g.x, g.z, g.y);
        if (g.y <= floorY) {
          g.y = floorY;
          g.vy = 0;
          g.grounded = true;
        }
      }

      const mDef = MAPS[g.mapId];
      if ((g.mode === 'defusal' || g.mode === 'competitive') && g.alive) {
        if (g.myTeam === 'T' && g.bomb.status === 'none') {
          const nearSite =
            Math.hypot(g.x - mDef.siteA.x, g.z - mDef.siteA.z) <= mDef.siteA.radius ||
            Math.hypot(g.x - mDef.siteB.x, g.z - mDef.siteB.z) <= mDef.siteB.radius;
          setObjectiveHint(
            nearSite ? `Pulsa [${formatKeyCode(keysCfg.interact)}] para plantar la Bomba C4` : null
          );
        } else if (g.myTeam === 'CT' && g.bomb.status === 'planted') {
          const nearBomb = Math.hypot(g.x - g.bomb.x, g.z - g.bomb.z) <= 3.1;
          setObjectiveHint(
            nearBomb ? `Mantén [${formatKeyCode(keysCfg.interact)}] 4s para desactivar C4` : null
          );
        } else {
          setObjectiveHint(null);
        }
      } else {
        setObjectiveHint(null);
      }

      const eyeOffset = g.crouch ? 1.15 : 1.62;
      camera.position.set(g.x, g.y + eyeOffset, g.z);
      _euler.set(g.pitch + g.recoilPitch, g.yaw, 0, 'YXZ');
      camera.quaternion.setFromEuler(_euler);

      const eqSkin = profileRef.current.equippedSkins[g.activeWeapon];
      const eqGloves = profileRef.current.equippedSkins.gloves || 'gloves_default';
      if (
        currentVmWeapon !== g.activeWeapon ||
        currentVmSkin !== eqSkin ||
        currentVmTeam !== g.myTeam ||
        currentVmGloves !== eqGloves
      ) {
        rebuildViewmodel(g.activeWeapon, eqSkin, g.myTeam, eqGloves);
      }
      vmRoot.visible = g.alive && !g.scoped;
      if (vmRoot.visible) {
        const bob = moving && g.grounded ? Math.sin(now * 0.012) * 0.014 : Math.sin(now * 0.002) * 0.003;
        const kickBack = Math.min(0.12, g.recoilPitch * 0.9);
        const reloadDip = g.reloadingUntil > now ? -0.18 * Math.sin(((g.reloadingUntil - now) / 1000) * Math.PI) : 0;
        const inspectSpin = g.inspectUntil > now ? Math.sin(((g.inspectUntil - now) / 1400) * Math.PI) * 0.72 : 0;
        const slashProgress = g.meleeSwingUntil > now ? Math.sin(((g.meleeSwingUntil - now) / 260) * Math.PI) : 0;
        vmRoot.position.set(
          (moving ? Math.cos(now * 0.006) * 0.008 : 0) - slashProgress * 0.14,
          bob + reloadDip - slashProgress * 0.06,
          kickBack - slashProgress * 0.12
        );
        vmRoot.rotation.set(
          g.recoilPitch * 1.4 - slashProgress * 0.55,
          inspectSpin + slashProgress * 0.65,
          inspectSpin * 0.4 + slashProgress * 0.35
        );
      }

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
        _vec3A.set(rp.x, rp.y, rp.z);
        if (rig.root.position.distanceToSquared(_vec3A) > 16) {
          rig.root.position.copy(_vec3A);
        } else {
          const lerpAlpha = Math.min(1, 1 - Math.exp(-24 * dt));
          rig.root.position.lerp(_vec3A, lerpAlpha);
        }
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

      if (muzzleFlashGroup.visible && now >= muzzleFlashUntil) {
        muzzleFlashGroup.visible = false;
      }

      // Sync Grenade Meshes (detailed voxel grenades)
      const activeGIds = new Set<string>();
      for (const gr of g.grenades) {
        activeGIds.add(gr.id);
        let gm = grenadeMeshes.get(gr.id);
        if (!gm) {
          gm = buildThrownGrenadeMesh(gr.kind);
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

      // Sync Voxel Smoke Clouds
      const activeSmokeIds = new Set<string>();
      for (const smk of g.smokes) {
        activeSmokeIds.add(smk.id);
        let sg = smokeGroups.get(smk.id);
        if (!sg) {
          sg = new THREE.Group();
          sg.position.set(smk.x, smk.y, smk.z);
          const smkMat = new THREE.MeshStandardMaterial({
            color: 0xdbeafe,
            roughness: 0.95,
            transparent: true,
            opacity: 0.88,
          });
          const puffs = [
            [0, 1.4, 0, 4.2, 3.2, 4.2],
            [-1.8, 1.2, 1.4, 3.2, 2.8, 3.2],
            [1.9, 1.3, -1.3, 3.4, 3.0, 3.4],
            [1.5, 1.1, 1.7, 3.0, 2.6, 3.0],
            [-1.6, 1.1, -1.6, 3.1, 2.7, 3.1],
            [0, 2.8, 0, 3.2, 2.2, 3.2],
          ];
          for (const [px, py, pz, pw, ph, pd] of puffs) {
            const box = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, pd), smkMat);
            box.position.set(px, py, pz);
            sg.add(box);
          }
          fxGroup.add(sg);
          smokeGroups.set(smk.id, sg);
        }
        sg.rotation.y += dt * 0.25;
      }
      for (const [id, sg] of smokeGroups) {
        if (!activeSmokeIds.has(id)) {
          fxGroup.remove(sg);
          smokeGroups.delete(id);
        }
      }

      // Animate flying 3D bullets
      for (let i = activeProjectiles.length - 1; i >= 0; i--) {
        const pr = activeProjectiles[i];
        const t = (now - pr.bornAt) / pr.flightMs;
        if (t >= 1) {
          fxGroup.remove(pr.group);
          activeProjectiles.splice(i, 1);
        } else {
          pr.group.position.lerpVectors(pr.start, pr.end, t);
        }
      }

      // Fade vapor tracers / blast cubes
      for (let i = activeTracers.length - 1; i >= 0; i--) {
        const tr = activeTracers[i];
        const age = (now - tr.bornAt) / tr.lifeMs;
        if (age >= 1) {
          fxGroup.remove(tr.mesh);
          tr.mesh.geometry.dispose();
          (tr.mesh.material as THREE.Material).dispose();
          activeTracers.splice(i, 1);
        } else {
          (tr.mesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - age);
        }
      }

      // Animate spinning brass shell casings
      for (let i = activeShells.length - 1; i >= 0; i--) {
        const sh = activeShells[i];
        if (now >= sh.expiresAt) {
          fxGroup.remove(sh.mesh);
          activeShells.splice(i, 1);
          continue;
        }
        sh.vy -= 14 * dt;
        sh.mesh.position.x += sh.vx * dt;
        sh.mesh.position.y += sh.vy * dt;
        sh.mesh.position.z += sh.vz * dt;
        sh.mesh.rotation.x += sh.rx * dt;
        sh.mesh.rotation.z += sh.rz * dt;
        if (!sh.bounced && sh.mesh.position.y <= g.y + 0.04) {
          sh.mesh.position.y = g.y + 0.04;
          sh.vy = Math.abs(sh.vy) * 0.42;
          sh.vx *= 0.5;
          sh.vz *= 0.5;
          sh.bounced = true;
        }
      }

      // Animate impact spark particles
      for (let i = activeSparks.length - 1; i >= 0; i--) {
        const sp = activeSparks[i];
        if (now >= sp.expiresAt) {
          fxGroup.remove(sp.mesh);
          (sp.mesh.material as THREE.Material).dispose();
          activeSparks.splice(i, 1);
          continue;
        }
        sp.vy -= 16 * dt;
        sp.mesh.position.x += sp.vx * dt;
        sp.mesh.position.y += sp.vy * dt;
        sp.mesh.position.z += sp.vz * dt;
        const left = Math.max(0, (sp.expiresAt - now) / 220);
        (sp.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(1, left);
      }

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
          const mapSpan = Math.max(
            mDef.bounds.maxX - mDef.bounds.minX,
            mDef.bounds.maxZ - mDef.bounds.minZ
          ) + 6;
          const scale = rs / mapSpan;
          const cx = rs / 2;
          const cy = rs / 2;

          for (const b of mDef.blocks) {
            const top = b.y + b.h / 2;
            if (b.material === 'glass_wall') {
              rctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
            } else if (top <= 2.4 && b.w >= 4 && b.d >= 4) {
              rctx.fillStyle = 'rgba(100, 116, 139, 0.22)';
            } else {
              rctx.fillStyle = 'rgba(148, 163, 184, 0.36)';
            }
            rctx.fillRect(cx + (b.x - b.w / 2) * scale, cy + (b.z - b.d / 2) * scale, b.w * scale, b.d * scale);
          }

          for (const smk of g.smokes) {
            rctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
            rctx.beginPath();
            rctx.arc(cx + smk.x * scale, cy + smk.z * scale, smk.radius * scale, 0, Math.PI * 2);
            rctx.fill();
          }

          rctx.font = 'bold 10px Chakra Petch, sans-serif';
          rctx.fillStyle = '#F59E0B';
          rctx.fillText('A', cx + mDef.siteA.x * scale - 4, cy + mDef.siteA.z * scale + 3);
          rctx.fillStyle = '#38BDF8';
          rctx.fillText('B', cx + mDef.siteB.x * scale - 4, cy + mDef.siteB.z * scale + 3);

          for (const rp of g.remotePlayers.values()) {
            if (!rp.alive || rp.team !== g.myTeam) continue;
            rctx.fillStyle = rp.team === 'CT' ? '#38BDF8' : '#F59E0B';
            rctx.beginPath();
            rctx.arc(cx + rp.x * scale, cy + rp.z * scale, 3, 0, Math.PI * 2);
            rctx.fill();
          }

          if (g.bomb.status === 'planted') {
            rctx.fillStyle = '#EF4444';
            rctx.fillRect(cx + g.bomb.x * scale - 3, cy + g.bomb.z * scale - 3, 6, 6);
          }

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
      if (hitTimerRef.current) clearTimeout(hitTimerRef.current);
      if (dmgTimerRef.current) clearTimeout(dmgTimerRef.current);
      if (bannerTimerRef.current) clearTimeout(bannerTimerRef.current);
      if (creatorTimerRef.current) clearTimeout(creatorTimerRef.current);
      if (calloutTimerRef.current) clearTimeout(calloutTimerRef.current);
      if (document.pointerLockElement === renderer.domElement) document.exitPointerLock();
      window.removeEventListener('mousemove', onMouseMove);
      renderer.domElement.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mouseup', onMouseUp);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('blur', onBlur);
      ws.close();
      voice.dispose();
      bulletTipGeo.dispose();
      bulletCoreGeo.dispose();
      bulletTailGeo.dispose();
      shellGeo.dispose();
      sparkGeo.dispose();
      impactGeo.dispose();
      bulletTipMat.dispose();
      bulletCoreMat.dispose();
      bulletTailMat.dispose();
      bulletRedMat.dispose();
      shellMat.dispose();
      impactMat.dispose();
      mfCoreMat.dispose();
      mfOuterMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [roomId, password, preferredTeam, initWeaponAmmo, switchWeapon, safeSend]);

  // Mobile Touch Handlers
  const handleLookTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (showBuyMenu || showSettings || showControlsEditor || showChatInput) return;
    const ts = touchStateRef.current;
    if (ts.lookTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    ts.lookTouchId = t.identifier;
    ts.lookLastX = t.clientX;
    ts.lookLastY = t.clientY;
  };

  const handleLookTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const ts = touchStateRef.current;
    if (ts.lookTouchId === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === ts.lookTouchId) {
        const dx = t.clientX - ts.lookLastX;
        const dy = t.clientY - ts.lookLastY;
        ts.lookLastX = t.clientX;
        ts.lookLastY = t.clientY;
        const g = gameRef.current;
        const cfg = controlsRef.current;
        const sens = 0.0045 * cfg.touchLookSensitivity * (g.scoped ? 0.45 : 1);
        const ySign = cfg.invertY ? -1 : 1;
        g.yaw -= dx * sens;
        g.pitch = Math.max(-1.45, Math.min(1.45, g.pitch - dy * sens * ySign));
        break;
      }
    }
  };

  const handleLookTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const ts = touchStateRef.current;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === ts.lookTouchId) {
        ts.lookTouchId = null;
      }
    }
  };

  const handleJoyTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const ts = touchStateRef.current;
    const t = e.changedTouches[0];
    if (!t) return;
    const rect = e.currentTarget.getBoundingClientRect();
    ts.joyTouchId = t.identifier;
    ts.joyOriginX = rect.left + rect.width / 2;
    ts.joyOriginY = rect.top + rect.height / 2;
  };

  const handleJoyTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const ts = touchStateRef.current;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === ts.joyTouchId) {
        const maxR = 38;
        let dx = t.clientX - ts.joyOriginX;
        let dy = t.clientY - ts.joyOriginY;
        const d = Math.hypot(dx, dy);
        if (d > maxR) {
          dx = (dx / d) * maxR;
          dy = (dy / d) * maxR;
        }
        ts.moveStrafe = dx / maxR;
        ts.moveFwd = -dy / maxR;
        setJoyKnob({ x: dx, y: dy });
        break;
      }
    }
  };

  const handleJoyTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const ts = touchStateRef.current;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === ts.joyTouchId) {
        ts.joyTouchId = null;
        ts.moveFwd = 0;
        ts.moveStrafe = 0;
        setJoyKnob({ x: 0, y: 0 });
      }
    }
  };

  const handleMobileAction = (id: MobileControlId, phaseType: 'down' | 'up') => {
    const g = gameRef.current;
    const ts = touchStateRef.current;
    switch (id) {
      case 'fire':
        ts.firing = phaseType === 'down';
        if (phaseType === 'down') g.triggerShotFn?.();
        break;
      case 'aim':
        if (phaseType === 'down') {
          const w = WEAPONS[g.activeWeapon];
          if (w.hasScope) {
            g.scoped = !g.scoped;
            setScoped(g.scoped);
            audioFX.playUiTick(1100);
          }
        }
        break;
      case 'jump':
        if (phaseType === 'down') ts.jumpRequested = true;
        break;
      case 'crouch':
        if (phaseType === 'down') {
          ts.crouching = !ts.crouching;
          setTouchCrouchActive(ts.crouching);
        }
        break;
      case 'reload':
        if (phaseType === 'down') g.triggerReloadFn?.();
        break;
      case 'knife':
        if (phaseType === 'down') {
          const melee = g.ownedWeapons.find((w) => WEAPONS[w].slot === 3) || 'knife';
          switchWeapon(melee);
        }
        break;
      case 'switchWeapon':
        if (phaseType === 'down' && g.ownedWeapons.length > 1) {
          const idx = g.ownedWeapons.indexOf(g.activeWeapon);
          const next = g.ownedWeapons[(idx + 1) % g.ownedWeapons.length];
          switchWeapon(next);
        }
        break;
      case 'grenade':
        if (phaseType === 'down') {
          const grens = g.ownedWeapons.filter((w) => w === 'he' || w === 'smoke' || w === 'flash');
          if (grens.length > 0) {
            if (g.activeWeapon === 'he' || g.activeWeapon === 'smoke' || g.activeWeapon === 'flash') {
              g.triggerShotFn?.();
            } else {
              switchWeapon(grens[0]);
            }
          }
        }
        break;
      case 'interact':
        if (phaseType === 'down') {
          if (g.myTeam === 'T' && g.bomb.status === 'none') {
            safeSend({ type: 'plant_bomb' });
          } else if (g.myTeam === 'CT' && g.bomb.status === 'planted') {
            g.defusingHeld = true;
            safeSend({ type: 'defuse_start' });
          }
        } else if (g.defusingHeld) {
          g.defusingHeld = false;
          safeSend({ type: 'defuse_cancel' });
        }
        break;
      case 'buy':
        if (phaseType === 'down') setShowBuyMenu((v) => !v);
        break;
    }
  };

  const speakingPlayers = playersList.filter((p) => p.speaking);
  const ctPlayers = playersList.filter((p) => p.team === 'CT').sort((a, b) => b.kills - a.kills);
  const tPlayers = playersList.filter((p) => p.team === 'T').sort((a, b) => b.kills - a.kills);

  const buyCategories: Record<'rifles' | 'smg' | 'pistols' | 'utility', WeaponId[]> = {
    rifles: ['famas', 'galil', 'ak47', 'm4a1', 'aug', 'sg553', 'm249', 'negev', 'scout', 'scar20', 'awp'],
    smg: ['mac10', 'mp5', 'mp7', 'ump45', 'bizon', 'p90', 'vector', 'nova', 'xm1014', 'mag7'],
    pistols: ['usp', 'glock', 'dualies', 'cz75', 'fiveseven', 'deagle', 'r8'],
    utility: ['he', 'smoke', 'flash'],
  };

  const keysCfg = controlsSettings.pcKeys;
  const mobileLayout = controlsSettings.mobileLayout;

  return (
    <div className="fixed inset-0 bg-[#0B0E14] select-none overflow-hidden">
      {/* Isolated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Mobile Touch Aim Surface (right/center open space) */}
      {showMobileHud && connected && !showBuyMenu && !showSettings && !showControlsEditor && !showChatInput && (
        <div
          onTouchStart={handleLookTouchStart}
          onTouchMove={handleLookTouchMove}
          onTouchEnd={handleLookTouchEnd}
          onTouchCancel={handleLookTouchEnd}
          className="fixed inset-0 z-10 touch-none"
        />
      )}

      {/* Flashbang Whiteout Overlay */}
      {flashBlindOpacity > 0 && (
        <div
          className="pointer-events-none fixed inset-0 z-30 bg-white"
          style={{ opacity: Math.min(0.98, flashBlindOpacity) }}
        />
      )}

      {/* Red Damage Vignette & Directional Hit Indicator */}
      {damageFlash && (
        <div className="pointer-events-none fixed inset-0 z-20 border-[14px] border-red-600/40 bg-red-600/10 transition-opacity" />
      )}
      {damageFlash && damageDirDeg !== null && (
        <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center">
          <div
            className="relative w-56 h-56"
            style={{ transform: `rotate(${damageDirDeg}deg)` }}
          >
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-12 h-3 rounded-full bg-gradient-to-b from-red-500 to-red-600/20 shadow-[0_0_16px_rgba(239,68,68,0.9)]" />
          </div>
        </div>
      )}

      {/* AWP / Scope Overlay */}
      {scoped && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="w-full h-full bg-black/75 flex items-center justify-center">
            <div className="relative w-[70vh] h-[70vh] rounded-full border-4 border-black bg-transparent shadow-[0_0_0_100vmax_rgba(0,0,0,0.94)]">
              <div className="absolute inset-x-0 top-1/2 h-[1.5px] bg-black/90" />
              <div className="absolute inset-y-0 left-1/2 w-[1.5px] bg-black/90" />
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-red-500" />
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Center Crosshair, Hitmarker & Reload Progress */}
      {!scoped && alive && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <div
              className="absolute h-[2px]"
              style={{
                width: controlsSettings.crosshairSize,
                left: `calc(50% - ${controlsSettings.crosshairSize + 3}px)`,
                backgroundColor: controlsSettings.crosshairColor,
              }}
            />
            <div
              className="absolute h-[2px]"
              style={{
                width: controlsSettings.crosshairSize,
                right: `calc(50% - ${controlsSettings.crosshairSize + 3}px)`,
                backgroundColor: controlsSettings.crosshairColor,
              }}
            />
            <div
              className="absolute w-[2px]"
              style={{
                height: controlsSettings.crosshairSize,
                top: `calc(50% - ${controlsSettings.crosshairSize + 3}px)`,
                backgroundColor: controlsSettings.crosshairColor,
              }}
            />
            <div
              className="absolute w-[2px]"
              style={{
                height: controlsSettings.crosshairSize,
                bottom: `calc(50% - ${controlsSettings.crosshairSize + 3}px)`,
                backgroundColor: controlsSettings.crosshairColor,
              }}
            />
            {hitMarker !== 'none' && (
              <div
                className={`absolute w-5 h-5 rotate-45 border-2 ${
                  hitMarker === 'head' ? 'border-red-500 scale-125' : 'border-white'
                }`}
              />
            )}
            {hitDamageBadge && (
              <div
                className={`absolute -top-7 px-1.5 py-0.5 rounded font-mono-num text-[11px] font-black shadow ${
                  hitDamageBadge.head
                    ? 'bg-red-600/90 text-white'
                    : 'bg-amber-500/90 text-black'
                }`}
              >
                -{hitDamageBadge.amount}
              </div>
            )}
            {reloading && (
              <div className="absolute -bottom-6 w-20 h-1.5 rounded-full bg-slate-900/90 border border-white/20 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-[width] duration-75"
                  style={{ width: `${Math.round(reloadProgress * 100)}%` }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Killstreak / Headshot Callout */}
      {killCallout && (
        <div className="pointer-events-none fixed top-28 left-1/2 -translate-x-1/2 z-20">
          <div
            className={`px-4 py-1 rounded font-display font-bold text-xs tracking-widest uppercase shadow-lg border ${
              killCallout.head
                ? 'bg-red-600/90 text-white border-amber-300'
                : 'bg-slate-900/90 text-amber-300 border-amber-500/50'
            }`}
          >
            {killCallout.text}
          </div>
        </div>
      )}

      {/* Portrait Mobile Hint */}
      {device.formFactor === 'mobile' && device.orientation === 'portrait' && !dismissPortraitHint && (
        <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-30 bg-[#121721]/95 border border-sky-400/50 text-sky-200 px-3.5 py-2 rounded-lg text-xs flex items-center gap-2 shadow-xl">
          <RotateCw className="w-4 h-4 text-sky-400 shrink-0" />
          <span>Gira tu teléfono en horizontal para apuntar mejor</span>
          <button
            onClick={() => setDismissPortraitHint(true)}
            className="text-slate-400 hover:text-white p-0.5"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top-Left Tactical Radar & Server Info */}
      <div className="fixed top-3 left-3 z-20 flex flex-col gap-2 pointer-events-none">
        <div className="relative border border-white/15 bg-[#0B0E14]/85 rounded-lg overflow-hidden">
          <canvas
            ref={radarCanvasRef}
            width={device.formFactor === 'mobile' ? 112 : device.formFactor === 'tablet' ? 136 : 152}
            height={device.formFactor === 'mobile' ? 112 : device.formFactor === 'tablet' ? 136 : 152}
            className="block"
          />
          <div className="px-2 py-1 text-[11px] font-mono-num text-slate-300 border-t border-white/10 flex items-center justify-between">
            <span className="truncate max-w-[92px]">{MAPS[mapId].name}</span>
            <span className="text-emerald-400">{pingMs}ms</span>
          </div>
        </div>
      </div>

      {/* Top-Center Match Score & Round Timer */}
      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center gap-1.5">
        <div className="flex items-center bg-[#121721]/90 border border-white/15 rounded-lg overflow-hidden shadow-lg">
          <div className="px-3.5 py-1 bg-sky-500/20 border-r border-white/10 text-center">
            <div className="text-[10px] text-sky-300 font-semibold">CT</div>
            <div className="text-lg sm:text-xl font-display font-bold text-white font-mono-num">{roundCT}</div>
          </div>
          <div className="px-4 py-1 text-center min-w-[84px]">
            {bombStatus === 'planted' ? (
              <div className="flex flex-col items-center text-red-400">
                <Bomb className="w-4 h-4 mb-0.5" />
                <span className="text-sm font-mono-num font-bold">{bombTimerSec}s · {bombSite}</span>
              </div>
            ) : (
              <>
                <div className="text-[10px] text-slate-400 uppercase">
                  {phase === 'freeze' ? 'Compra (20s)' : mode === 'training' ? 'Práctica' : mode}
                </div>
                <div className="text-lg sm:text-xl font-display font-bold text-amber-400 font-mono-num">
                  {mode === 'training' ? 'LIBRE' : `${Math.floor(timeLeftSec / 60)}:${String(timeLeftSec % 60).padStart(2, '0')}`}
                </div>
              </>
            )}
          </div>
          <div className="px-3.5 py-1 bg-amber-500/20 border-l border-white/10 text-center">
            <div className="text-[10px] text-amber-300 font-semibold">T</div>
            <div className="text-lg sm:text-xl font-display font-bold text-white font-mono-num">{roundT}</div>
          </div>
        </div>

        {phase === 'freeze' && (
          <div className="px-4 py-1.5 rounded bg-amber-500/95 text-black font-display font-bold text-xs tracking-wide shadow-lg border border-amber-300">
            FASE DE COMPRA ({timeLeftSec}s) · Pulsa [{formatKeyCode(keysCfg.buy)}] para comprar armas
          </div>
        )}

        {mode === 'training' && (
          <div className="px-3.5 py-1 rounded bg-[#0B0E14]/90 border border-emerald-400/50 text-emerald-300 text-[11px] font-display font-bold">
            MODO ENTRENAMIENTO · Pulsa [{formatKeyCode(keysCfg.buy)}] para probar cualquier arma gratis
          </div>
        )}

        {mode === 'gungame' && (
          <div className="px-3 py-0.5 rounded bg-[#0B0E14]/90 border border-sky-400/40 text-sky-300 text-[11px] font-display font-bold">
            Carrera Armamento · Nivel {Math.min(gunGameLevel + 1, GUN_GAME_ORDER.length)}/{GUN_GAME_ORDER.length}
          </div>
        )}

        {creatorAnnouncement && (
          <div className="px-5 py-2 bg-gradient-to-r from-amber-500 via-yellow-400 to-amber-500 text-black font-display font-bold text-xs sm:text-sm tracking-wide rounded-md shadow-xl border border-white/40">
            [CREADOR] {creatorAnnouncement}
          </div>
        )}
        {roundBanner && (
          <div className="px-5 py-2 bg-[#0B0E14]/95 border border-amber-500/60 text-amber-300 font-display font-bold text-xs sm:text-sm tracking-wide rounded-md">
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
      <div className="fixed top-3 right-3 z-20 flex flex-col items-end gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2">
          <button
            onClick={toggleVoice}
            className={`px-2.5 sm:px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 border transition-colors ${
              micStatus === 'ready'
                ? isSpeaking
                  ? 'bg-emerald-500 text-black border-emerald-400'
                  : 'bg-[#121721]/90 text-emerald-400 border-emerald-500/40'
                : 'bg-[#121721]/90 text-slate-300 border-white/15 hover:border-amber-500/50'
            }`}
          >
            {micStatus === 'ready' ? <Mic className="w-3.5 h-3.5" /> : <MicOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">
              {micStatus === 'ready' ? (pttMode ? `Voz [${formatKeyCode(keysCfg.voice)}]` : 'Voz Activa') : 'Voz'}
            </span>
          </button>

          {mode !== 'gungame' && (
            <button
              onClick={() => setShowBuyMenu((v) => !v)}
              className="px-2.5 sm:px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 bg-[#121721]/90 text-amber-400 border border-white/15 hover:border-amber-500/50"
            >
              <ShoppingCart className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tienda [{formatKeyCode(keysCfg.buy)}]</span>
            </button>
          )}

          <button
            onClick={() => setShowScoreboard((v) => !v)}
            className="p-1.5 rounded bg-[#121721]/90 text-slate-300 border border-white/15 hover:text-white"
            title="Marcador [Tab]"
          >
            <Users className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowChatInput((v) => !v)}
            className="p-1.5 rounded bg-[#121721]/90 text-slate-300 border border-white/15 hover:text-white"
            title="Chat [Enter]"
          >
            <MessageSquare className="w-4 h-4" />
          </button>

          <button
            onClick={() => setShowSettings((v) => !v)}
            className="p-1.5 rounded bg-[#121721]/90 text-slate-300 border border-white/15 hover:text-white"
            title="Ajustes y Controles"
          >
            <Settings className="w-4 h-4" />
          </button>

          <button
            onClick={onExit}
            className="px-2.5 sm:px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1.5 bg-red-950/80 text-red-300 border border-red-500/30 hover:bg-red-900"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Salir</span>
          </button>
        </div>

        <div className="flex flex-col items-end gap-1 pointer-events-none mt-1">
          {killFeed.map((kf) => (
            <div
              key={kf.id}
              className="px-2.5 py-1 rounded bg-[#0B0E14]/85 border border-white/10 text-xs flex items-center gap-1.5"
            >
              {kf.attackerIsCreator && <CreatorBadge compact />}
              {kf.attackerTag && <TagBadge tag={kf.attackerTag} compact />}
              <span className={kf.attackerTeam === 'CT' ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {kf.attackerName}
              </span>
              <span className="text-slate-400 text-[11px]">
                [{WEAPONS[kf.weaponId].name}]{kf.headshot ? ' HS' : ''}
              </span>
              {kf.victimIsCreator && <CreatorBadge compact />}
              {kf.victimTag && <TagBadge tag={kf.victimTag} compact />}
              <span className={kf.victimTeam === 'CT' ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {kf.victimName}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Bottom-Left Health, Armor, Money & Voice Activity */}
      <div className="fixed bottom-3 left-3 z-20 flex flex-col gap-2 pointer-events-none">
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

        <div className="flex flex-col gap-1 max-w-xs">
          {chatMessages.map((c) => (
            <div key={c.id} className="px-2 py-0.5 rounded bg-[#0B0E14]/75 text-xs flex flex-wrap items-center gap-1">
              <span className="text-slate-400">{c.scope === 'team' ? '[EQUIPO]' : '[TODOS]'}</span>
              {c.senderIsCreator && <CreatorBadge compact />}
              {c.senderTag && <TagBadge tag={c.senderTag} compact />}
              <span className={c.team === 'CT' ? 'text-sky-400 font-semibold' : 'text-amber-400 font-semibold'}>
                {c.senderName}:
              </span>
              <span className="text-slate-100">{c.text}</span>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-3 px-4 py-2 rounded-lg bg-[#101520]/95 border border-white/15 shadow-[0_6px_20px_rgba(0,0,0,0.45)]">
          <div>
            <div className="text-[10px] text-slate-400 tracking-wider">SALUD</div>
            <div className={`text-xl sm:text-2xl font-display font-bold font-mono-num ${hp > 35 ? 'text-white' : 'text-red-500'}`}>
              {hp}
            </div>
          </div>
          <div className="w-px h-7 bg-white/10" />
          <div className="flex items-center gap-1.5">
            <Shield className={`w-4 h-4 ${helmet ? 'text-sky-400' : 'text-slate-400'}`} />
            <div className="text-lg sm:text-xl font-display font-bold text-slate-200 font-mono-num">{armor}</div>
          </div>
          <div className="w-px h-7 bg-white/10" />
          <div className="text-lg sm:text-xl font-display font-bold text-emerald-400 font-mono-num">${money}</div>
        </div>
      </div>

      {/* Bottom-Right Weapon & Ammo */}
      <div className="fixed bottom-3 right-3 z-20 flex flex-col items-end gap-1.5 pointer-events-none">
        <div className="hidden sm:flex items-center gap-1.5 flex-wrap justify-end max-w-md">
          {ownedWeapons.map((wId) => (
            <div
              key={wId}
              className={`px-2 py-1 rounded text-[11px] font-semibold border transition-colors ${
                activeWeapon === wId
                  ? 'bg-amber-500 text-black border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                  : 'bg-[#101520]/90 text-slate-300 border-white/10'
              }`}
            >
              {WEAPONS[wId].slot}. {WEAPONS[wId].name}
            </div>
          ))}
        </div>

        <div className="px-4 py-2 rounded-lg bg-[#101520]/95 border border-white/15 shadow-[0_6px_20px_rgba(0,0,0,0.45)] flex items-baseline gap-2">
          <span className="text-xs text-amber-400 font-semibold mr-1">{WEAPONS[activeWeapon].name}</span>
          {WEAPONS[activeWeapon].slot === 3 ? (
            <span className="text-lg font-display font-bold text-slate-200">∞</span>
          ) : reloading ? (
            <span className="text-sm font-display font-bold text-amber-400">RECARGANDO...</span>
          ) : (
            <>
              <span className="text-xl sm:text-2xl font-display font-bold text-white font-mono-num">{ammoInMag}</span>
              <span className="text-sm text-slate-400 font-mono-num">/ {ammoReserve}</span>
            </>
          )}
        </div>
      </div>

      {/* Draggable-Customized Mobile Touch Controls Overlay */}
      {showMobileHud && connected && !showBuyMenu && !showSettings && !showControlsEditor && !showChatInput && !matchBanner && (
        <div className="fixed inset-0 z-20 pointer-events-none">
          {/* Virtual Joystick */}
          {mobileLayout.joystick.visible && (
            <div
              onTouchStart={handleJoyTouchStart}
              onTouchMove={handleJoyTouchMove}
              onTouchEnd={handleJoyTouchEnd}
              onTouchCancel={handleJoyTouchEnd}
              style={{
                left: `${mobileLayout.joystick.x}%`,
                top: `${mobileLayout.joystick.y}%`,
                transform: `translate(-50%, -50%) scale(${mobileLayout.joystick.scale})`,
                opacity: mobileLayout.joystick.opacity,
              }}
              className="pointer-events-auto absolute w-28 h-28 rounded-full bg-slate-900/55 border-2 border-white/25 flex items-center justify-center touch-none"
            >
              <div
                style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
                className="w-12 h-12 rounded-full bg-amber-500/85 border-2 border-white shadow-lg"
              />
            </div>
          )}

          {/* Action Touch Buttons */}
          {(
            [
              { id: 'fire', label: 'DISPARO', cls: 'w-16 h-16 bg-amber-500/85 text-black border-white font-bold' },
              { id: 'aim', label: 'MIRA', cls: 'w-12 h-12 bg-slate-900/80 text-sky-300 border-sky-400/50' },
              { id: 'jump', label: 'SALTAR', cls: 'w-12 h-12 bg-slate-900/80 text-white border-white/25' },
              {
                id: 'crouch',
                label: 'AGACHAR',
                cls: `w-12 h-12 border-white/25 ${touchCrouchActive ? 'bg-sky-500 text-black' : 'bg-slate-900/80 text-white'}`,
              },
              { id: 'reload', label: 'RECARGA', cls: 'w-12 h-12 bg-slate-900/80 text-amber-300 border-white/25' },
              { id: 'knife', label: 'CUCHILLO', cls: 'w-11 h-11 bg-slate-900/80 text-slate-200 border-white/25' },
              { id: 'switchWeapon', label: 'ARMA', cls: 'w-11 h-11 bg-slate-900/80 text-slate-200 border-white/25' },
              { id: 'grenade', label: 'GRANADA', cls: 'w-11 h-11 bg-slate-900/80 text-emerald-300 border-emerald-400/40' },
              { id: 'interact', label: 'C4 [E]', cls: 'w-12 h-12 bg-red-600/80 text-white border-red-300' },
              { id: 'buy', label: 'TIENDA', cls: 'w-11 h-11 bg-slate-900/80 text-amber-400 border-amber-500/40' },
            ] as Array<{ id: MobileControlId; label: string; cls: string }>
          ).map((btn) => {
            const cfg = mobileLayout[btn.id];
            if (!cfg.visible) return null;
            if (btn.id === 'buy' && mode === 'gungame') return null;
            return (
              <button
                key={btn.id}
                type="button"
                onTouchStart={(e) => {
                  e.stopPropagation();
                  handleMobileAction(btn.id, 'down');
                }}
                onTouchEnd={(e) => {
                  e.stopPropagation();
                  handleMobileAction(btn.id, 'up');
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  handleMobileAction(btn.id, 'down');
                }}
                onMouseUp={(e) => {
                  e.stopPropagation();
                  handleMobileAction(btn.id, 'up');
                }}
                style={{
                  left: `${cfg.x}%`,
                  top: `${cfg.y}%`,
                  transform: `translate(-50%, -50%) scale(${cfg.scale})`,
                  opacity: cfg.opacity,
                }}
                className={`pointer-events-auto absolute rounded-full border-2 flex items-center justify-center text-[10px] font-display font-bold shadow-lg active:scale-95 touch-none ${btn.cls}`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Desktop Click-to-Lock Prompt (only when NOT in mobile mode) */}
      {!showMobileHud && connected && !pointerLocked && !showBuyMenu && !showSettings && !showControlsEditor && !showChatInput && !matchBanner && (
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
              <span>
                {formatKeyCode(keysCfg.forward)}/{formatKeyCode(keysCfg.left)}/{formatKeyCode(keysCfg.backward)}/
                {formatKeyCode(keysCfg.right)} · Moverse
              </span>
              <span>Clic Izq · Disparar / Lanzar</span>
              <span>Clic Der · Mira / Zoom</span>
              <span>{formatKeyCode(keysCfg.reload)} · Recargar</span>
              <span>
                {formatKeyCode(keysCfg.slot1)}-{formatKeyCode(keysCfg.slot6)} · Armas/Granadas
              </span>
              <span>{formatKeyCode(keysCfg.buy)} · Tienda CS</span>
              <span>{formatKeyCode(keysCfg.interact)} · Plantar / Desactivar</span>
              <span>{formatKeyCode(keysCfg.voice)} · Chat de Voz</span>
              <span>{formatKeyCode(keysCfg.inspect)} · Inspeccionar Skin</span>
              <span>Tab · Marcador</span>
            </div>
          </div>
        </div>
      )}

      {/* Spectator / Dead Banner */}
      {connected && !alive && !matchBanner && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-10 px-5 py-2 rounded bg-red-950/90 border border-red-500/40 text-red-200 text-sm font-semibold">
          {mode === 'training'
            ? 'Eliminado · Reapareciendo en 1.2s...'
            : mode === 'tdm' || mode === 'gungame'
            ? 'Eliminado · Reapareciendo en 2.5s...'
            : 'Eliminado · Esperando siguiente ronda'}
        </div>
      )}

      {/* Categorized Tactical Buy Menu [B] */}
      {showBuyMenu && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-3xl bg-[#121721] border border-white/15 rounded-xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-white/10">
              <div>
                <h2 className="text-xl font-display font-bold text-white">
                  {mode === 'training' ? 'Armería Libre de Entrenamiento' : 'Armería Táctica de Partida'}
                </h2>
                <p className="text-xs text-slate-400">
                  Equipo {myTeam === 'CT' ? 'Antiterrorista' : 'Terrorista'} ·{' '}
                  {mode === 'training' ? (
                    <span className="text-emerald-400 font-semibold">Armas gratis e ilimitadas para practicar</span>
                  ) : (
                    <>
                      Fondos disponibles:{' '}
                      <span className="text-emerald-400 font-mono-num font-bold">${money}</span>
                    </>
                  )}
                </p>
              </div>
              <button
                onClick={() => setShowBuyMenu(false)}
                className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Cerrar [{formatKeyCode(keysCfg.buy)}]
              </button>
            </div>

            <div className="flex flex-wrap gap-2 mb-4">
              {[
                { id: 'rifles' as const, label: 'Rifles, Ametralladoras y Francotiradores' },
                { id: 'smg' as const, label: 'Subfusiles y Escopetas' },
                { id: 'pistols' as const, label: 'Pistolas' },
                { id: 'utility' as const, label: 'Granadas (Humo, Flash, HE)' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setBuyTab(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    buyTab === cat.id
                      ? 'bg-amber-500 text-black'
                      : 'bg-[#0B0E14] text-slate-300 border border-white/10 hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 mb-4">
              {buyCategories[buyTab].map((wId) => {
                const w = WEAPONS[wId];
                const canAfford = money >= w.price;
                const alreadyOwned = ownedWeapons.includes(wId);
                return (
                  <button
                    key={wId}
                    disabled={!canAfford || alreadyOwned}
                    onClick={() => buyItem(wId)}
                    className={`p-3 rounded-lg border text-left transition-all ${
                      alreadyOwned
                        ? 'bg-amber-500/15 border-amber-500/70 shadow-[0_0_15px_rgba(245,158,11,0.12)]'
                        : canAfford
                        ? 'bg-[#0B0E14] border-white/10 hover:border-amber-500/60 hover:bg-[#131926]'
                        : 'bg-[#0B0E14]/40 border-white/5 opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-sm font-display font-bold text-white">{w.name}</span>
                      <span className={`text-xs font-mono-num font-bold ${alreadyOwned ? 'text-amber-300' : 'text-emerald-400'}`}>
                        {alreadyOwned ? 'Equipada' : `$${w.price}`}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 mb-2">
                      {w.category} · {w.damage > 0 ? `Daño ${w.damage}${w.pellets ? `x${w.pellets}` : ''} · ${w.magSize} balas` : 'Utilidad Táctica'}
                    </div>
                    {w.damage > 0 && (
                      <div className="h-1 w-full bg-slate-800 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400"
                          style={{ width: `${Math.min(100, Math.round((w.damage * (w.pellets ? 2 : 1)) / 1.15))}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-white/10">
              <button
                disabled={money < 650 || armor >= 100}
                onClick={() => buyItem('kevlar')}
                className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-sky-400/50 disabled:opacity-40 flex items-center justify-between"
              >
                <span className="text-sm font-semibold text-white">Chaleco Kevlar (100)</span>
                <span className="text-xs font-mono-num text-emerald-400 font-bold">$650</span>
              </button>
              <button
                disabled={money < 1000 || (helmet && armor >= 100)}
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
        <div
          onClick={() => setShowScoreboard(false)}
          className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl bg-[#121721]/95 border border-white/15 rounded-xl p-5 shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2 border-b border-white/10">
              <div className="flex items-center gap-2.5">
                <span className="font-display font-bold text-lg text-white">{roomName}</span>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(roomId).catch(() => {});
                    setCopiedRoomId(true);
                    setTimeout(() => setCopiedRoomId(false), 2000);
                  }}
                  className="px-2 py-0.5 rounded bg-[#0B0E14] border border-white/15 hover:border-amber-400 text-[11px] font-mono text-amber-300 flex items-center gap-1"
                  title="Copiar ID de Sala para invitar amigos"
                >
                  <span>ID: {roomId}</span>
                  {copiedRoomId ? <CheckCheck className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-xs text-slate-400 font-mono-num">
                  CT {roundCT} — {roundT} T · Primero a 5 rondas · {pingMs}ms
                </span>
                <button
                  onClick={() => setShowScoreboard(false)}
                  className="p-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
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
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="text-[10px] font-semibold" style={{ color: rank.color }}>
                              {rank.name}
                            </span>
                            {p.isCreator && <CreatorBadge compact />}
                            {p.clanTag && <TagBadge tag={p.clanTag} compact />}
                            <span className={`truncate ${p.alive ? 'text-white' : 'text-slate-500 line-through'}`}>
                              {p.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 font-mono-num text-slate-300 shrink-0">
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
                            {isCreatorProfile(profile) && !p.isBot && p.id !== myId && !p.isCreator && (
                              <button
                                onClick={async () => {
                                  const token = await getAuthIdToken();
                                  if (!token) return;
                                  await fetch('/api/creator/action', {
                                    method: 'POST',
                                    headers: {
                                      'Content-Type': 'application/json',
                                      Authorization: `Bearer ${token}`,
                                    },
                                    body: JSON.stringify({
                                      action: 'ban',
                                      targetId: p.id,
                                      targetName: p.name,
                                      reason: 'Expulsado desde partida por el Creador',
                                    }),
                                  });
                                }}
                                className="px-1.5 py-0.5 rounded bg-red-600/30 border border-red-500/40 text-red-300 hover:bg-red-600/50 text-[10px] font-bold pointer-events-auto"
                                title="Banear jugador de la sala"
                              >
                                Ban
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
      {showSettings && !showControlsEditor && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md bg-[#121721] border border-white/15 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-lg font-display font-bold text-white">Ajustes de Combate y Voz</h3>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-[11px] text-sky-300 font-semibold">
                {device.formFactor === 'mobile' ? (
                  <Smartphone className="w-3 h-3" />
                ) : device.formFactor === 'tablet' ? (
                  <Tablet className="w-3 h-3" />
                ) : (
                  <Monitor className="w-3 h-3" />
                )}
                {device.label}
              </span>
            </div>

            <div className="text-[11px] text-slate-400 bg-[#0B0E14] px-3 py-2 rounded-lg border border-white/10 flex items-center justify-between">
              <span>
                Pantalla {device.viewportWidth}×{device.viewportHeight} · Entrada{' '}
                {device.activeInput === 'touch' ? 'Táctil' : 'Ratón/Teclado'}
              </span>
              <span className="text-emerald-400 font-semibold">
                Gráficos{' '}
                {device.performanceTier === 'high'
                  ? 'Alto'
                  : device.performanceTier === 'balanced'
                  ? 'Equilibrado'
                  : 'Fluido'}
              </span>
            </div>

            <div className="text-[11px] bg-[#0B0E14] px-3 py-2 rounded-lg border border-amber-500/25 flex items-center justify-between">
              <span className="text-slate-300 font-mono">
                ID de Sala: <strong className="text-amber-300 select-all">{roomId}</strong>
              </span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(roomId).catch(() => {});
                  setCopiedRoomId(true);
                  setTimeout(() => setCopiedRoomId(false), 2000);
                }}
                className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-slate-200 font-semibold flex items-center gap-1"
              >
                {copiedRoomId ? <CheckCheck className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedRoomId ? 'Copiado' : 'Copiar ID'}</span>
              </button>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">
                Sensibilidad del Ratón ({controlsSettings.mouseSensitivity.toFixed(2)}x)
              </label>
              <input
                type="range"
                min="0.25"
                max="3.0"
                step="0.05"
                value={controlsSettings.mouseSensitivity}
                onChange={(e) => onUpdateControls({ ...controlsSettings, mouseSensitivity: Number(e.target.value) })}
                className="w-full accent-amber-500"
              />
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Controles Móviles en Pantalla</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'auto' as const, label: 'Automático' },
                  { id: 'always' as const, label: 'Siempre' },
                  { id: 'off' as const, label: 'Solo PC' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => onUpdateControls({ ...controlsSettings, mobileMode: opt.id })}
                    className={`py-1.5 rounded text-xs font-semibold border ${
                      controlsSettings.mobileMode === opt.id
                        ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                        : 'bg-[#0B0E14] border-white/10 text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setShowControlsEditor(true)}
                className="py-2.5 px-3 rounded-lg bg-[#0B0E14] border border-amber-500/40 hover:border-amber-400 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Sliders className="w-3.5 h-3.5 shrink-0" />
                <span>Controles</span>
              </button>
              <button
                onClick={() => {
                  safeSend({ type: 'switch_team' });
                  setShowSettings(false);
                }}
                className="py-2.5 px-3 rounded-lg bg-[#0B0E14] border border-sky-400/40 hover:border-sky-300 text-sky-300 text-xs font-bold flex items-center justify-center gap-1.5"
              >
                <Repeat className="w-3.5 h-3.5 shrink-0" />
                <span>Ir a {myTeam === 'CT' ? 'Terroristas' : 'CT'}</span>
              </button>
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
                {pttMode ? `Pulsar [${formatKeyCode(keysCfg.voice)}]` : 'Micrófono Abierto'}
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

      {/* Full Interactive Controls Editor Overlay in Match */}
      {showControlsEditor && (
        <div className="fixed inset-0 z-40 bg-[#0B0E14]/95 overflow-y-auto p-4 sm:p-8">
          <div className="max-w-5xl mx-auto">
            <ControlsEditor
              settings={controlsSettings}
              onChange={onUpdateControls}
              onClose={() => setShowControlsEditor(false)}
            />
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
