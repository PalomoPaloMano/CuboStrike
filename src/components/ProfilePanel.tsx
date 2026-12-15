import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  Coins,
  Crown,
  Megaphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trophy,
  Unlock,
  UserCheck,
  Image as ImageIcon,
} from 'lucide-react';
import {
  ALL_MAP_IDS,
  AVATAR_PRESETS,
  MAPS,
  SKINS,
  WEAPONS,
  getRankForMmr,
  type MapId,
} from '../shared/gameData';
import {
  auth,
  banPlayerInDb,
  fetchAllPlayersForCreator,
  getAuthIdToken,
  grantPlayerResourcesInDb,
  grantPlayerTagsInDb,
  createPromoCode,
  redeemPromoCode,
  isCreatorProfile,
  unbanPlayerInDb,
  type PlayerProfile,
} from '../client/firebaseService';
import { CreatorBadge, PlayerAvatar } from './PlayerAvatar';
import { audioFX } from '../client/audio';

interface OnlinePlayerItem {
  id: string;
  name: string;
  team: string;
  roomId: string;
  roomName: string;
  isCreator?: boolean;
}

const CREATOR_TAG_OPTIONS = ['Creador de contenido', 'Desarrollador', 'Creador', 'Editor', 'Streamer'] as const;

interface ProfilePanelProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  onUpdateProfileLocalAndRemote: (patch: Partial<PlayerProfile>) => Promise<void>;
  onRequireLogin: () => void;
}

async function compressGalleryFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagen no compatible.'));
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas no disponible.'));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);
        let q = 0.78;
        let dataUrl = canvas.toDataURL('image/jpeg', q);
        while (dataUrl.length > 42000 && q > 0.35) {
          q -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', q);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function ProfilePanel({
  profile,
  isSignedIn,
  onUpdateProfileLocalAndRemote,
  onRequireLogin,
}: ProfilePanelProps) {
  const isCreator = isCreatorProfile(profile);
  const rank = getRankForMmr(profile.mmr);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [usernameInput, setUsernameInput] = useState(profile.username);
  const [savingName, setSavingName] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Creator panel state
  const [playersDb, setPlayersDb] = useState<PlayerProfile[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerItem[]>([]);
  const [loadingMod, setLoadingMod] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [banReason, setBanReason] = useState('Uso de trampas o comportamiento tóxico');
  const [announcementText, setAnnouncementText] = useState('');
  const [selectedMapChange, setSelectedMapChange] = useState<MapId>('dust2');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoRewardCoins, setPromoRewardCoins] = useState('500');
  const [promoMaxRedemptions, setPromoMaxRedemptions] = useState('100');
  const [redeemCodeInput, setRedeemCodeInput] = useState('');
  const [tagTargetUid, setTagTargetUid] = useState('');
  const [tagToAssign, setTagToAssign] = useState<(typeof CREATOR_TAG_OPTIONS)[number]>('Creador de contenido');

  useEffect(() => {
    setUsernameInput(profile.username);
  }, [profile.username]);

  const loadCreatorData = async () => {
    if (!isCreator || !isSignedIn) return;
    setLoadingMod(true);
    try {
      const token = await getAuthIdToken();
      const [dbList, srvRes] = await Promise.all([
        fetchAllPlayersForCreator(),
        token
          ? fetch('/api/creator/action', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify({ action: 'list_online' }),
            })
              .then((r) => r.json())
              .catch(() => ({ online: [] }))
          : Promise.resolve({ online: [] }),
      ]);
      setPlayersDb(dbList);
      if (Array.isArray(srvRes.online)) {
        setOnlinePlayers(srvRes.online);
      }
    } catch {
      // ignore
    } finally {
      setLoadingMod(false);
    }
  };

  useEffect(() => {
    if (isCreator && isSignedIn) {
      loadCreatorData();
    }
  }, [isCreator, isSignedIn]);

  const handleSaveName = async () => {
    const clean = usernameInput.trim().slice(0, 20);
    if (clean.length < 2) {
      setStatusMsg('El nombre debe tener al menos 2 caracteres.');
      return;
    }
    setSavingName(true);
    await onUpdateProfileLocalAndRemote({ username: clean });
    setSavingName(false);
    setStatusMsg('Nombre de operador actualizado.');
    audioFX.playUiTick(920);
  };

  const handleSelectAvatar = async (avatarUrl: string) => {
    await onUpdateProfileLocalAndRemote({ avatarUrl });
    setStatusMsg('Foto de perfil actualizada.');
    audioFX.playUiTick(980);
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setStatusMsg('Selecciona un archivo de imagen.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setStatusMsg('La imagen debe ocupar 5 MB o menos.');
      e.target.value = '';
      return;
    }
    try {
      const compressed = await compressGalleryFile(file);
      await onUpdateProfileLocalAndRemote({ avatarUrl: compressed });
      setStatusMsg('Foto de tu galería guardada en tu perfil.');
      audioFX.playUiTick(1040);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo cargar esa foto.');
    }
    e.target.value = '';
  };

  const callCreatorServerAction = async (body: Record<string, unknown>) => {
    const token = await getAuthIdToken();
    if (!token) return null;
    const res = await fetch('/api/creator/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
    return res.json();
  };

  const handleBanPlayer = async (targetUid: string, targetName: string) => {
    try {
      await banPlayerInDb(targetUid, targetName, banReason);
      await callCreatorServerAction({
        action: 'ban',
        targetId: targetUid,
        targetName,
        reason: banReason,
      });
      setStatusMsg(`${targetName} fue baneado y expulsado de los servidores.`);
      audioFX.playUiTick(420);
      loadCreatorData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al banear jugador.');
    }
  };

  const handleUnbanPlayer = async (targetUid: string, targetName: string) => {
    try {
      await unbanPlayerInDb(targetUid);
      await callCreatorServerAction({
        action: 'unban',
        targetId: targetUid,
      });
      setStatusMsg(`${targetName} fue desbaneado correctamente.`);
      audioFX.playUiTick(980);
      loadCreatorData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al desbanear jugador.');
    }
  };

  const handleKickOnlineOnly = async (targetId: string, targetName: string) => {
    await callCreatorServerAction({
      action: 'ban',
      targetId,
      targetName,
      reason: banReason || 'Expulsado por el Creador',
    });
    setStatusMsg(`${targetName} fue expulsado/baneado de la sala en vivo.`);
    loadCreatorData();
  };

  const handleGrantSelfAllSkins = async () => {
    const allIds = SKINS.map((s) => s.id);
    await onUpdateProfileLocalAndRemote({ ownedSkins: allIds, coins: Math.max(profile.coins, 99999) });
    setStatusMsg('Todas las skins, cuchillos y guantes desbloqueados en tu cuenta Creator.');
    audioFX.playUiTick(1120);
  };

  const handleGrantPlayerCoins = async (target: PlayerProfile, delta: number) => {
    const nextCoins = Math.min(1000000, Math.max(0, target.coins + delta));
    await grantPlayerResourcesInDb(target.uid, { coins: nextCoins });
    setStatusMsg(`Saldo de ${target.username} actualizado a ${nextCoins.toLocaleString()} CuboCoins.`);
    loadCreatorData();
  };

  const handleCreatePromoCode = async () => {
    try {
      await createPromoCode(promoCodeInput, Number(promoRewardCoins), Number(promoMaxRedemptions));
      const clean = promoCodeInput.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
      setStatusMsg(`Código ${clean} creado: ${Number(promoRewardCoins)} CuboCoins, máximo ${Number(promoMaxRedemptions)} canjeos.`);
      setPromoCodeInput('');
      audioFX.playUiTick(1040);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo crear el código.');
    }
  };

  const handleRedeemPromoCode = async () => {
    if (!isSignedIn) {
      onRequireLogin();
      return;
    }
    try {
      const result = await redeemPromoCode(redeemCodeInput);
      await onUpdateProfileLocalAndRemote({ coins: result.newBalance });
      setRedeemCodeInput('');
      setStatusMsg(`Código canjeado: +${result.rewardCoins.toLocaleString()} CuboCoins.`);
      audioFX.playUiTick(1080);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo canjear el código.');
    }
  };

  const handleAssignPlayerTag = async () => {
    const targetUid = tagTargetUid.trim();
    if (!targetUid) {
      setStatusMsg('Introduce el UID del jugador al que quieres asignar la etiqueta.');
      return;
    }
    const target = playersDb.find((player) => player.uid === targetUid);
    if (!target) {
      setStatusMsg('No se encontró ese UID entre los perfiles cargados. Actualiza la lista o comprueba el UID.');
      return;
    }
    try {
      const nextTags = Array.from(new Set([...(target.tags || []), tagToAssign])).slice(0, 8);
      await grantPlayerTagsInDb(targetUid, nextTags);
      setPlayersDb((current) => current.map((player) => player.uid === targetUid ? { ...player, tags: nextTags } : player));
      setTagTargetUid('');
      setStatusMsg(`Etiqueta “${tagToAssign}” asignada a ${target.username}.`);
      audioFX.playUiTick(980);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo asignar la etiqueta.');
    }
  };

  const handleSendAnnouncement = async () => {
    if (!announcementText.trim()) return;
    await callCreatorServerAction({
      action: 'announce',
      message: announcementText.trim(),
    });
    setStatusMsg('Anuncio global enviado a todas las partidas en vivo.');
    setAnnouncementText('');
    audioFX.playUiTick(1050);
  };

  const handleForceMapChange = async () => {
    await callCreatorServerAction({
      action: 'change_map',
      mapId: selectedMapChange,
    });
    setStatusMsg(`Mapa cambiado a ${MAPS[selectedMapChange].name} en los servidores activos.`);
    audioFX.playUiTick(960);
  };

  const kd = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : profile.kills.toFixed(2);
  const totalMatches = profile.wins + profile.losses;
  const winRate = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;

  const equippedGlovesSkin = SKINS.find((s) => s.id === (profile.equippedSkins.gloves || 'gloves_default'));
  const equippedAkSkin = SKINS.find((s) => s.id === (profile.equippedSkins.ak47 || 'ak47_default'));

  const filteredDbPlayers = playersDb.filter((p) =>
    p.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
    p.uid.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="space-y-8">
      <div className="bg-[#121721] border border-emerald-500/25 rounded-xl p-4 flex flex-col md:flex-row md:items-end gap-3">
        <div className="flex-1">
          <div className="text-sm font-display font-bold text-white">Canjear código de recompensa</div>
          <p className="text-[11px] text-slate-400 mt-1">Cada código se puede usar una sola vez por cuenta y tiene un límite global de canjeos.</p>
          <input value={redeemCodeInput}
            onChange={(e) => setRedeemCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20))}
            maxLength={20} placeholder="INTRODUCE TU CÓDIGO"
            className="mt-3 w-full md:max-w-sm px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white font-mono tracking-widest outline-none focus:border-emerald-400" />
        </div>
        <button disabled={!redeemCodeInput.trim()} onClick={handleRedeemPromoCode}
          className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black text-xs font-bold">
          Canjear recompensa
        </button>
      </div>
      {statusMsg && (
        <div className="p-3 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-amber-300 font-bold px-2">
            OK
          </button>
        </div>
      )}

      {/* Main Profile Header Card + Avatar Customizer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-6 space-y-5">
          <div className="flex items-center gap-4">
            <PlayerAvatar
              avatarUrl={profile.avatarUrl}
              username={profile.username}
              isCreator={isCreator}
              size="xl"
            />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-2xl font-display font-bold text-white truncate">
                  {profile.clanTag ? `[${profile.clanTag}] ` : ''}
                  {profile.username}
                </h2>
                {isCreator && <CreatorBadge />}
              </div>
              <div className="text-xs font-semibold flex items-center gap-2" style={{ color: rank.color }}>
                <Trophy className="w-3.5 h-3.5" />
                <span>{rank.name} · {profile.mmr} MMR</span>
              </div>
              {profile.tags?.length ? (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {profile.tags.map((tag) => <span key={tag} className="px-2 py-0.5 rounded bg-sky-500/10 border border-sky-400/25 text-[10px] text-sky-300">{tag}</span>)}
                </div>
              ) : null}
              <div className="text-[11px] text-slate-400">
                {isSignedIn ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5" /> Cuenta Google vinculada ({auth.currentUser?.email})
                  </span>
                ) : (
                  <button
                    onClick={onRequireLogin}
                    className="text-sky-400 hover:text-sky-300 underline"
                  >
                    Inicia sesión con Google para sincronizar tu perfil
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Rename */}
          <div>
            <label className="text-xs text-slate-400 block mb-1.5">Nombre de Operador</label>
            <div className="flex gap-2">
              <input
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                maxLength={20}
                className="flex-1 px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-amber-500"
              />
              <button
                disabled={savingName}
                onClick={handleSaveName}
                className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1"
              >
                <Check className="w-4 h-4" /> Guardar
              </button>
            </div>
          </div>

          {/* Photo Picker: Game Presets + Gallery Upload + Google Photo */}
          <div className="pt-3 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-display font-bold text-white flex items-center gap-1.5">
                <Camera className="w-4 h-4 text-amber-400" /> Foto de Perfil
              </span>
              <div className="flex items-center gap-2">
                {auth.currentUser?.photoURL && (
                  <button
                    onClick={() => handleSelectAvatar(auth.currentUser!.photoURL!)}
                    className="px-2.5 py-1 rounded bg-sky-500/15 border border-sky-400/30 text-[11px] text-sky-300 hover:bg-sky-500/25"
                  >
                    Usar Google
                  </button>
                )}
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3 py-1 rounded bg-amber-500/15 border border-amber-500/40 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25 flex items-center gap-1"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Subir de Galería
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadPhoto}
                  className="hidden"
                />
              </div>
            </div>

            <div className="grid grid-cols-6 gap-2">
              {AVATAR_PRESETS.map((preset) => {
                const selected = profile.avatarUrl === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => handleSelectAvatar(preset.id)}
                    title={preset.label}
                    className={`p-1 rounded-lg border transition-all flex flex-col items-center gap-1 ${
                      selected
                        ? 'border-amber-400 bg-amber-500/15 ring-1 ring-amber-400/60'
                        : 'border-white/10 bg-[#0B0E14] hover:border-white/25'
                    }`}
                  >
                    <PlayerAvatar avatarUrl={preset.id} username={preset.tag} size="sm" />
                    <span className="text-[9px] text-slate-300 truncate w-full text-center">
                      {preset.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Career Stats & Active Loadout Summary */}
        <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h3 className="text-lg font-display font-bold text-white mb-4">Estadísticas de Carrera</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Eliminaciones', value: profile.kills, color: 'text-white' },
                { label: 'K/D Ratio', value: kd, color: 'text-amber-400' },
                { label: 'Victorias', value: `${profile.wins} (${winRate}%)`, color: 'text-emerald-400' },
                { label: 'Headshots', value: profile.headshots, color: 'text-red-400' },
                { label: 'CuboCoins', value: profile.coins.toLocaleString(), color: 'text-amber-400' },
                { label: 'Skins', value: `${profile.ownedSkins.length}/${SKINS.length}`, color: 'text-sky-400' },
                { label: 'Bombas C4', value: profile.plants + profile.defuses, color: 'text-emerald-300' },
                { label: 'Experiencia XP', value: profile.xp.toLocaleString(), color: 'text-purple-300' },
              ].map((stat) => (
                <div key={stat.label} className="p-3 rounded-lg bg-[#0B0E14] border border-white/10">
                  <div className="text-[11px] text-slate-400">{stat.label}</div>
                  <div className={`text-lg font-display font-bold font-mono-num mt-0.5 ${stat.color}`}>
                    {stat.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">Guantes Equipados (1ª Persona)</div>
                <div className="text-sm font-semibold text-white">{equippedGlovesSkin?.name || 'Estándar'}</div>
              </div>
              <div
                className="w-8 h-8 rounded border border-white/20 shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${equippedGlovesSkin?.primaryColor || '#1f2937'}, ${equippedGlovesSkin?.accentColor || '#9ca3af'})`,
                }}
              />
            </div>
            <div className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">AK-47 Equipada</div>
                <div className="text-sm font-semibold text-white">{equippedAkSkin?.name || 'Estándar'}</div>
              </div>
              <div
                className="w-8 h-8 rounded border border-white/20 shrink-0"
                style={{
                  background: `linear-gradient(135deg, ${equippedAkSkin?.primaryColor || '#2b2f36'}, ${equippedAkSkin?.accentColor || '#181b20'})`,
                }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Exclusive Creator Control Panel */}
      {isCreator && (
        <div className="bg-gradient-to-br from-[#191510] to-[#121721] border-2 border-amber-500/45 rounded-xl p-6 space-y-6 shadow-[0_12px_40px_rgba(245,158,11,0.12)]">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-amber-500/20 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center">
                <Crown className="w-6 h-6 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-display font-bold text-white">Panel Exclusivo del Creador</h3>
                  <CreatorBadge />
                </div>
                <p className="text-xs text-slate-300">
                  Control total de moderación (Ban / Desban), anuncios globales, mapas en vivo y recompensas.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={handleGrantSelfAllSkins}
                className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold flex items-center gap-1.5"
              >
                <Unlock className="w-3.5 h-3.5" /> Desbloquear Todo
              </button>
              <button
                onClick={() =>
                  onUpdateProfileLocalAndRemote({ coins: Math.min(1000000, profile.coins + 10000) })
                }
                className="px-3.5 py-2 rounded-lg bg-emerald-500/20 border border-emerald-400/40 hover:bg-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1.5"
              >
                <Coins className="w-3.5 h-3.5" /> +10,000 Coins
              </button>
              <button
                onClick={loadCreatorData}
                className="px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/15 hover:border-white/30 text-xs text-slate-200 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMod ? 'animate-spin' : ''}`} /> Actualizar
              </button>
            </div>
          </div>

          {/* Reward Code and Player Tags */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-[#0B0E14]/90 border border-emerald-500/25 space-y-3">
              <div className="text-xs font-bold text-emerald-300">Crear código de recompensa</div>
              <input value={promoCodeInput}
                onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20))}
                maxLength={20} placeholder="EJEMPLO2026"
                className="w-full px-3 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white font-mono tracking-widest outline-none" />
              <div className="grid grid-cols-2 gap-2">
                <label className="text-[10px] text-slate-400">Recompensa (Coins)
                  <input type="number" min={1} max={25000} value={promoRewardCoins} onChange={(e) => setPromoRewardCoins(e.target.value)}
                    className="mt-1 w-full px-2 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white" />
                </label>
                <label className="text-[10px] text-slate-400">Límite de canjeos
                  <input type="number" min={1} max={10000} value={promoMaxRedemptions} onChange={(e) => setPromoMaxRedemptions(e.target.value)}
                    className="mt-1 w-full px-2 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white" />
                </label>
              </div>
              <button onClick={handleCreatePromoCode} disabled={!isSignedIn || promoCodeInput.trim().length < 3}
                className="w-full px-4 py-2 rounded bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black text-xs font-bold">Crear código</button>
              <p className="text-[10px] text-slate-500">Un código no se puede reiniciar ni reutilizar después de haber sido creado.</p>
            </div>
            <div className="p-4 rounded-lg bg-[#0B0E14]/90 border border-sky-500/25 space-y-3">
              <div className="text-xs font-bold text-sky-300">Asignar etiqueta de perfil</div>
              <input value={tagTargetUid} onChange={(e) => setTagTargetUid(e.target.value.trim())}
                placeholder="UID exacto del jugador"
                className="w-full px-3 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white outline-none" />
              <select value={tagToAssign} onChange={(e) => setTagToAssign(e.target.value as (typeof CREATOR_TAG_OPTIONS)[number])}
                className="w-full px-3 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white outline-none">
                {CREATOR_TAG_OPTIONS.map((tag) => <option key={tag} value={tag}>{tag}</option>)}
              </select>
              <button onClick={handleAssignPlayerTag} disabled={!isSignedIn || !tagTargetUid.trim()}
                className="w-full px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-black text-xs font-bold">Asignar etiqueta</button>
              <p className="text-[10px] text-slate-500">Estas etiquetas también sirven para cumplir los requisitos de reclutamiento de los clanes.</p>
            </div>
          </div>

          {/* Live Broadcast & Force Map */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-[#0B0E14]/90 border border-white/10 space-y-2.5">
              <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                <Megaphone className="w-4 h-4" /> Anuncio Global en Servidores
              </div>
              <div className="flex gap-2">
                <input
                  value={announcementText}
                  onChange={(e) => setAnnouncementText(e.target.value)}
                  placeholder="Mensaje en pantalla para todos los jugadores..."
                  className="flex-1 px-3 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white outline-none"
                />
                <button
                  onClick={handleSendAnnouncement}
                  className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
                >
                  Enviar
                </button>
              </div>
            </div>

            <div className="p-4 rounded-lg bg-[#0B0E14]/90 border border-white/10 space-y-2.5">
              <div className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" /> Cambiar Mapa en Servidores Activos
              </div>
              <div className="flex gap-2">
                <select
                  value={selectedMapChange}
                  onChange={(e) => setSelectedMapChange(e.target.value as MapId)}
                  className="flex-1 px-3 py-2 rounded bg-[#121721] border border-white/10 text-xs text-white outline-none"
                >
                  {ALL_MAP_IDS.map((mId) => (
                    <option key={mId} value={mId}>
                      {MAPS[mId].name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={handleForceMapChange}
                  className="px-4 py-2 rounded bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold"
                >
                  Cambiar Mapa
                </button>
              </div>
            </div>
          </div>

          {/* Moderation Reason + Live Online Players + Registered DB Players */}
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-slate-400 block mb-1">Motivo de Baneo</label>
                <input
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-xs text-white outline-none"
                />
              </div>
              <div>
                <label className="text-xs text-slate-400 block mb-1">Buscar Jugador</label>
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por nombre o UID..."
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-xs text-white outline-none"
                />
              </div>
            </div>

            {onlinePlayers.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-emerald-400">
                  Jugadores Conectados en Vivo ({onlinePlayers.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {onlinePlayers.map((op) => (
                    <div
                      key={`${op.roomId}_${op.id}`}
                      className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate flex items-center gap-1.5">
                          <span>{op.name}</span>
                          {op.isCreator && <CreatorBadge compact />}
                        </div>
                        <div className="text-[11px] text-slate-400 truncate">
                          {op.team} · {op.roomName}
                        </div>
                      </div>
                      {op.id !== profile.uid && !op.isCreator && (
                        <button
                          onClick={() => handleKickOnlineOnly(op.id, op.name)}
                          className="px-2.5 py-1 rounded bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 font-semibold shrink-0 flex items-center gap-1"
                        >
                          <Ban className="w-3 h-3" /> Expulsar/Ban
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="text-xs font-bold text-slate-300">
                Base de Datos de Jugadores ({filteredDbPlayers.length})
              </div>
              <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
                {filteredDbPlayers.map((p) => (
                  <div
                    key={p.uid}
                    className={`p-3 rounded-lg border flex flex-wrap items-center justify-between gap-3 text-xs ${
                      p.banned
                        ? 'bg-red-950/30 border-red-500/40'
                        : 'bg-[#0B0E14] border-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <PlayerAvatar
                        avatarUrl={p.avatarUrl}
                        username={p.username}
                        isCreator={p.role === 'creator'}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-white flex items-center gap-1.5 truncate">
                          <span>{p.username}</span>
                          {p.role === 'creator' && <CreatorBadge compact />}
                          {p.banned && (
                            <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold uppercase">
                              BANEADO
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono-num truncate">
                          {p.mmr} MMR · {p.coins.toLocaleString()} Coins · {p.uid.slice(0, 12)}
                        </div>
                        {p.banned && p.banReason && (
                          <div className="text-[10px] text-red-300 truncate">Motivo: {p.banReason}</div>
                        )}
                      </div>
                    </div>

                    {p.role !== 'creator' && p.uid !== profile.uid && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          onClick={() => handleGrantPlayerCoins(p, 1000)}
                          className="px-2.5 py-1.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 font-semibold"
                        >
                          +1,000 Coins
                        </button>
                        {p.banned ? (
                          <button
                            onClick={() => handleUnbanPlayer(p.uid, p.username)}
                            className="px-3 py-1.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 font-bold flex items-center gap-1"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Desbanear
                          </button>
                        ) : (
                          <button
                            onClick={() => handleBanPlayer(p.uid, p.username)}
                            className="px-3 py-1.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 font-bold flex items-center gap-1"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" /> Banear
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
