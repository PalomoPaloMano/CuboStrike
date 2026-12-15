import React, { Component, useEffect, useState } from 'react';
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
} from 'lucide-react';
import {
  MAPS,
  SKINS,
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
  createDefaultGuestProfile,
  equipSkinHelper,
  getOrCreatePlayerProfile,
  loginWithGoogle,
  logoutUser,
  recordMatchResult,
  savePlayerProfile,
  subscribeAuth,
  type PlayerProfile,
} from './client/firebaseService';
import { GameArena, type MatchOverPayload } from './components/GameArena';
import { ArmoryPanel } from './components/ArmoryPanel';
import { RankedPanel } from './components/RankedPanel';
import { ClansPanel } from './components/ClansPanel';
import { audioFX } from './client/audio';

type Tab = 'play' | 'armory' | 'ranked' | 'clans';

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
  const [tab, setTab] = useState<Tab>('play');
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [profile, setProfile] = useState<PlayerProfile>(() => {
    try {
      const saved = localStorage.getItem('cubostrike_guest');
      if (saved) return JSON.parse(saved);
    } catch {}
    return createDefaultGuestProfile('Operador');
  });

  const [servers, setServers] = useState<ServerRoomSummary[]>([]);
  const [loadingServers, setLoadingServers] = useState(false);
  const [selectedMap, setSelectedMap] = useState<MapId>('dust2');
  const [selectedMode, setSelectedMode] = useState<GameMode>('competitive');
  const [preferredTeam, setPreferredTeam] = useState<Team | undefined>(undefined);

  // Active Match Room State
  const [activeRoom, setActiveRoom] = useState<{ id: string; name: string; password?: string } | null>(null);

  // Create Custom Room Modal
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  const [customRoomName, setCustomRoomName] = useState('Sala Táctica Privada');
  const [customRoomMap, setCustomRoomMap] = useState<MapId>('dust2');
  const [customRoomMode, setCustomRoomMode] = useState<GameMode>('defusal');
  const [customFillBots, setCustomFillBots] = useState(true);
  const [customPassword, setCustomPassword] = useState('');
  const [passwordModal, setPasswordModal] = useState<{ server: ServerRoomSummary; input: string } | null>(null);

  // Persist guest profile locally
  useEffect(() => {
    if (!isSignedIn) {
      try {
        localStorage.setItem('cubostrike_guest', JSON.stringify(profile));
      } catch {}
    }
  }, [profile, isSignedIn]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = subscribeAuth(async (user) => {
      if (user) {
        setIsSignedIn(true);
        const loaded = await getOrCreatePlayerProfile(user);
        setProfile(loaded);
      } else {
        setIsSignedIn(false);
      }
    });
    return unsub;
  }, []);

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
    refreshServers();
    const timer = window.setInterval(refreshServers, 8000);
    return () => clearInterval(timer);
  }, []);

  const handleQuickPlay = () => {
    const matchServer =
      servers.find((s) => s.mode === selectedMode && s.mapId === selectedMap && !s.hasPassword) ||
      servers.find((s) => s.mode === selectedMode && !s.hasPassword) ||
      servers[0];
    if (matchServer) {
      audioFX.playUiTick(980);
      setActiveRoom({ id: matchServer.id, name: matchServer.name });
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
    const next = equipSkinHelper(profile, weaponId, skinId);
    setProfile(next);
    if (isSignedIn) await savePlayerProfile(profile, { equippedSkins: next.equippedSkins });
  };

  const handleBuySkin = async (skin: WeaponSkin) => {
    if (profile.coins < skin.price || profile.ownedSkins.includes(skin.id)) return;
    const next: PlayerProfile = {
      ...profile,
      coins: profile.coins - skin.price,
      ownedSkins: [...profile.ownedSkins, skin.id],
      equippedSkins: { ...profile.equippedSkins, [skin.weaponId]: skin.id },
    };
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(profile, {
        coins: next.coins,
        ownedSkins: next.ownedSkins,
        equippedSkins: next.equippedSkins,
      });
    }
  };

  const handleOpenCrateResult = async (wonSkin: WeaponSkin, cost: number, isDuplicate: boolean) => {
    const refund = isDuplicate ? 180 : 0;
    const nextCoins = Math.max(0, profile.coins - cost + refund);
    const nextOwned = isDuplicate ? profile.ownedSkins : [...profile.ownedSkins, wonSkin.id];
    const next: PlayerProfile = { ...profile, coins: nextCoins, ownedSkins: nextOwned };
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(profile, { coins: nextCoins, ownedSkins: nextOwned });
    }
  };

  const handleClaimRankReward = async (rank: RankTier) => {
    if (profile.mmr < rank.minMmr || profile.claimedRewards.includes(rank.id)) return;
    const nextClaimed = [...profile.claimedRewards, rank.id];
    const nextCoins = profile.coins + rank.rewardCoins;
    const nextOwned =
      rank.rewardSkinId && !profile.ownedSkins.includes(rank.rewardSkinId)
        ? [...profile.ownedSkins, rank.rewardSkinId]
        : profile.ownedSkins;
    const next: PlayerProfile = {
      ...profile,
      coins: nextCoins,
      ownedSkins: nextOwned,
      claimedRewards: nextClaimed,
    };
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(profile, {
        coins: nextCoins,
        ownedSkins: nextOwned,
        claimedRewards: nextClaimed,
      });
    }
  };

  const handleClaimMissionReward = async (mission: DailyMissionDef) => {
    if (profile.dailyMissions[mission.statKey] < mission.target || profile.dailyMissions.claimed.includes(mission.id)) {
      return;
    }
    const nextDaily = {
      ...profile.dailyMissions,
      claimed: [...profile.dailyMissions.claimed, mission.id],
    };
    const next: PlayerProfile = {
      ...profile,
      coins: profile.coins + mission.rewardCoins,
      xp: profile.xp + mission.rewardXp,
      dailyMissions: nextDaily,
    };
    setProfile(next);
    if (isSignedIn) {
      await savePlayerProfile(profile, {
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
        onMatchOver={handleMatchOver}
        onExit={() => {
          setActiveRoom(null);
          refreshServers();
        }}
      />
    );
  }

  const rank = getRankForMmr(profile.mmr);

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#F3F4F6] flex flex-col">
      {/* Top Bar Contract: 3 clean zones separated by gap-8 */}
      <header className="border-b border-white/10 bg-[#0B0E14]/95 sticky top-0 z-30">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <button
            onClick={() => setTab('play')}
            className="text-xl font-display font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            CUBO<span className="text-amber-500">STRIKE</span>
          </button>

          <nav className="flex items-center gap-7 text-sm font-medium text-slate-400">
            {[
              { id: 'play', label: 'Servidores' },
              { id: 'armory', label: 'Armería y Skins' },
              { id: 'ranked', label: 'Competitivo' },
              { id: 'clans', label: 'Clanes' },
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
              className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs tracking-wide transition-colors whitespace-nowrap shrink-0"
            >
              Jugar Ahora
            </button>
          </div>
        </div>
      </header>

      {/* Player Profile Ribbon (clean unboxed metadata) */}
      <div className="border-b border-white/5 bg-[#121721]/60">
        <div className="max-w-[1320px] mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-3 text-slate-300">
            <span className="font-semibold text-white">
              {profile.clanTag ? `[${profile.clanTag}] ` : ''}
              {profile.username}
            </span>
            <span className="text-slate-600">·</span>
            <span className="font-semibold" style={{ color: rank.color }}>
              {rank.name} ({profile.mmr} MMR)
            </span>
            <span className="text-slate-600">·</span>
            <span className="text-amber-400 font-mono-num font-bold">{profile.coins.toLocaleString()} CuboCoins</span>
            <span className="text-slate-600">·</span>
            <span className="text-slate-400 font-mono-num">{profile.ownedSkins.length}/{SKINS.length} Skins</span>
          </div>

          <div className="flex items-center gap-3">
            {isSignedIn ? (
              <button
                onClick={logoutUser}
                className="text-slate-400 hover:text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <UserCheck className="w-3.5 h-3.5 text-emerald-400" />
                <span>Cuenta Sincronizada</span>
                <LogOut className="w-3.5 h-3.5 ml-1" />
              </button>
            ) : (
              <button
                onClick={() => loginWithGoogle().catch(() => {})}
                className="text-sky-400 hover:text-sky-300 font-semibold whitespace-nowrap"
              >
                Conectar con Google para guardar progreso
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="max-w-[1320px] w-full mx-auto px-6 py-8 flex-1">
        {tab === 'play' && (
          <div className="space-y-8">
            {/* Hero Tactical Match Launcher */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 relative rounded-xl overflow-hidden border border-white/10 min-h-[340px] flex flex-col justify-end">
                <img
                  src={MAP_PREVIEW_IMAGES[selectedMap]}
                  alt={MAPS[selectedMap].name}
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B0E14] via-[#0B0E14]/55 to-transparent" />
                <div className="relative z-10 p-6 space-y-3">
                  <div className="text-xs text-amber-400 font-semibold">
                    {MODE_LABELS[selectedMode]} · Chat de Voz WebRTC Incluido · Servidores 20Hz
                  </div>
                  <h1 className="text-3xl sm:text-4xl font-display font-bold text-white text-balance">
                    {MAPS[selectedMap].name}
                  </h1>
                  <p className="text-sm text-slate-300 max-w-xl">{MAPS[selectedMap].subtitle}</p>
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    <button
                      onClick={handleQuickPlay}
                      className="px-6 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm flex items-center gap-2 transition-colors"
                    >
                      <Crosshair className="w-4 h-4" /> Desplegar en Partida
                    </button>
                    <button
                      onClick={() => setShowCreateRoom(true)}
                      className="px-5 py-3 rounded-lg bg-[#121721] hover:bg-[#1A2130] border border-white/15 text-white text-sm font-semibold flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" /> Crear Sala
                    </button>
                  </div>
                </div>
              </div>

              {/* Mode, Map & Team Configuration */}
              <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-6 flex flex-col justify-between space-y-5">
                <div>
                  <h2 className="text-base font-display font-bold text-white mb-3">Modo de Juego</h2>
                  <div className="grid grid-cols-2 gap-2">
                    {(['competitive', 'defusal', 'tdm', 'gungame'] as GameMode[]).map((m) => (
                      <button
                        key={m}
                        onClick={() => {
                          setSelectedMode(m);
                          audioFX.playUiTick(780);
                        }}
                        className={`p-2.5 rounded-lg border text-left text-xs font-semibold transition-colors ${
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
                  <h2 className="text-base font-display font-bold text-white mb-3">Mapa Voxel</h2>
                  <div className="grid grid-cols-3 gap-2">
                    {(['dust2', 'warehouse', 'nuke'] as MapId[]).map((mId) => (
                      <button
                        key={mId}
                        onClick={() => {
                          setSelectedMap(mId);
                          audioFX.playUiTick(820);
                        }}
                        className={`rounded-lg overflow-hidden border text-left transition-colors ${
                          selectedMap === mId ? 'border-amber-500' : 'border-white/10 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <img
                          src={MAP_PREVIEW_IMAGES[mId]}
                          alt={MAPS[mId].name}
                          referrerPolicy="no-referrer"
                          className="w-full h-14 object-cover"
                        />
                        <div className="p-1.5 bg-[#0B0E14] text-[11px] font-semibold text-white truncate">
                          {MAPS[mId].name}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <h2 className="text-base font-display font-bold text-white mb-2">Preferencia de Bando</h2>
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

            {/* Fast Server Browser */}
            <div className="bg-[#121721] border border-white/10 rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-xl font-display font-bold text-white flex items-center gap-2">
                    <Server className="w-5 h-5 text-amber-400" /> Servidores Rápidos Multijugador
                  </h3>
                  <p className="text-xs text-slate-400">
                    Baja latencia con chat de voz WebRTC integrado. Únete con amigos o practica contra bots tácticos.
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
                    className="p-4 rounded-lg bg-[#0B0E14] border border-white/10 hover:border-amber-500/40 flex flex-wrap items-center justify-between gap-4 transition-colors"
                  >
                    <div className="flex items-center gap-4 min-w-0">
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
                        <div className="text-xs text-slate-400 flex items-center gap-2 mt-0.5">
                          <span>{srv.region}</span>
                          <span>·</span>
                          <span>{MODE_LABELS[srv.mode]}</span>
                          <span>·</span>
                          <span>{MAPS[srv.mapId].name}</span>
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
        )}

        {tab === 'armory' && (
          <ArmoryPanel
            profile={profile}
            onEquipSkin={handleEquipSkin}
            onBuySkin={handleBuySkin}
            onOpenCrateResult={handleOpenCrateResult}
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
            onRequireLogin={() => loginWithGoogle().catch(() => {})}
          />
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
                  onChange={(e) => setCustomRoomMap(e.target.value as MapId)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none"
                >
                  <option value="dust2">VoxDust II</option>
                  <option value="warehouse">CuboWarehouse</option>
                  <option value="nuke">Reactor Nuke</option>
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
