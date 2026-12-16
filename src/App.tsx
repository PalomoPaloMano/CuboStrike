import React, { Component, useEffect, useRef, useState } from 'react';
import {
  Crosshair,
  Plus,
  RefreshCw,
  Server,
  Users,
  Lock,
  Mic,
  UserCheck,
  LogOut,
  Sliders,
  Edit3,
  Check,
  Sparkles,
  AlertCircle,
  X,
  Shuffle,
  Monitor,
  Smartphone,
  Tablet,
  Copy,
  Hash,
  ShieldAlert,
  Target,
} from 'lucide-react';
import {
  ALL_MAP_IDS,
  CUSTOMIZABLE_WEAPON_IDS,
  MAPS,
  SKINS,
  VIP_DAILY_COINS,
  WEAPONS,
  STARTING_MATCH_MONEY,
  getCharacterById,
  getPlayerLevel,
  getRankForMmr,
  type DailyMissionDef,
  type GameMode,
  type MapId,
  type RankTier,
  type ServerRoomSummary,
  type Team,
  type WeaponId,
  type WeaponSkin,
} from './shared/gameData';
import { MAP_PREVIEW_IMAGES } from './client/mapAssets';
import {
  loadControlsSettings,
  saveControlsSettings,
  type ControlsSettings,
} from './client/controlsConfig';
import {
  addFriendInDb,
  claimDailyVipCoinsInDb,
  consumeGoogleRedirect,
  createDefaultGuestProfile,
  equipSkinHelper,
  fetchFriends,
  formatNumericUid,
  getOrCreatePlayerProfile,
  isCreatorProfile,
  loginWithGoogle,
  loginWithGoogleRedirect,
  logoutUser,
  normalizeInitialMmr,
  parseFriendlyAuthError,
  recordMatchResult,
  redeemPromoCodeInDb,
  savePlayerProfile,
  subscribeAuth,
  type PlayerProfile,
} from './client/firebaseService';
import { GameArena, type MatchOverPayload } from './components/GameArena';
import { ArmoryPanel } from './components/ArmoryPanel';
import { ShopPanel } from './components/ShopPanel';
import { RankedPanel } from './components/RankedPanel';
import { RankingPanel } from './components/RankingPanel';
import { ClansPanel } from './components/ClansPanel';
import { ControlsEditor } from './components/ControlsEditor';
import { ProfilePanel } from './components/ProfilePanel';
import { CharactersPanel } from './components/CharactersPanel';
import { FriendsPanel } from './components/FriendsPanel';
import { PlayerInspectModal, type InspectablePlayer } from './components/PlayerInspectModal';
import { CreatorBadge, PlayerAvatar, TagBadge } from './components/PlayerAvatar';
import { IntroSplash } from './components/IntroSplash';
import { WeaponPreview3D } from './components/WeaponPreview3D';
import { audioFX } from './client/audio';
import { useDeviceProfile } from './client/deviceInfo';

type Tab = 'play' | 'ranking' | 'characters' | 'friends' | 'profile' | 'shop' | 'armory' | 'ranked' | 'clans' | 'controls';

const SHOWCASE_WEAPONS: WeaponId[] = [
  'ak47',
  'm4a1',
  'awp',
  'vector',
  'mag7',
  'deagle',
  'r8',
  'gloves',
  'stiletto',
];

class ErrorBoundary extends Component<{ children: React.ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-[#0B0E14] text-white flex items-center justify-center p-6">
          <div className="max-w-md bg-[#121721] border border-red-500/40 rounded-xl p-6 space-y-3">
            <h2 className="text-lg font-display font-bold text-red-400">Error de Aplicación</h2>
            <p className="text-xs text-slate-300 break-words">{this.state.error.message}</p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded bg-amber-500 text-black text-xs font-bold"
            >
              Recargar CuboStrike
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const MODE_LABELS: Record<GameMode, string> = {
  competitive: 'Competitivo 5v5',
  defusal: 'Desactivar Bomba',
  tdm: 'Duelo por Equipos',
  gungame: 'Carrera de Armamento',
  training: 'Entrenamiento Libre',
};

const MODE_SUBLABELS: Record<GameMode, string> = {
  competitive: '5 rondas · Compra 20s',
  defusal: 'Bomba C4 · Compra 20s',
  tdm: 'Reaparición rápida',
  gungame: 'Cambio por baja',
  training: 'Armas gratis · Práctica',
};

function MainApp() {
  const [showIntro, setShowIntro] = useState(true);
  const [tab, setTab] = useState<Tab>('play');
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    try {
      const saved = localStorage.getItem('cubostrike_guest');
      if (saved) {
        const parsed = JSON.parse(saved) as PlayerProfile;
        return {
          ...parsed,
          mmr: normalizeInitialMmr(parsed.mmr, parsed),
        };
      }
    } catch {}
    return createDefaultGuestProfile('Operador');
  });
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const device = useDeviceProfile();

  const [controlsSettings, setControlsSettings] = useState<ControlsSettings>(() =>
    loadControlsSettings()
  );

  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.username);
  const [showcaseWeapon, setShowcaseWeapon] = useState<WeaponId>('ak47');

  const [servers, setServers] = useState<ServerRoomSummary[]>([]);
  const [loadingServers, setLoadingServers] = useState(false);
  const [previewMapIdx, setPreviewMapIdx] = useState<number>(() =>
    Math.floor(Math.random() * ALL_MAP_IDS.length)
  );
  const [selectedMode, setSelectedMode] = useState<GameMode>('competitive');
  const [preferredTeam, setPreferredTeam] = useState<Team | undefined>(undefined);
  const [deploying, setDeploying] = useState(false);

  // Active Match Room State
  const [activeRoom, setActiveRoom] = useState<{ id: string; name: string; password?: string } | null>(null);

  // Create / Join Custom Room Modal
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [roomModalTab, setRoomModalTab] = useState<'create' | 'join'>('create');
  const [customRoomName, setCustomRoomName] = useState('Sala Táctica Privada');
  const [customRoomMap, setCustomRoomMap] = useState<MapId | 'random'>('random');
  const [customRoomMode, setCustomRoomMode] = useState<GameMode>('defusal');
  const [customFillBots, setCustomFillBots] = useState(true);
  const [customPassword, setCustomPassword] = useState('');
  const [joinModalRoomId, setJoinModalRoomId] = useState('');
  const [joinModalPassword, setJoinModalPassword] = useState('');
  const [joinModalError, setJoinModalError] = useState<string | null>(null);
  const [joinModalBusy, setJoinModalBusy] = useState(false);
  const [passwordModal, setPasswordModal] = useState<{ server: ServerRoomSummary; input: string } | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [verifyingPassword, setVerifyingPassword] = useState(false);
  const [roomIdInput, setRoomIdInput] = useState('');
  const [roomIdError, setRoomIdError] = useState<string | null>(null);
  const [joiningById, setJoiningById] = useState(false);
  const [copiedServerId, setCopiedServerId] = useState<string | null>(null);
  const [inspectedPlayer, setInspectedPlayer] = useState<InspectablePlayer | null>(null);
  const [friendUids, setFriendUids] = useState<Set<string>>(new Set());

  const handleUpdateControls = (next: ControlsSettings) => {
    setControlsSettings(next);
    saveControlsSettings(next);
  };

  // Persist guest profile locally
  useEffect(() => {
    if (!isSignedIn) {
      try {
        localStorage.setItem('cubostrike_guest', JSON.stringify(profile));
      } catch {}
    }
  }, [profile, isSignedIn]);

  // Firebase Auth listener + Google Redirect handler
  useEffect(() => {
    let active = true;
    consumeGoogleRedirect().then(async (redirectUser) => {
      if (!active || !redirectUser) return;
      try {
        setAuthError(null);
        const loaded = await getOrCreatePlayerProfile(redirectUser, profileRef.current);
        if (!active) return;
        setIsSignedIn(true);
        setProfile(loaded);
        setNameInput(loaded.username);
        setTab('profile');
      } catch (err) {
        if (!active) return;
        setIsSignedIn(false);
        setAuthError(parseFriendlyAuthError(err));
      }
    });

    const unsub = subscribeAuth(async (user) => {
      if (!active) return;
      if (user) {
        try {
          setAuthError(null);
          const loaded = await getOrCreatePlayerProfile(user, profileRef.current);
          if (!active) return;
          setIsSignedIn(true);
          setProfile(loaded);
          setNameInput(loaded.username);
          if (sessionStorage.getItem('cubostrike_redirect_pending') === '1') {
            sessionStorage.removeItem('cubostrike_redirect_pending');
            setTab('profile');
          }
        } catch (err) {
          if (!active) return;
          setIsSignedIn(false);
          setAuthError(parseFriendlyAuthError(err));
        } finally {
          if (active) setAuthLoading(false);
        }
      } else {
        setIsSignedIn(false);
        setAuthLoading(false);
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!isSignedIn || !profile.uid) {
      setFriendUids(new Set());
      return;
    }
    fetchFriends(profile.uid)
      .then((list) => setFriendUids(new Set(list.map((f) => f.uid))))
      .catch(() => {});
  }, [isSignedIn, profile.uid]);

  const handleGoogleLogin = async () => {
    if (authLoading) return;
    setAuthError(null);
    setAuthLoading(true);
    try {
      const user = await loginWithGoogle();
      if (user) {
        const loaded = await getOrCreatePlayerProfile(user, profileRef.current);
        setIsSignedIn(true);
        setProfile(loaded);
        setNameInput(loaded.username);
        setTab('profile');
      }
    } catch (err) {
      setAuthError(parseFriendlyAuthError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleAlternativeGoogleRedirect = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      sessionStorage.setItem('cubostrike_redirect_pending', '1');
      await loginWithGoogleRedirect();
    } catch (err) {
      sessionStorage.removeItem('cubostrike_redirect_pending');
      setAuthError(parseFriendlyAuthError(err));
      setAuthLoading(false);
    }
  };

  const handleUpdateProfileLocalAndRemote = async (patch: Partial<PlayerProfile>) => {
    const next = { ...profileRef.current, ...patch };
    profileRef.current = next;
    setProfile(next);
    if (patch.username) setNameInput(patch.username);
    if (isSignedIn) {
      await savePlayerProfile(next, patch);
    }
  };

  const refreshServers = async () => {
    setLoadingServers(true);
    try {
      const res = await fetch('/api/servers');
      const data = await res.json();
      if (Array.isArray(data.servers)) setServers(data.servers);
    } catch {
      // Ignore network hiccup
    } finally {
      setLoadingServers(false);
    }
  };

  useEffect(() => {
    if (activeRoom) return;
    refreshServers();
    const timer = window.setInterval(refreshServers, 8000);
    const mapTicker = window.setInterval(() => {
      setPreviewMapIdx((idx) => (idx + 1) % ALL_MAP_IDS.length);
    }, 3400);
    return () => {
      clearInterval(timer);
      clearInterval(mapTicker);
    };
  }, [activeRoom]);

  const handleSaveUsername = async () => {
    const clean = nameInput.trim().slice(0, 18);
    if (clean.length < 2) {
      setNameInput(profile.username);
      setEditingName(false);
      return;
    }
    const next = { ...profile, username: clean };
    profileRef.current = next;
    setProfile(next);
    setEditingName(false);
    audioFX.playUiTick(880);
    if (isSignedIn) {
      await savePlayerProfile(profile, { username: clean });
    }
  };

  const handleQuickPlay = async (overrideMode?: GameMode) => {
    if (deploying) return;
    const targetMode = overrideMode || selectedMode;
    setDeploying(true);
    audioFX.playUiTick(980);
    try {
      const res = await fetch('/api/quickplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: targetMode }),
      });
      const data = await res.json();
      if (data.server) {
        setActiveRoom({ id: data.server.id, name: data.server.name });
        return;
      }
    } catch {
      // Fallback below
    } finally {
      setDeploying(false);
    }

    const pool = servers.filter((s) => s.mode === targetMode && !s.hasPassword);
    const fallbackList = pool.length > 0 ? pool : servers.filter((s) => !s.hasPassword);
    const pick = fallbackList[Math.floor(Math.random() * fallbackList.length)] || servers[0];
    if (pick) {
      setActiveRoom({ id: pick.id, name: pick.name });
    }
  };

  const handleCreateCustomRoom = async () => {
    try {
      const res = await fetch('/api/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: customRoomName,
          mapId: customRoomMap,
          mode: customRoomMode,
          fillBots: customFillBots,
          password: customPassword,
          region: 'Privada',
        }),
      });
      const data = await res.json();
      if (data.server) {
        setShowCreateRoom(false);
        await refreshServers();
        setActiveRoom({
          id: data.server.id,
          name: data.server.name,
          password: customPassword || undefined,
        });
      }
    } catch {}
  };

  const handleJoinFromModal = async () => {
    const cleanId = joinModalRoomId.trim();
    if (!cleanId || joinModalBusy) return;
    setJoinModalError(null);
    setJoinModalBusy(true);
    try {
      const res = await fetch('/api/servers/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roomIdOrName: cleanId, password: joinModalPassword }),
      });
      const data = await res.json();
      if (!res.ok || !data.server) {
        setJoinModalError(data.error || 'No se pudo entrar a la sala. Revisa el ID/nombre y la contraseña.');
        return;
      }
      audioFX.playUiTick(960);
      setShowCreateRoom(false);
      setActiveRoom({
        id: data.server.id,
        name: data.server.name,
        password: joinModalPassword || undefined,
      });
      setJoinModalPassword('');
    } catch {
      setJoinModalError('Error de conexión al intentar entrar a la sala.');
    } finally {
      setJoinModalBusy(false);
    }
  };

  const handleSubmitPasswordModal = async () => {
    if (!passwordModal || verifyingPassword) return;
    setPasswordError(null);
    setVerifyingPassword(true);
    try {
      const res = await fetch('/api/servers/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          roomIdOrName: passwordModal.server.id,
          password: passwordModal.input,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.server) {
        setPasswordError(data.error || 'Contraseña incorrecta.');
        return;
      }
      audioFX.playUiTick(960);
      setActiveRoom({
        id: data.server.id,
        name: data.server.name,
        password: passwordModal.input,
      });
      setPasswordModal(null);
    } catch {
      setPasswordError('Error al verificar la contraseña.');
    } finally {
      setVerifyingPassword(false);
    }
  };

  const handleJoinRoomById = async () => {
    const cleanId = roomIdInput.trim();
    if (!cleanId || joiningById) return;
    setRoomIdError(null);
    setJoiningById(true);
    try {
      const res = await fetch(`/api/servers/${encodeURIComponent(cleanId)}`);
      if (!res.ok) {
        setRoomIdError('No existe ninguna sala activa con ese ID.');
        return;
      }
      const data = await res.json();
      const srv = data.server as ServerRoomSummary | undefined;
      if (!srv) {
        setRoomIdError('No se encontró la sala.');
        return;
      }
      audioFX.playUiTick(920);
      setRoomIdInput('');
      if (srv.hasPassword) {
        setPasswordError(null);
        setPasswordModal({ server: srv, input: '' });
      } else {
        setActiveRoom({ id: srv.id, name: srv.name });
      }
    } catch {
      setRoomIdError('Error al buscar la sala.');
    } finally {
      setJoiningById(false);
    }
  };

  const handleCopyServerId = (srvId: string) => {
    navigator.clipboard?.writeText(srvId).catch(() => {});
    setCopiedServerId(srvId);
    audioFX.playUiTick(880);
    setTimeout(() => setCopiedServerId((prev) => (prev === srvId ? null : prev)), 1800);
  };

  const handleInspectAddFriend = async (target: InspectablePlayer) => {
    if (!isSignedIn) {
      setInspectedPlayer(null);
      handleGoogleLogin();
      return;
    }
    try {
      await addFriendInDb(profile.uid, target);
      setFriendUids((prev) => new Set([...prev, target.uid]));
      audioFX.playUiTick(960);
    } catch {}
  };

  const handleMatchOver = async (payload: MatchOverPayload) => {
    const updated = await recordMatchResult(profile, {
      map: MAPS[payload.mapId].name,
      mode: payload.mode,
      won: payload.won,
      kills: payload.stats.kills,
      deaths: payload.stats.deaths,
      headshots: payload.stats.headshots,
      plants: payload.stats.plants,
      defuses: payload.stats.defuses,
      mmrDelta: payload.stats.mmrDelta,
      coinsEarned: payload.stats.coinsEarned,
      xpEarned: payload.stats.xpEarned,
    });
    setProfile(updated);
  };

  const handleEquipSkin = async (weaponId: WeaponId, skinId: string) => {
    const curr = profileRef.current;
    const next = equipSkinHelper(curr, weaponId, skinId);
    profileRef.current = next;
    setProfile(next);
    if (isSignedIn) await savePlayerProfile(next, { equippedSkins: next.equippedSkins });
  };

  const handleBuySkin = async (skin: WeaponSkin) => {
    const curr = profileRef.current;
    if (curr.coins < skin.price || curr.ownedSkins.includes(skin.id)) return;
    const next: PlayerProfile = {
      ...curr,
      coins: curr.coins - skin.price,
      ownedSkins: [...curr.ownedSkins, skin.id],
      equippedSkins: { ...curr.equippedSkins, [skin.weaponId]: skin.id },
    };
    profileRef.current = next;
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(next, {
        coins: next.coins,
        ownedSkins: next.ownedSkins,
        equippedSkins: next.equippedSkins,
      });
    }
  };

  const handleOpenCrateResult = async (wonSkin: WeaponSkin, cost: number, isDuplicate: boolean) => {
    const curr = profileRef.current;
    const alreadyHas = isDuplicate || curr.ownedSkins.includes(wonSkin.id);
    const refund = alreadyHas ? 180 : 0;
    const resolvedCoins = Math.max(0, curr.coins - cost + refund);
    const resolvedOwned = alreadyHas ? curr.ownedSkins : [...curr.ownedSkins, wonSkin.id];
    const next: PlayerProfile = { ...curr, coins: resolvedCoins, ownedSkins: resolvedOwned };
    profileRef.current = next;
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(next, { coins: resolvedCoins, ownedSkins: resolvedOwned });
    }
  };

  const handleRedeemPromoCode = async (code: string): Promise<{ success: boolean; message: string }> => {
    try {
      const { coinsEarned, updatedProfile } = await redeemPromoCodeInDb(code, profileRef.current);
      profileRef.current = updatedProfile;
      setProfile(updatedProfile);
      return { success: true, message: `¡Código canjeado con éxito! +${coinsEarned.toLocaleString()} CuboCoins añadidos.` };
    } catch (err) {
      const upper = code.trim().toUpperCase();
      if (upper === 'VOX2026' || upper === 'CREATOR' || upper === 'CS2' || upper === 'CUBOSTRIKE') {
        const curr = profileRef.current;
        if (curr.claimedRewards?.includes(`promo_${upper}`)) {
          return { success: false, message: 'Ya has canjeado este código de bienvenida.' };
        }
        const rewardCoins = 3000;
        const nextClaimed = [...(curr.claimedRewards || []), `promo_${upper}`];
        const next: PlayerProfile = { ...curr, coins: curr.coins + rewardCoins, claimedRewards: nextClaimed };
        profileRef.current = next;
        setProfile(next);
        if (isSignedIn) {
          await savePlayerProfile(next, { coins: next.coins, claimedRewards: nextClaimed });
        }
        return { success: true, message: `¡Código de bienvenida canjeado! +${rewardCoins} CuboCoins añadidos.` };
      }
      return { success: false, message: err instanceof Error ? err.message : 'Código promocional inválido o caducado.' };
    }
  };

  const handleClaimDailyVip = async (): Promise<{ success: boolean; message: string }> => {
    try {
      const updated = await claimDailyVipCoinsInDb(profileRef.current);
      profileRef.current = updated;
      setProfile(updated);
      return {
        success: true,
        message: `¡Reclamaste +${VIP_DAILY_COINS} CuboCoins de tu recompensa VIP diaria!`,
      };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'No se pudieron reclamar tus CuboCoins VIP de hoy.',
      };
    }
  };

  const handleEquipAllVipSkins = async () => {
    const curr = profileRef.current;
    if (!curr.isVip) return;
    const nextEquipped = { ...curr.equippedSkins };
    for (const wId of CUSTOMIZABLE_WEAPON_IDS) {
      nextEquipped[wId] = `${wId}_vip_imperial`;
    }
    const next: PlayerProfile = { ...curr, equippedSkins: nextEquipped };
    profileRef.current = next;
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(next, { equippedSkins: nextEquipped });
    }
  };

  const handleClaimRankReward = async (rank: RankTier) => {
    const curr = profileRef.current;
    if (curr.mmr < rank.minMmr || curr.claimedRewards.includes(rank.id)) return;
    const nextClaimed = [...curr.claimedRewards, rank.id];
    const nextCoins = curr.coins + rank.rewardCoins;
    const nextOwned =
      rank.rewardSkinId && !curr.ownedSkins.includes(rank.rewardSkinId)
        ? [...curr.ownedSkins, rank.rewardSkinId]
        : curr.ownedSkins;
    const next: PlayerProfile = {
      ...curr,
      coins: nextCoins,
      ownedSkins: nextOwned,
      claimedRewards: nextClaimed,
    };
    profileRef.current = next;
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(next, {
        coins: nextCoins,
        ownedSkins: nextOwned,
        claimedRewards: nextClaimed,
      });
    }
  };

  const handleClaimMissionReward = async (mission: DailyMissionDef) => {
    const curr = profileRef.current;
    if (curr.dailyMissions[mission.statKey] < mission.target || curr.dailyMissions.claimed.includes(mission.id)) {
      return;
    }
    const nextDaily = {
      ...curr.dailyMissions,
      claimed: [...curr.dailyMissions.claimed, mission.id],
    };
    const next: PlayerProfile = {
      ...curr,
      coins: curr.coins + mission.rewardCoins,
      xp: curr.xp + mission.rewardXp,
      dailyMissions: nextDaily,
    };
    profileRef.current = next;
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(next, {
        coins: next.coins,
        xp: next.xp,
        dailyMissions: nextDaily,
      });
    }
  };

  if (profile.banned && !isCreatorProfile(profile)) {
    return (
      <div className="min-h-screen bg-[#0B0E14] text-[#F3F4F6] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-[#121721] border border-red-500/40 rounded-2xl p-7 text-center space-y-4 shadow-[0_20px_50px_rgba(239,68,68,0.18)]">
          <div className="w-14 h-14 mx-auto rounded-full bg-red-500/15 border border-red-500/40 flex items-center justify-center">
            <ShieldAlert className="w-7 h-7 text-red-400" />
          </div>
          <h1 className="text-2xl font-display font-bold text-red-400">Cuenta Suspendida</h1>
          <p className="text-xs text-slate-300 leading-relaxed">
            Tu cuenta (<span className="font-mono-num text-white">UID #{formatNumericUid(profile)}</span> · {profile.username}) ha sido baneada por el creador del juego.
          </p>
          <div className="p-3 rounded-lg bg-[#0B0E14] border border-red-500/30 text-xs text-red-200">
            Motivo: {profile.banReason || 'Violación de las normas de CuboStrike'}
          </div>
          <button
            onClick={logoutUser}
            className="w-full py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white flex items-center justify-center gap-2 transition-colors"
          >
            <LogOut className="w-4 h-4" /> Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  if (activeRoom) {
    return (
      <GameArena
        roomId={activeRoom.id}
        roomName={activeRoom.name}
        password={activeRoom.password}
        preferredTeam={preferredTeam}
        profile={profile}
        controlsSettings={controlsSettings}
        onUpdateControls={handleUpdateControls}
        onMatchOver={handleMatchOver}
        onExit={() => {
          setActiveRoom(null);
          refreshServers();
        }}
      />
    );
  }

  const rank = getRankForMmr(profile.mmr);
  const lvlInfo = getPlayerLevel(profile.xp);
  const activeChar = getCharacterById(profile.selectedCharacter);
  const equippedShowcaseSkinId = profile.equippedSkins[showcaseWeapon] || `${showcaseWeapon}_default`;
  const equippedShowcaseSkin = SKINS.find((s) => s.id === equippedShowcaseSkinId);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F3F4F6] flex flex-col">
      {showIntro && <IntroSplash onFinish={() => setShowIntro(false)} />}

      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="border-b border-white/10 bg-[#0B0E14]/95 sticky top-0 z-30">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <button
            onClick={() => setTab('play')}
            className="text-xl font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            CUBO<span className="text-amber-500">STRIKE</span>
          </button>

          <nav className="flex items-center gap-4 lg:gap-5 text-xs sm:text-[13px] font-medium text-slate-400 overflow-x-auto">
            {[
              { id: 'play', label: 'Servidores' },
              { id: 'ranking', label: 'Ranking' },
              { id: 'ranked', label: 'Competitivo' },
              { id: 'characters', label: 'Personajes' },
              { id: 'friends', label: 'Amigos' },
              { id: 'shop', label: 'Tienda' },
              { id: 'armory', label: 'Armería' },
              { id: 'clans', label: 'Clanes' },
              { id: 'profile', label: 'Perfil' },
              { id: 'controls', label: 'Controles' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id as Tab);
                  audioFX.playUiTick(740);
                }}
                className={`py-1.5 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  tab === item.id
                    ? 'text-white border-amber-500 font-semibold'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={() => handleQuickPlay()}
              className="px-4 sm:px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs tracking-wide transition-colors whitespace-nowrap shrink-0"
            >
              Jugar Ahora
            </button>
          </div>
        </div>
      </header>

      {/* Player Profile Ribbon (Zero-Pill Inline Telemetry) */}
      <div className="border-b border-white/5 bg-[#121721]/60">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-2.5 text-slate-300">
            <button
              onClick={() => setTab('profile')}
              className="flex items-center gap-2 hover:opacity-90 transition-opacity"
              title="Abrir perfil"
            >
              <PlayerAvatar
                avatarUrl={profile.avatarUrl}
                username={profile.username}
                isCreator={isCreatorProfile(profile)}
                size="sm"
              />
            </button>
            {editingName ? (
              <div className="flex items-center gap-1.5">
                <input
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveUsername();
                    if (e.key === 'Escape') {
                      setNameInput(profile.username);
                      setEditingName(false);
                    }
                  }}
                  maxLength={18}
                  autoFocus
                  className="px-2 py-0.5 rounded bg-[#0B0E14] border border-amber-500/60 text-white text-xs outline-none w-36"
                />
                <button
                  onClick={handleSaveUsername}
                  className="p-1 rounded bg-amber-500 text-black hover:bg-amber-400"
                  title="Guardar nombre"
                >
                  <Check className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                {profile.clanTag && <TagBadge tag={profile.clanTag} compact />}
                <button
                  onClick={() => {
                    setNameInput(profile.username);
                    setEditingName(true);
                  }}
                  className="font-semibold text-white hover:text-amber-400 flex items-center gap-1.5 transition-colors"
                  title="Cambiar nombre de operador"
                >
                  <span>{profile.username}</span>
                  <Edit3 className="w-3 h-3 text-slate-500" />
                </button>
              </div>
            )}
            {isCreatorProfile(profile) && <CreatorBadge compact />}
            {profile.isVip && <TagBadge tag="VIP" compact />}
            <span className="font-mono-num text-[11px] text-sky-300 font-bold">
              UID #{formatNumericUid(profile)}
            </span>
            <span className="text-slate-600">·</span>
            <button
              onClick={() => setTab('ranked')}
              className="font-semibold hover:underline"
              style={{ color: rank.color }}
              title="Ver progreso competitivo"
            >
              {rank.name} (<span className="font-mono-num">{profile.mmr}</span> MMR)
            </button>
            <span className="text-slate-600">·</span>
            <button
              onClick={() => setTab('characters')}
              className="text-slate-200 hover:text-amber-300 font-semibold transition-colors"
              title="Cambiar personaje y habilidad"
            >
              <span className="font-mono-num">Nv.{lvlInfo.level}</span> · <span style={{ color: activeChar.color }}>{activeChar.name}</span>
            </button>
            <span className="text-slate-600">·</span>
            <span className="text-amber-400 font-mono-num font-bold">
              {profile.coins.toLocaleString()} CuboCoins
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400 font-mono-num">
              {profile.ownedSkins.length}/{SKINS.length} Skins
            </span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setTab('controls')}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0B0E14] border border-white/10 text-sky-300 hover:border-sky-400/50 whitespace-nowrap"
              title="Dispositivo detectado automáticamente"
            >
              {device.formFactor === 'mobile' ? (
                <Smartphone className="w-3.5 h-3.5" />
              ) : device.formFactor === 'tablet' ? (
                <Tablet className="w-3.5 h-3.5" />
              ) : (
                <Monitor className="w-3.5 h-3.5" />
              )}
              <span>{device.label}</span>
            </button>
            <button
              onClick={() => setShowIntro(true)}
              className="text-slate-400 hover:text-amber-400 flex items-center gap-1 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Ver Intro</span>
            </button>
            {isSignedIn ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setTab('profile')}
                  className="px-3 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Mi Perfil</span>
                </button>
                <button
                  onClick={logoutUser}
                  className="p-1.5 rounded-md bg-[#0B0E14] border border-white/10 text-slate-400 hover:text-red-400 transition-colors"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                disabled={authLoading}
                onClick={handleGoogleLogin}
                className="px-3 py-1 rounded-md bg-sky-500/15 border border-sky-400/40 hover:bg-sky-500/25 disabled:opacity-60 text-sky-300 font-semibold whitespace-nowrap transition-colors"
              >
                {authLoading ? 'Conectando con Google...' : 'Iniciar sesión con Google'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Auth Error Banner */}
      {authError && (
        <div className="bg-red-950/80 border-b border-red-500/40 px-4 py-2.5">
          <div className="max-w-[1320px] mx-auto flex flex-wrap items-center justify-between gap-3 text-xs text-red-200">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{authError}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleAlternativeGoogleRedirect}
                className="px-2.5 py-1 rounded bg-sky-500/25 border border-sky-400/50 text-sky-200 hover:bg-sky-500/35 font-semibold"
              >
                Acceso alternativo
              </button>
              <a
                href={typeof window !== 'undefined' ? window.location.href : '#'}
                target="_blank"
                rel="noopener noreferrer"
                className="px-2.5 py-1 rounded bg-amber-500/20 border border-amber-400/50 text-amber-200 hover:bg-amber-500/30 font-semibold"
              >
                Abrir en navegador móvil
              </a>
              <button onClick={() => setAuthError(null)} className="text-red-300 hover:text-white p-0.5">
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="max-w-[1320px] w-full mx-auto px-4 sm:px-6 py-8 flex-1">
        {tab === 'play' && (
          <div className="space-y-8">
            {/* Hero Tactical Match Launcher */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              {(() => {
                const heroMapId = ALL_MAP_IDS[previewMapIdx % ALL_MAP_IDS.length];
                const isRoundMode = selectedMode === 'competitive' || selectedMode === 'defusal';
                return (
                  <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-amber-500/25 min-h-[410px] flex flex-col justify-end shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
                    <img
                      src={MAP_PREVIEW_IMAGES[heroMapId]}
                      alt={MAPS[heroMapId].name}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#07090D] via-[#0B0E14]/70 to-[#0B0E14]/15" />
                    <div className="relative z-10 p-6 sm:p-7 space-y-3.5">
                      <div className="text-xs text-amber-400 font-semibold tracking-wide flex flex-wrap items-center gap-2 font-mono-num">
                        <Shuffle className="w-3.5 h-3.5 shrink-0" />
                        <span>{MODE_LABELS[selectedMode]}</span>
                        <span className="text-slate-500">·</span>
                        <span>10 Mapas Ampliados (+50%)</span>
                        {isRoundMode && (
                          <>
                            <span className="text-slate-500">·</span>
                            <span>Compra 20s · 5 Rondas</span>
                          </>
                        )}
                        <span className="text-slate-500">·</span>
                        <span>${STARTING_MATCH_MONEY.toLocaleString()}</span>
                      </div>
                      <h1 className="text-3xl sm:text-4xl font-display font-bold text-white text-balance leading-tight">
                        Rotación Táctica: {MAPS[heroMapId].name}
                      </h1>
                      <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
                        Mapas tácticos 50% más grandes con rotación automática y fase de compra de 20 segundos. Despliégate en partida o practica puntería en el campo de entrenamiento.
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-3">
                        <button
                          disabled={deploying}
                          onClick={() => handleQuickPlay()}
                          className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-display font-bold text-sm flex items-center gap-2 transition-colors shadow-[0_0_24px_rgba(245,158,11,0.28)]"
                        >
                          <Crosshair className="w-4 h-4" />
                          {deploying ? 'Buscando Sala...' : 'Desplegar en Mapa al Azar'}
                        </button>
                        <button
                          disabled={deploying}
                          onClick={() => handleQuickPlay('training')}
                          className="px-5 py-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-display font-bold text-sm flex items-center gap-2 transition-colors"
                        >
                          <Target className="w-4 h-4 text-emerald-400" />
                          Modo Entrenamiento
                        </button>
                        <button
                          onClick={() => {
                            setRoomModalTab('create');
                            setJoinModalError(null);
                            setShowCreateRoom(true);
                          }}
                          className="px-4 py-3 rounded-lg bg-[#121721]/95 hover:bg-[#1A2130] border border-white/15 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
                        >
                          <Plus className="w-4 h-4" /> Salas Privadas
                        </button>
                        <button
                          onClick={() => setTab('ranking')}
                          className="px-4 py-3 rounded-lg bg-[#121721]/95 hover:bg-[#1A2130] border border-white/15 text-slate-200 text-sm font-semibold flex items-center gap-2 transition-colors"
                        >
                          <Sliders className="w-4 h-4 text-amber-400" /> Ver Ranking
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Mode, Automatic Random Map Pool & Team Configuration */}
              <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
                <div>
                  <div className="flex items-center justify-between mb-2.5">
                    <h2 className="text-sm font-display font-bold text-white">Modo de Juego</h2>
                    <span className="text-[11px] text-amber-400 font-mono-num">Compra: 20s</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {(['competitive', 'defusal', 'tdm', 'gungame', 'training'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          setSelectedMode(m);
                          audioFX.playUiTick(780);
                        }}
                        className={`p-2.5 rounded-lg border text-left transition-colors ${
                          m === 'training' ? 'col-span-2' : ''
                        } ${
                          selectedMode === m
                            ? m === 'training'
                              ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                              : 'bg-amber-500/15 border-amber-500 text-amber-300'
                            : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        <div className="text-xs font-semibold leading-tight">{MODE_LABELS[m]}</div>
                        <div className="text-[10px] text-slate-400 mt-0.5">{MODE_SUBLABELS[m]}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-sm font-display font-bold text-white flex items-center gap-1.5">
                      <Shuffle className="w-3.5 h-3.5 text-amber-400" />
                      <span>10 Mapas Ampliados (+50%)</span>
                    </h2>
                    <span className="text-[11px] text-emerald-400 font-semibold">Rotación al azar</span>
                  </div>
                  <div className="grid grid-cols-5 gap-1.5">
                    {ALL_MAP_IDS.map((mId, idx) => (
                      <div
                        key={mId}
                        className={`rounded-md overflow-hidden border transition-all ${
                          idx === previewMapIdx % ALL_MAP_IDS.length
                            ? 'border-amber-400 ring-1 ring-amber-400/50 opacity-100'
                            : 'border-white/10 opacity-75'
                        }`}
                      >
                        <img
                          src={MAP_PREVIEW_IMAGES[mId]}
                          alt={MAPS[mId].name}
                          referrerPolicy="no-referrer"
                          className="w-full h-9 object-cover"
                        />
                        <div className="px-1 py-0.5 bg-[#0B0E14] text-[9px] font-semibold text-slate-200 truncate text-center">
                          {MAPS[mId].name.replace('Estación ', '').replace('Rascacielos ', '').replace('Ruinas ', '').replace('Reactor ', '')}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-sm font-display font-bold text-white mb-2">Preferencia de Bando</h2>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: undefined, label: 'Auto' },
                      { id: 'CT' as Team, label: 'Antiterroristas' },
                      { id: 'T' as Team, label: 'Terroristas' },
                    ].map((opt) => (
                      <button
                        key={String(opt.id)}
                        onClick={() => setPreferredTeam(opt.id)}
                        className={`py-2 px-2 rounded-lg border text-xs font-semibold transition-colors ${
                          preferredTeam === opt.id
                            ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                            : 'bg-[#0B0E14] border-white/10 text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* 3D Arsenal Showcase + Fast Server Browser */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Interactive 3D Loadout Preview */}
              <div className="lg:col-span-4 bg-[#121721] border border-white/10 rounded-xl p-5 space-y-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs text-slate-400">Arsenal Equipado</div>
                    <h3 className="text-lg font-display font-bold text-white">
                      {WEAPONS[showcaseWeapon].name}
                    </h3>
                    <div className="text-xs text-amber-400 font-semibold">
                      {equippedShowcaseSkin?.name || 'Estándar'}
                    </div>
                  </div>
                  <button
                    onClick={() => setTab('armory')}
                    className="px-3 py-1.5 rounded-lg bg-[#0B0E14] hover:bg-[#1A2130] border border-white/15 text-xs font-semibold text-white transition-colors"
                  >
                    Ver Skins
                  </button>
                </div>

                <div className="h-52 rounded-lg bg-gradient-to-b from-[#0f1726] to-[#080b11] border border-white/10 overflow-hidden">
                  <WeaponPreview3D weaponId={showcaseWeapon} skinId={equippedShowcaseSkinId} />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {SHOWCASE_WEAPONS.map((wId) => (
                    <button
                      key={wId}
                      onClick={() => {
                        setShowcaseWeapon(wId);
                        audioFX.playUiTick(800);
                      }}
                      className={`py-1.5 px-2 rounded text-[11px] font-semibold border transition-colors truncate ${
                        showcaseWeapon === wId
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-[#0B0E14] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      {WEAPONS[wId].name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Fast Server Browser */}
              <div className="lg:col-span-8 bg-[#121721] border border-white/10 rounded-xl p-6 shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-xl font-display font-bold text-white flex items-center gap-2">
                      <Server className="w-5 h-5 text-amber-400" /> Servidores Rápidos Multijugador
                    </h3>
                    <p className="text-xs text-slate-400">
                      Partidas tácticas a 5 rondas con chat de voz WebRTC integrado. Únete por lista o por ID de sala.
                    </p>
                  </div>
                  <button
                    onClick={refreshServers}
                    className="px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-white/25 text-xs text-slate-300 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingServers ? 'animate-spin' : ''}`} /> Actualizar
                  </button>
                </div>

                {/* Join by Room ID bar */}
                <div className="mb-4 p-3 rounded-lg bg-[#0B0E14] border border-white/10 flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-300 font-semibold shrink-0">
                    <Hash className="w-4 h-4 text-amber-400" />
                    <span>Unirse por ID de Sala</span>
                  </div>
                  <div className="flex-1 flex gap-2">
                    <input
                      value={roomIdInput}
                      onChange={(e) => {
                        setRoomIdInput(e.target.value);
                        if (roomIdError) setRoomIdError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleJoinRoomById();
                      }}
                      placeholder="Ej: sala-1234 o comp-1"
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[#121721] border border-white/10 text-xs text-white font-mono-num outline-none focus:border-amber-500/60"
                    />
                    <button
                      disabled={joiningById || !roomIdInput.trim()}
                      onClick={handleJoinRoomById}
                      className="px-4 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black font-display font-bold text-xs whitespace-nowrap"
                    >
                      {joiningById ? 'Buscando...' : 'Entrar por ID'}
                    </button>
                  </div>
                </div>
                {roomIdError && (
                  <div className="mb-3 px-3 py-2 rounded-lg bg-red-950/50 border border-red-500/40 text-xs text-red-200">
                    {roomIdError}
                  </div>
                )}

                <div className="space-y-2.5">
                  {servers.map((srv) => (
                    <div
                      key={srv.id}
                      className="p-3.5 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-amber-500/40 flex flex-wrap items-center justify-between gap-4 transition-colors"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <img
                          src={MAP_PREVIEW_IMAGES[srv.mapId]}
                          alt={MAPS[srv.mapId].name}
                          referrerPolicy="no-referrer"
                          className="w-16 h-10 rounded object-cover border border-white/10 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-display font-bold text-white flex items-center gap-2 truncate">
                            {srv.hasPassword && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                            <span className="truncate">{srv.name}</span>
                            <button
                              type="button"
                              onClick={() => handleCopyServerId(srv.id)}
                              className="px-1.5 py-0.5 rounded bg-[#121721] border border-white/10 hover:border-amber-500/50 text-[10px] font-mono-num text-sky-300 flex items-center gap-1 shrink-0"
                              title="Copiar ID de sala para invitar amigos"
                            >
                              <span>ID: {srv.id}</span>
                              {copiedServerId === srv.id ? (
                                <Check className="w-2.5 h-2.5 text-emerald-400" />
                              ) : (
                                <Copy className="w-2.5 h-2.5 text-slate-400" />
                              )}
                            </button>
                          </div>
                          <div className="text-xs text-slate-400 flex flex-wrap items-center gap-2 mt-0.5">
                            <span>{srv.region}</span>
                            <span>·</span>
                            <span>{MODE_LABELS[srv.mode]}</span>
                            <span>·</span>
                            <span className="text-slate-200">{MAPS[srv.mapId].name}</span>
                            <span>·</span>
                            <span className="text-emerald-400 flex items-center gap-1">
                              <Mic className="w-3 h-3" /> Voz
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-5 shrink-0">
                        <div className="text-right font-mono-num text-xs">
                          <div className="text-white font-bold flex items-center gap-1 justify-end">
                            <Users className="w-3.5 h-3.5 text-sky-400" />
                            {srv.playerCount}/{srv.maxPlayers}
                          </div>
                          <div className="text-slate-500">
                            {srv.fillBots ? 'Bots equilibrados' : 'Solo humanos'}
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            if (srv.hasPassword) {
                              setPasswordError(null);
                              setPasswordModal({ server: srv, input: '' });
                              return;
                            }
                            setActiveRoom({ id: srv.id, name: srv.name });
                          }}
                          className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs"
                        >
                          Conectar
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {tab === 'ranking' && (
          <RankingPanel
            profile={profile}
            isSignedIn={isSignedIn}
            onRequireLogin={handleGoogleLogin}
            onInspectPlayer={setInspectedPlayer}
          />
        )}

        {tab === 'characters' && (
          <CharactersPanel
            profile={profile}
            onSelectCharacter={(id) => handleUpdateProfileLocalAndRemote({ selectedCharacter: id })}
          />
        )}

        {tab === 'friends' && (
          <FriendsPanel
            profile={profile}
            isSignedIn={isSignedIn}
            onJoinRoom={(srv) => {
              if (srv.hasPassword) {
                setPasswordModal({ server: srv, input: '' });
              } else {
                setActiveRoom({ id: srv.id, name: srv.name });
              }
            }}
            onRequireLogin={handleGoogleLogin}
            onInspectPlayer={setInspectedPlayer}
          />
        )}

        {tab === 'shop' && (
          <ShopPanel
            profile={profile}
            onBuySkin={handleBuySkin}
            onOpenCrateResult={handleOpenCrateResult}
            onRedeemPromoCode={handleRedeemPromoCode}
            onClaimDailyVip={handleClaimDailyVip}
            onEquipAllVipSkins={handleEquipAllVipSkins}
          />
        )}

        {tab === 'armory' && (
          <ArmoryPanel
            profile={profile}
            onEquipSkin={handleEquipSkin}
          />
        )}

        {tab === 'ranked' && (
          <RankedPanel
            profile={profile}
            isSignedIn={isSignedIn}
            onClaimRankReward={handleClaimRankReward}
            onClaimMissionReward={handleClaimMissionReward}
            onInspectPlayer={setInspectedPlayer}
          />
        )}

        {tab === 'clans' && (
          <ClansPanel
            profile={profile}
            isSignedIn={isSignedIn}
            onClanChanged={(clanId, clanTag) => setProfile((p) => ({ ...p, clanId, clanTag }))}
            onProfileUpdated={(updated) => {
              profileRef.current = updated;
              setProfile(updated);
            }}
            onInspectPlayer={setInspectedPlayer}
            onRequireLogin={handleGoogleLogin}
          />
        )}

        {tab === 'profile' && (
          <ProfilePanel
            profile={profile}
            isSignedIn={isSignedIn}
            onUpdateProfileLocalAndRemote={handleUpdateProfileLocalAndRemote}
            onInspectPlayer={setInspectedPlayer}
            onRequireLogin={handleGoogleLogin}
          />
        )}

        {tab === 'controls' && (
          <ControlsEditor settings={controlsSettings} onChange={handleUpdateControls} />
        )}
      </main>

      <PlayerInspectModal
        player={inspectedPlayer}
        myUid={profile.uid}
        isFriend={inspectedPlayer ? friendUids.has(inspectedPlayer.uid) : false}
        onAddFriend={handleInspectAddFriend}
        onClose={() => setInspectedPlayer(null)}
      />

      {/* Create / Join Custom Room Modal */}
      {showCreateRoom && (
        <div
          onClick={() => setShowCreateRoom(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg bg-[#121721] border border-amber-500/35 rounded-xl p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-xl font-display font-bold text-white">Salas Privadas</h3>
              <button
                onClick={() => setShowCreateRoom(false)}
                className="p-1 rounded bg-white/5 hover:bg-white/15 text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Two tabs: Create Room or Join Room with Password */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#0B0E14] border border-white/10">
              <button
                onClick={() => {
                  setRoomModalTab('create');
                  setJoinModalError(null);
                }}
                className={`py-2 rounded-md text-xs font-display font-bold transition-colors ${
                  roomModalTab === 'create'
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Crear Sala
              </button>
              <button
                onClick={() => {
                  setRoomModalTab('join');
                  setJoinModalError(null);
                }}
                className={`py-2 rounded-md text-xs font-display font-bold transition-colors ${
                  roomModalTab === 'join'
                    ? 'bg-amber-500 text-black'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Unirse a una Sala
              </button>
            </div>

            {roomModalTab === 'create' ? (
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">Nombre de la Sala</label>
                  <input
                    value={customRoomName}
                    onChange={(e) => setCustomRoomName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Mapa</label>
                    <select
                      value={customRoomMap}
                      onChange={(e) => setCustomRoomMap(e.target.value as MapId | 'random')}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
                    >
                      <option value="random">Al azar (Automático)</option>
                      {ALL_MAP_IDS.map((mId) => (
                        <option key={mId} value={mId}>
                          {MAPS[mId].name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-slate-400 block mb-1">Modo</label>
                    <select
                      value={customRoomMode}
                      onChange={(e) => setCustomRoomMode(e.target.value as GameMode)}
                      className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
                    >
                      <option value="competitive">Competitivo 5v5</option>
                      <option value="defusal">Desactivar Bomba</option>
                      <option value="tdm">Duelo por Equipos</option>
                      <option value="gungame">Carrera de Armamento</option>
                      <option value="training">Entrenamiento Libre</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Contraseña (opcional)</label>
                  <input
                    value={customPassword}
                    onChange={(e) => setCustomPassword(e.target.value)}
                    placeholder="Dejar vacío para sala pública"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>

                <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customFillBots}
                    onChange={(e) => setCustomFillBots(e.target.checked)}
                    className="accent-amber-500"
                  />
                  Rellenar huecos libres con bots tácticos
                </label>

                <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                  <button
                    onClick={() => setShowCreateRoom(false)}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    onClick={handleCreateCustomRoom}
                    className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
                  >
                    Crear y Entrar
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="text-xs text-slate-400 block mb-1">ID o Nombre de la Sala</label>
                  <input
                    value={joinModalRoomId}
                    onChange={(e) => {
                      setJoinModalRoomId(e.target.value);
                      if (joinModalError) setJoinModalError(null);
                    }}
                    placeholder="Ej: sala-1234 o Sala Táctica Privada"
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white font-mono-num outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-xs text-slate-400 block mb-1">Contraseña de la Sala</label>
                  <input
                    type="password"
                    value={joinModalPassword}
                    onChange={(e) => {
                      setJoinModalPassword(e.target.value);
                      if (joinModalError) setJoinModalError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleJoinFromModal();
                    }}
                    placeholder="Pon la contraseña si la sala es privada..."
                    className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-amber-500"
                  />
                </div>

                {servers.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] text-slate-400">Salas Activas (clic para seleccionar):</div>
                    <div className="max-h-32 overflow-y-auto space-y-1.5 pr-1">
                      {servers.map((srv) => (
                        <button
                          key={srv.id}
                          type="button"
                          onClick={() => {
                            setJoinModalRoomId(srv.id);
                            setJoinModalError(null);
                          }}
                          className={`w-full px-3 py-1.5 rounded-lg border text-left text-xs flex items-center justify-between transition-colors ${
                            joinModalRoomId === srv.id
                              ? 'bg-amber-500/15 border-amber-500 text-amber-200'
                              : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <span className="flex items-center gap-1.5 truncate font-semibold">
                            {srv.hasPassword && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                            <span className="truncate">{srv.name}</span>
                          </span>
                          <span className="font-mono text-[10px] text-sky-300 shrink-0 ml-2">
                            {srv.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {joinModalError && (
                  <div className="px-3 py-2 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200">
                    {joinModalError}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-3 border-t border-white/10">
                  <button
                    onClick={() => setShowCreateRoom(false)}
                    className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-white"
                  >
                    Cancelar
                  </button>
                  <button
                    disabled={joinModalBusy || !joinModalRoomId.trim()}
                    onClick={handleJoinFromModal}
                    className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold"
                  >
                    {joinModalBusy ? 'Verificando...' : 'Entrar a la Sala'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Password Prompt Modal */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-[#121721] border border-white/15 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-amber-400" /> Sala Protegida
            </h3>
            <p className="text-xs text-slate-400">{passwordModal.server.name}</p>
            <input
              autoFocus
              type="password"
              value={passwordModal.input}
              onChange={(e) => {
                setPasswordModal({ ...passwordModal, input: e.target.value });
                if (passwordError) setPasswordError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSubmitPasswordModal();
              }}
              placeholder="Contraseña de la sala..."
              className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-amber-500"
            />
            {passwordError && (
              <div className="px-3 py-2 rounded-lg bg-red-950/60 border border-red-500/40 text-xs text-red-200">
                {passwordError}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <button
                onClick={() => {
                  setPasswordError(null);
                  setPasswordModal(null);
                }}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-white"
              >
                Cancelar
              </button>
              <button
                disabled={verifyingPassword}
                onClick={handleSubmitPasswordModal}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold"
              >
                {verifyingPassword ? 'Verificando...' : 'Entrar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
