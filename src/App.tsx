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
} from 'lucide-react';
import {
  ALL_MAP_IDS,
  MAPS,
  SKINS,
  WEAPONS,
  STARTING_MATCH_MONEY,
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
  consumeGoogleRedirect,
  createDefaultGuestProfile,
  equipSkinHelper,
  getOrCreatePlayerProfile,
  isCreatorProfile,
  loginWithGoogle,
  loginWithGoogleRedirect,
  logoutUser,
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
import { ClansPanel } from './components/ClansPanel';
import { ControlsEditor } from './components/ControlsEditor';
import { ProfilePanel } from './components/ProfilePanel';
import { CreatorBadge, PlayerAvatar } from './components/PlayerAvatar';
import { IntroSplash } from './components/IntroSplash';
import { WeaponPreview3D } from './components/WeaponPreview3D';
import { audioFX } from './client/audio';
import { useDeviceProfile } from './client/deviceInfo';

type Tab = 'play' | 'profile' | 'shop' | 'armory' | 'ranked' | 'clans' | 'controls';

const SHOWCASE_WEAPONS: WeaponId[] = [
  'ak47',
  'm4a1',
  'awp',
  'negev',
  'deagle',
  'dualies',
  'gloves',
  'talon',
  'butterfly',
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
      if (saved) return JSON.parse(saved);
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

  // Create Custom Room Modal
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [customRoomName, setCustomRoomName] = useState('Sala Táctica Privada');
  const [customRoomMap, setCustomRoomMap] = useState<MapId | 'random'>('random');
  const [customRoomMode, setCustomRoomMode] = useState<GameMode>('defusal');
  const [customFillBots, setCustomFillBots] = useState(true);
  const [customPassword, setCustomPassword] = useState('');
  const [passwordModal, setPasswordModal] = useState<{ server: ServerRoomSummary; input: string } | null>(null);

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
    if (!clean) {
      setNameInput(profile.username);
      setEditingName(false);
      return;
    }
    const next = { ...profile, username: clean };
    setProfile(next);
    setEditingName(false);
    audioFX.playUiTick(880);
    if (isSignedIn) {
      await savePlayerProfile(profile, { username: clean });
    }
  };

  const handleQuickPlay = async () => {
    if (deploying) return;
    setDeploying(true);
    audioFX.playUiTick(980);
    try {
      const res = await fetch('/api/quickplay', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: selectedMode }),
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

    const pool = servers.filter((s) => s.mode === selectedMode && !s.hasPassword);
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

          <nav className="flex items-center gap-4 sm:gap-7 text-xs sm:text-sm font-medium text-slate-400 overflow-x-auto">
            {[
              { id: 'play', label: 'Servidores' },
              { id: 'profile', label: 'Perfil' },
              { id: 'shop', label: 'Tienda' },
              { id: 'armory', label: 'Armería' },
              { id: 'ranked', label: 'Competitivo' },
              { id: 'clans', label: 'Clanes' },
              { id: 'controls', label: 'Controles' },
            ].map((item) => (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id as Tab);
                  audioFX.playUiTick(740);
                }}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 border-b-2 ${
                  tab === item.id
                    ? 'text-white border-amber-500'
                    : 'border-transparent hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              onClick={handleQuickPlay}
              className="px-4 sm:px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs tracking-wide transition-colors whitespace-nowrap shrink-0"
            >
              Jugar Ahora
            </button>
          </div>
        </div>
      </header>

      {/* Player Profile Ribbon */}
      <div className="border-b border-white/5 bg-[#121721]/60">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-slate-300">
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
              <button
                onClick={() => {
                  setNameInput(profile.username);
                  setEditingName(true);
                }}
                className="font-semibold text-white hover:text-amber-400 flex items-center gap-1.5 transition-colors"
                title="Cambiar nombre de operador"
              >
                <span>
                  {profile.clanTag ? `[${profile.clanTag}] ` : ''}
                  {profile.username}
                </span>
                <Edit3 className="w-3 h-3 text-slate-500" />
              </button>
            )}
            {isCreatorProfile(profile) && <CreatorBadge compact />}
            <span className="text-slate-600">·</span>
            <span className="font-semibold" style={{ color: rank.color }}>
              {rank.name} ({profile.mmr} MMR)
            </span>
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
            <div className="flex items-center gap-2">
              <button
                onClick={handleAlternativeGoogleRedirect}
                className="px-2.5 py-1 rounded bg-sky-500/25 border border-sky-400/50 text-sky-200 hover:bg-sky-500/35 font-semibold"
              >
                Acceso alternativo
              </button>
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
                return (
                  <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-amber-500/25 min-h-[380px] flex flex-col justify-end shadow-[0_12px_40px_rgba(0,0,0,0.45)]">
                    <img
                      src={MAP_PREVIEW_IMAGES[heroMapId]}
                      alt={MAPS[heroMapId].name}
                      referrerPolicy="no-referrer"
                      className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/65 to-transparent" />
                    <div className="relative z-10 p-6 space-y-3">
                      <div className="text-xs text-amber-400 font-semibold tracking-wide flex items-center gap-1.5">
                        <Shuffle className="w-3.5 h-3.5" />
                        <span>
                          {MODE_LABELS[selectedMode]} · Mapa al Azar Automático · Inicio ${STARTING_MATCH_MONEY.toLocaleString()}
                        </span>
                      </div>
                      <h1 className="text-3xl sm:text-4xl font-display font-bold text-white text-balance">
                        Rotación Táctica: {MAPS[heroMapId].name}
                      </h1>
                      <p className="text-sm text-slate-300 max-w-xl">
                        No necesitas elegir mapa: al pulsar desplegar entrarás automáticamente a un mapa aleatorio entre los {ALL_MAP_IDS.length} escenarios disponibles.
                      </p>
                      <div className="pt-2 flex flex-wrap items-center gap-3">
                        <button
                          disabled={deploying}
                          onClick={handleQuickPlay}
                          className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-black font-display font-bold text-sm flex items-center gap-2 transition-colors shadow-[0_0_24px_rgba(245,158,11,0.3)]"
                        >
                          <Crosshair className="w-4 h-4" />
                          {deploying ? 'Buscando Mapa al Azar...' : 'Desplegar en Mapa al Azar'}
                        </button>
                        <button
                          onClick={() => setShowCreateRoom(true)}
                          className="px-5 py-3 rounded-lg bg-[#121721]/95 hover:bg-[#1A2130] border border-white/15 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
                        >
                          <Plus className="w-4 h-4" /> Crear Sala
                        </button>
                        <button
                          onClick={() => setTab('controls')}
                          className="px-4 py-3 rounded-lg bg-[#121721]/95 hover:bg-[#1A2130] border border-white/15 text-slate-200 text-sm font-semibold flex items-center gap-2 transition-colors"
                        >
                          <Sliders className="w-4 h-4 text-amber-400" /> Controles PC / Móvil
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Mode, Automatic Random Map Pool & Team Configuration */}
              <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col justify-between space-y-4 shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
                <div>
                  <h2 className="text-sm font-display font-bold text-white mb-2.5">Modo de Juego</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {(['competitive', 'defusal', 'tdm', 'gungame'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          setSelectedMode(m);
                          audioFX.playUiTick(780);
                        }}
                        className={`p-2 rounded-lg border text-left text-xs font-semibold transition-colors ${
                          selectedMode === m
                            ? 'bg-amber-500/15 border-amber-500 text-amber-300'
                            : 'bg-[#0B0E14] border-white/10 text-slate-300 hover:border-white/25'
                        }`}
                      >
                        {MODE_LABELS[m]}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h2 className="text-sm font-display font-bold text-white flex items-center gap-1.5">
                      <Shuffle className="w-3.5 h-3.5 text-amber-400" />
                      <span>Mapas Automáticos ({ALL_MAP_IDS.length} en Rotación)</span>
                    </h2>
                    <span className="text-[11px] text-emerald-400 font-semibold">Al azar</span>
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
                  <p className="text-[11px] text-slate-400 mt-1.5">
                    Cada partida asigna un mapa al azar y rota automáticamente al finalizar.
                  </p>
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
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-xl font-display font-bold text-white flex items-center gap-2">
                      <Server className="w-5 h-5 text-amber-400" /> Servidores Rápidos Multijugador
                    </h3>
                    <p className="text-xs text-slate-400">
                      Baja latencia con chat de voz WebRTC integrado. Únete al instante en PC o móvil.
                    </p>
                  </div>
                  <button
                    onClick={refreshServers}
                    className="px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-white/25 text-xs text-slate-300 flex items-center gap-1.5"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingServers ? 'animate-spin' : ''}`} /> Actualizar
                  </button>
                </div>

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
                            <span>{srv.name}</span>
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
                            {srv.fillBots ? 'Bots activos' : 'Solo humanos'}
                          </div>
                        </div>

                        <button
                          onClick={() => {
                            if (srv.hasPassword) {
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

        {tab === 'shop' && (
          <ShopPanel
            profile={profile}
            onBuySkin={handleBuySkin}
            onOpenCrateResult={handleOpenCrateResult}
            onRedeemPromoCode={handleRedeemPromoCode}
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
          />
        )}

        {tab === 'clans' && (
          <ClansPanel
            profile={profile}
            isSignedIn={isSignedIn}
            onClanChanged={(clanId, clanTag) => setProfile((p) => ({ ...p, clanId, clanTag }))}
            onRequireLogin={handleGoogleLogin}
          />
        )}

        {tab === 'profile' && (
          <ProfilePanel
            profile={profile}
            isSignedIn={isSignedIn}
            onUpdateProfileLocalAndRemote={handleUpdateProfileLocalAndRemote}
            onRequireLogin={handleGoogleLogin}
          />
        )}

        {tab === 'controls' && (
          <ControlsEditor settings={controlsSettings} onChange={handleUpdateControls} />
        )}
      </main>

      {/* Create Custom Room Modal */}
      {showCreateRoom && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-md bg-[#121721] border border-white/15 rounded-xl p-6 space-y-4">
            <h3 className="text-xl font-display font-bold text-white">Crear Servidor / Sala Privada</h3>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Nombre de la Sala</label>
              <input
                value={customRoomName}
                onChange={(e) => setCustomRoomName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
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
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs text-slate-400 block mb-1">Contraseña (opcional)</label>
              <input
                value={customPassword}
                onChange={(e) => setCustomPassword(e.target.value)}
                placeholder="Dejar vacío para sala pública"
                className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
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
        </div>
      )}

      {/* Password Prompt Modal */}
      {passwordModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-sm bg-[#121721] border border-white/15 rounded-xl p-6 space-y-4">
            <h3 className="text-lg font-display font-bold text-white">Sala Protegida</h3>
            <p className="text-xs text-slate-400">{passwordModal.server.name}</p>
            <input
              autoFocus
              type="password"
              value={passwordModal.input}
              onChange={(e) => setPasswordModal({ ...passwordModal, input: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setActiveRoom({
                    id: passwordModal.server.id,
                    name: passwordModal.server.name,
                    password: passwordModal.input,
                  });
                  setPasswordModal(null);
                }
              }}
              placeholder="Contraseña de la sala..."
              className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setPasswordModal(null)}
                className="px-4 py-2 rounded-lg bg-slate-800 text-xs font-semibold text-white"
              >
                Cancelar
              </button>
              <button
                onClick={() => {
                  setActiveRoom({
                    id: passwordModal.server.id,
                    name: passwordModal.server.name,
                    password: passwordModal.input,
                  });
                  setPasswordModal(null);
                }}
                className="px-5 py-2 rounded-lg bg-amber-500 text-black text-xs font-bold"
              >
                Entrar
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
