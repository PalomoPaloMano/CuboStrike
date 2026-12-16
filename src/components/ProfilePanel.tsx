import { useEffect, useRef, useState } from 'react';
import {
  Ban,
  Camera,
  Check,
  CheckCheck,
  Coins,
  Copy,
  Crown,
  Download,
  Flame,
  Gift,
  Megaphone,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Sparkles,
  Tag,
  Target,
  Trash2,
  Trophy,
  Unlock,
  UserCheck,
  Zap,
  Image as ImageIcon,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  ALL_MAP_IDS,
  AVATAR_PRESETS,
  MAPS,
  SKINS,
  WEAPONS,
  getCharacterById,
  getPlayerLevel,
  getRankForMmr,
  type AchievementDef,
  type MapId,
} from '../shared/gameData';
import {
  auth,
  banPlayerInDb,
  fetchAllPlayersForCreator,
  fetchBannedRecordsForCreator,
  formatNumericUid,
  getAuthIdToken,
  grantPlayerResourcesInDb,
  grantPlayerVipInDb,
  isCreatorProfile,
  unbanPlayerInDb,
  assignCustomTagInDb,
  createPromoCodeInDb,
  fetchPromoCodes,
  deletePromoCodeInDb,
  redeemPromoCodeInDb,
  claimAchievementRewardInDb,
  type BanRecordDoc,
  type PlayerProfile,
  type PromoCodeDoc,
} from '../client/firebaseService';
import { CreatorBadge, PlayerAvatar, TagBadge } from './PlayerAvatar';
import type { InspectablePlayer } from './PlayerInspectModal';
import { audioFX } from '../client/audio';
import { generateOfflineHtmlGame } from '../client/offlineHtmlGenerator';

interface OnlinePlayerItem {
  id: string;
  numericUid?: number;
  name: string;
  team: string;
  roomId: string;
  roomName: string;
  isCreator?: boolean;
}

interface ProfilePanelProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  onUpdateProfileLocalAndRemote: (patch: Partial<PlayerProfile>) => Promise<void>;
  onInspectPlayer?: (player: InspectablePlayer) => void;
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
  onInspectPlayer,
  onRequireLogin,
}: ProfilePanelProps) {
  const isCreator = isCreatorProfile(profile);
  const rank = getRankForMmr(profile.mmr);
  const lvlInfo = getPlayerLevel(profile.xp);
  const activeChar = getCharacterById(profile.selectedCharacter);
  const myNumericUid = formatNumericUid(profile);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [usernameInput, setUsernameInput] = useState(profile.username);
  const [savingName, setSavingName] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [copiedUid, setCopiedUid] = useState(false);

  // Player Promo Code redemption
  const [redeemInput, setRedeemInput] = useState('');
  const [redeeming, setRedeeming] = useState(false);

  // Achievements section
  const [achCategory, setAchCategory] = useState<'all' | 'combat' | 'precision' | 'tactical' | 'veteran'>('all');
  const [claimingAchId, setClaimingAchId] = useState<string | null>(null);

  // Creator panel state
  const [playersDb, setPlayersDb] = useState<PlayerProfile[]>([]);
  const [bannedRecords, setBannedRecords] = useState<BanRecordDoc[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<OnlinePlayerItem[]>([]);
  const [promoCodesList, setPromoCodesList] = useState<PromoCodeDoc[]>([]);
  const [loadingMod, setLoadingMod] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [banReason, setBanReason] = useState('Uso de trampas o comportamiento tóxico');
  const [announcementText, setAnnouncementText] = useState('');
  const [selectedMapChange, setSelectedMapChange] = useState<MapId>('dust2');

  // Creator Promo Code creation
  const [newPromoCode, setNewPromoCode] = useState('');
  const [newPromoCoins, setNewPromoCoins] = useState(2500);
  const [newPromoMaxUses, setNewPromoMaxUses] = useState(50);
  const [creatingPromo, setCreatingPromo] = useState(false);

  // Tag & Elo modals / Creator controls
  const [tagModalTarget, setTagModalTarget] = useState<{ uid: string; name: string } | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [selfEloInput, setSelfEloInput] = useState(String(profile.mmr || 0));
  const [eloModalTarget, setEloModalTarget] = useState<{ uid: string; name: string; mmr: number } | null>(null);
  const [eloTargetInput, setEloTargetInput] = useState('0');

  useEffect(() => {
    setUsernameInput(profile.username);
  }, [profile.username]);

  useEffect(() => {
    setSelfEloInput(String(profile.mmr || 0));
  }, [profile.mmr]);

  const handleCopyUid = () => {
    navigator.clipboard.writeText(myNumericUid).catch(() => {});
    setCopiedUid(true);
    audioFX.playUiTick(1100);
    setTimeout(() => setCopiedUid(false), 2400);
  };

  const loadCreatorData = async () => {
    if (!isCreator || !isSignedIn) return;
    setLoadingMod(true);
    try {
      const token = await getAuthIdToken();
      const [dbList, srvRes, codes, bansDb] = await Promise.all([
        fetchAllPlayersForCreator().catch(() => []),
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
        fetchPromoCodes().catch(() => []),
        fetchBannedRecordsForCreator().catch(() => []),
      ]);
      setPlayersDb(dbList);
      setBannedRecords(bansDb);
      if (Array.isArray(srvRes.online)) {
        setOnlinePlayers(srvRes.online);
      }
      setPromoCodesList(codes);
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

  const handleRedeemCode = async () => {
    const code = redeemInput.trim();
    if (!code) return;
    setRedeeming(true);
    try {
      const { coinsEarned, updatedProfile } = await redeemPromoCodeInDb(code, profile);
      await onUpdateProfileLocalAndRemote({
        coins: updatedProfile.coins,
        claimedRewards: updatedProfile.claimedRewards,
      });
      setStatusMsg(`¡Código canjeado con éxito! Recibiste +${coinsEarned.toLocaleString()} CuboCoins.`);
      setRedeemInput('');
      audioFX.playUiTick(1200);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo canjear el código.');
    } finally {
      setRedeeming(false);
    }
  };

  const handleClaimAchievement = async (ach: AchievementDef) => {
    setClaimingAchId(ach.id);
    try {
      const { coinsEarned, xpEarned, updatedProfile } = await claimAchievementRewardInDb(ach.id, profile);
      await onUpdateProfileLocalAndRemote({
        coins: updatedProfile.coins,
        xp: updatedProfile.xp,
        claimedAchievements: updatedProfile.claimedAchievements,
      });
      setStatusMsg(`¡Logro "${ach.title}" reclamado! +${coinsEarned.toLocaleString()} CuboCoins y +${xpEarned.toLocaleString()} XP.`);
      audioFX.playUiTick(1250);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al reclamar logro.');
    } finally {
      setClaimingAchId(null);
    }
  };

  // Creator Controls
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

  const handleCreatePromoCode = async () => {
    const code = newPromoCode.trim().toUpperCase();
    if (!code) return;
    setCreatingPromo(true);
    try {
      await createPromoCodeInDb(code, newPromoCoins, newPromoMaxUses);
      setStatusMsg(`¡Código promocional ${code} creado (${newPromoMaxUses} canjes permitidos)!`);
      setNewPromoCode('');
      loadCreatorData();
      audioFX.playUiTick(1100);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al crear código.');
    } finally {
      setCreatingPromo(false);
    }
  };

  const handleDeletePromoCode = async (code: string) => {
    try {
      await deletePromoCodeInDb(code);
      setStatusMsg(`Código ${code} eliminado.`);
      loadCreatorData();
      audioFX.playUiTick(880);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al eliminar código.');
    }
  };

  const handleApplyTag = async (presetTag?: string) => {
    if (!tagModalTarget) return;
    const rawTag = presetTag ?? tagInput;
    const cleanTag = rawTag.trim().toUpperCase().slice(0, 8);
    try {
      await assignCustomTagInDb(tagModalTarget.uid, cleanTag);
      if (tagModalTarget.uid === profile.uid) {
        await onUpdateProfileLocalAndRemote({ clanTag: cleanTag });
      }
      await callCreatorServerAction({
        action: 'assign_tag',
        targetId: tagModalTarget.uid,
        tag: cleanTag,
      });
      setStatusMsg(
        cleanTag
          ? `Etiqueta [${cleanTag}] asignada a ${tagModalTarget.name}.`
          : `Etiqueta eliminada de ${tagModalTarget.name}.`
      );
      setTagModalTarget(null);
      setTagInput('');
      loadCreatorData();
      audioFX.playUiTick(1120);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al asignar etiqueta.');
    }
  };

  const handleSetSelfMmr = async (rawNextMmr: number) => {
    const nextMmr = Math.max(0, Math.min(10000, Math.round(Number.isFinite(rawNextMmr) ? rawNextMmr : 0)));
    await onUpdateProfileLocalAndRemote({ mmr: nextMmr });
    const nextRank = getRankForMmr(nextMmr);
    setStatusMsg(`Tu Elo competitivo ahora es ${nextMmr} MMR (${nextRank.name}).`);
    audioFX.playUiTick(1100);
  };

  const handleSetPlayerMmr = async (targetUid: string, targetName: string, rawNextMmr: number) => {
    const nextMmr = Math.max(0, Math.min(10000, Math.round(Number.isFinite(rawNextMmr) ? rawNextMmr : 0)));
    try {
      await grantPlayerResourcesInDb(targetUid, { mmr: nextMmr });
      if (targetUid === profile.uid) {
        await onUpdateProfileLocalAndRemote({ mmr: nextMmr });
      }
      const nextRank = getRankForMmr(nextMmr);
      setStatusMsg(`Elo de ${targetName} actualizado a ${nextMmr} MMR (${nextRank.name}).`);
      audioFX.playUiTick(1080);
      loadCreatorData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo actualizar el Elo del jugador.');
    }
  };

  const handleDownloadOfflineHtml = () => {
    try {
      const html = generateOfflineHtmlGame(profile);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'CuboStrike_Offline.html';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setStatusMsg('¡Juego completo "CuboStrike_Offline.html" descargado con éxito!');
      audioFX.playUiTick(1200);
    } catch {
      setStatusMsg('Error al generar archivo HTML completo.');
    }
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
      setStatusMsg(`${targetName} fue baneado y expulsado.`);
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
      setStatusMsg(`${targetName} fue desbaneado.`);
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
    setStatusMsg(`${targetName} fue expulsado de la sala activa.`);
    loadCreatorData();
  };

  const handleGrantSelfAllSkins = async () => {
    const allIds = SKINS.map((s) => s.id);
    await onUpdateProfileLocalAndRemote({
      ownedSkins: allIds,
      coins: Math.max(profile.coins, 99999),
      isVip: true,
    });
    setStatusMsg('Todas las skins (incluida Corona Imperial VIP), cuchillos y guantes desbloqueados.');
    audioFX.playUiTick(1120);
  };

  const handleToggleSelfVip = async () => {
    const enable = !profile.isVip;
    const nextOwned = await grantPlayerVipInDb(profile.uid, enable, profile.ownedSkins);
    await onUpdateProfileLocalAndRemote({ isVip: enable, ownedSkins: nextOwned });
    setStatusMsg(enable ? 'VIP activado en tu cuenta con todas las skins Corona Imperial VIP.' : 'VIP desactivado en tu cuenta.');
    audioFX.playUiTick(1100);
    loadCreatorData();
  };

  const handleTogglePlayerVip = async (target: PlayerProfile) => {
    const enable = !target.isVip;
    try {
      await grantPlayerVipInDb(target.uid, enable, target.ownedSkins || []);
      setStatusMsg(
        enable
          ? `VIP activado para ${target.username} (+500 CuboCoins diarios y skins Corona Imperial VIP).`
          : `VIP desactivado para ${target.username}.`
      );
      audioFX.playUiTick(1080);
      loadCreatorData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo cambiar el estado VIP.');
    }
  };

  const handleGrantPlayerCoins = async (target: PlayerProfile, delta: number) => {
    const nextCoins = Math.min(1000000, Math.max(0, target.coins + delta));
    await grantPlayerResourcesInDb(target.uid, { coins: nextCoins });
    setStatusMsg(`Saldo de ${target.username} actualizado a ${nextCoins.toLocaleString()} CuboCoins.`);
    loadCreatorData();
  };

  const handleSendAnnouncement = async () => {
    if (!announcementText.trim()) return;
    await callCreatorServerAction({
      action: 'announce',
      message: announcementText.trim(),
    });
    setStatusMsg('Anuncio global transmitido a todos los servidores.');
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

  const cleanSearch = searchQuery.trim().replace(/^#/, '').toLowerCase();
  const filteredDbPlayers = playersDb.filter((p) => {
    if (!cleanSearch) return true;
    const numStr = formatNumericUid(p).toLowerCase();
    return (
      p.username.toLowerCase().includes(cleanSearch) ||
      p.uid.toLowerCase().includes(cleanSearch) ||
      numStr === cleanSearch
    );
  });

  const filteredAchievements = ACHIEVEMENTS.filter((a) => {
    if (achCategory === 'all') return true;
    return a.category === achCategory;
  });

  const claimedAchSet = new Set(profile.claimedAchievements || []);

  return (
    <div className="space-y-8">
      {statusMsg && (
        <div className="p-3.5 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between shadow-lg">
          <span className="font-medium">{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-amber-300 font-bold px-2 hover:text-white">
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
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                {profile.clanTag && <TagBadge tag={profile.clanTag} />}
                <h2 className="text-2xl font-display font-bold text-white truncate">
                  {profile.username}
                </h2>
                {isCreator && <CreatorBadge />}
                {profile.isVip && <TagBadge tag="VIP" />}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="text-xs font-semibold flex items-center gap-1.5" style={{ color: rank.color }}>
                  <Trophy className="w-3.5 h-3.5" />
                  <span>{rank.name} · {profile.mmr} MMR</span>
                </div>
                <span className="text-slate-600">·</span>
                <span className="text-xs font-bold text-sky-400">Nivel {lvlInfo.level}</span>
                <span className="text-slate-600">·</span>
                <span className="text-xs font-semibold" style={{ color: activeChar.color }}>
                  {activeChar.name}
                </span>
              </div>

              {/* Prominent Numeric Player UID with 1-click Copy */}
              <div className="flex flex-wrap items-center gap-2 bg-[#0B0E14] px-2.5 py-1.5 rounded-lg border border-white/10 w-fit">
                <span className="text-xs text-slate-300 font-mono">
                  UID: <span className="text-amber-400 font-black select-all">#{myNumericUid}</span>
                </span>
                <button
                  onClick={handleCopyUid}
                  className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-slate-200 font-semibold flex items-center gap-1 transition-all"
                  title="Copiar UID numérico"
                >
                  {copiedUid ? (
                    <>
                      <CheckCheck className="w-3 h-3 text-emerald-400" />
                      <span className="text-emerald-400">¡Copiado!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3 text-slate-400" />
                      <span>Copiar</span>
                    </>
                  )}
                </button>
              </div>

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

            <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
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

          {/* Quick Promo Code Redemption Box for all players */}
          <div className="p-3.5 rounded-lg bg-[#0B0E14] border border-amber-500/25 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-400" />
              <div>
                <div className="text-xs font-bold text-white">¿Tienes un Código de Recompensa?</div>
                <div className="text-[10px] text-slate-400">Canjéalo para recibir CuboCoins instantáneas</div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <input
                value={redeemInput}
                onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
                placeholder="EJ: PROMO2026"
                className="w-36 px-2.5 py-1.5 rounded bg-[#121721] border border-white/15 text-xs text-white uppercase font-mono tracking-wider outline-none focus:border-amber-500"
              />
              <button
                disabled={redeeming || !redeemInput.trim()}
                onClick={handleRedeemCode}
                className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold transition-all"
              >
                {redeeming ? 'Verificando...' : 'Canjear'}
              </button>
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

      {/* Logros (Achievements) Dashboard */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
              <Trophy className="w-5 h-5 text-amber-400" />
            </div>
            <div>
              <h3 className="text-lg font-display font-bold text-white">Logros de Operador</h3>
              <p className="text-xs text-slate-400">
                Completa metas de combate para obtener CuboCoins y Experiencia XP ({claimedAchSet.size}/{ACHIEVEMENTS.length} completados)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0B0E14] p-1 rounded-lg border border-white/10">
            {(
              [
                { key: 'all', label: 'Todos' },
                { key: 'combat', label: 'Combate' },
                { key: 'precision', label: 'Precisión' },
                { key: 'tactical', label: 'Táctico' },
                { key: 'veteran', label: 'Veterano' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                onClick={() => setAchCategory(tab.key)}
                className={`px-3 py-1 rounded text-xs font-semibold transition-all ${
                  achCategory === tab.key
                    ? 'bg-amber-500 text-black shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredAchievements.map((ach) => {
            const isClaimed = claimedAchSet.has(ach.id);
            let currentVal = 0;
            if (ach.statKey === 'ownedSkins') {
              currentVal = profile.ownedSkins?.length ?? 0;
            } else {
              currentVal = (profile[ach.statKey] as number) ?? 0;
            }
            const progress = Math.min(100, Math.round((currentVal / ach.target) * 100));
            const canClaim = !isClaimed && currentVal >= ach.target;

            return (
              <div
                key={ach.id}
                className={`p-4 rounded-xl border transition-all flex flex-col justify-between gap-3 ${
                  isClaimed
                    ? 'bg-[#0B0E14]/60 border-amber-500/25 opacity-75'
                    : canClaim
                    ? 'bg-amber-950/20 border-amber-400/60 ring-1 ring-amber-400/40 shadow-[0_4px_20px_rgba(245,158,11,0.15)]'
                    : 'bg-[#0B0E14] border-white/10'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className={`p-1.5 rounded-lg ${isClaimed ? 'bg-amber-500/20 text-amber-300' : 'bg-white/5 text-slate-300'}`}>
                        {ach.iconName === 'skull' && <Skull className="w-4 h-4 text-red-400" />}
                        {ach.iconName === 'target' && <Target className="w-4 h-4 text-amber-400" />}
                        {ach.iconName === 'zap' && <Zap className="w-4 h-4 text-sky-400" />}
                        {ach.iconName === 'trophy' && <Trophy className="w-4 h-4 text-amber-400" />}
                        {ach.iconName === 'flame' && <Flame className="w-4 h-4 text-orange-400" />}
                        {ach.iconName === 'shield' && <Shield className="w-4 h-4 text-emerald-400" />}
                        {ach.iconName === 'box' && <Gift className="w-4 h-4 text-purple-400" />}
                        {(ach.iconName === 'crosshair' || ach.iconName === 'award') && <Trophy className="w-4 h-4 text-amber-300" />}
                      </div>
                      <div className="font-bold text-white text-sm">{ach.title}</div>
                    </div>
                    {isClaimed && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-bold">
                        Reclamado ✓
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{ach.description}</p>
                </div>

                <div className="space-y-2 pt-2 border-t border-white/5">
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="text-slate-400">
                      {currentVal.toLocaleString()} / {ach.target.toLocaleString()}
                    </span>
                    <span className="text-amber-400 font-bold">
                      +{ach.coinReward} Coins · +{ach.xpReward} XP
                    </span>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        isClaimed
                          ? 'bg-amber-500'
                          : canClaim
                          ? 'bg-gradient-to-r from-amber-400 to-orange-400'
                          : 'bg-sky-500'
                      }`}
                      style={{ width: `${progress}%` }}
                    />
                  </div>

                  {canClaim && (
                    <button
                      disabled={claimingAchId === ach.id}
                      onClick={() => handleClaimAchievement(ach)}
                      className="w-full py-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-black text-xs font-bold shadow-lg transition-all"
                    >
                      {claimingAchId === ach.id ? 'Reclamando...' : 'Reclamar Recompensa'}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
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
                  Control total de moderación (Ban / Desban), códigos con límite, etiquetas exclusivas, anuncios y descarga offline.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Button exclusively in the Admin Panel to download the offline standalone game */}
              <button
                onClick={handleDownloadOfflineHtml}
                className="px-4 py-2 rounded-lg bg-gradient-to-r from-amber-500 via-amber-400 to-orange-500 hover:brightness-110 text-black text-xs font-black uppercase tracking-wider flex items-center gap-1.5 shadow-[0_0_20px_rgba(245,158,11,0.4)]"
                title="Descargar versión offline jugable completa en un solo archivo HTML"
              >
                <Download className="w-4 h-4" /> Descargar HTML
              </button>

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
                onClick={handleToggleSelfVip}
                className={`px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                  profile.isVip
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-[#0B0E14] border-white/15 text-slate-300 hover:border-amber-400/50'
                }`}
              >
                <Crown className="w-3.5 h-3.5 text-amber-400" /> {profile.isVip ? 'Mi VIP: Activo' : 'Activar Mi VIP'}
              </button>
              <button
                onClick={() => setTagModalTarget({ uid: profile.uid, name: profile.username })}
                className="px-3.5 py-2 rounded-lg bg-sky-500/20 border border-sky-400/40 hover:bg-sky-500/30 text-sky-200 text-xs font-bold flex items-center gap-1.5"
              >
                <Tag className="w-3.5 h-3.5" /> Mi TAG
              </button>
              <button
                onClick={loadCreatorData}
                className="px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/15 hover:border-white/30 text-xs text-slate-200 flex items-center gap-1.5"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingMod ? 'animate-spin' : ''}`} /> Actualizar
              </button>
            </div>
          </div>

          {/* Creator Competitive Elo (MMR) Controls */}
          <div className="p-4 rounded-xl bg-[#0B0E14]/90 border border-amber-500/30 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-white">Control de Elo Competitivo (Tu Cuenta)</span>
              </div>
              <span className="text-xs font-mono font-bold" style={{ color: rank.color }}>
                Actual: {rank.name} ({profile.mmr} MMR)
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {[
                { label: 'Bronce I (0)', val: 0 },
                { label: 'Oro I (1250)', val: 1250 },
                { label: 'Esmeralda I (3200)', val: 3200 },
                { label: 'Diamante I (3850)', val: 3850 },
                { label: 'Leyenda (5500)', val: 5500 },
                { label: 'Élite Global (6000)', val: 6000 },
              ].map((preset) => (
                <button
                  key={preset.val}
                  onClick={() => handleSetSelfMmr(preset.val)}
                  className="px-2.5 py-1.5 rounded bg-[#121721] border border-amber-500/30 hover:bg-amber-500 hover:text-black text-amber-300 text-[11px] font-bold transition-colors"
                >
                  {preset.label}
                </button>
              ))}
              <button
                onClick={() => handleSetSelfMmr(profile.mmr - 100)}
                className="px-2.5 py-1.5 rounded bg-red-500/15 border border-red-500/30 hover:bg-red-500/30 text-red-300 text-[11px] font-mono font-bold"
              >
                -100 Elo
              </button>
              <button
                onClick={() => handleSetSelfMmr(profile.mmr + 100)}
                className="px-2.5 py-1.5 rounded bg-emerald-500/15 border border-emerald-500/30 hover:bg-emerald-500/30 text-emerald-300 text-[11px] font-mono font-bold"
              >
                +100 Elo
              </button>
              <div className="flex items-center gap-1.5 ml-auto">
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={selfEloInput}
                  onChange={(e) => setSelfEloInput(e.target.value)}
                  className="w-24 px-2.5 py-1.5 rounded bg-[#121721] border border-white/15 text-xs text-white font-mono outline-none focus:border-amber-400"
                />
                <button
                  onClick={() => handleSetSelfMmr(Number(selfEloInput))}
                  className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
                >
                  Fijar Elo
                </button>
              </div>
            </div>
          </div>

          {/* Promo Codes Creator Section with Redemption Limits */}
          <div className="p-4 rounded-xl bg-[#0B0E14]/90 border border-amber-500/30 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2">
              <div className="flex items-center gap-2">
                <Gift className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-bold text-white">Generador de Códigos Promocionales (con Límite de Usos)</span>
              </div>
              <span className="text-xs text-slate-400">Total activos: {promoCodesList.length}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Código (Letras/Números)</label>
                <input
                  value={newPromoCode}
                  onChange={(e) => setNewPromoCode(e.target.value.toUpperCase())}
                  placeholder="EJ: CREATOR5000"
                  maxLength={16}
                  className="w-full px-3 py-2 rounded bg-[#121721] border border-white/15 text-xs text-white uppercase font-mono tracking-wider outline-none focus:border-amber-400"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Recompensa (CuboCoins)</label>
                <input
                  type="number"
                  min={100}
                  max={50000}
                  step={100}
                  value={newPromoCoins}
                  onChange={(e) => setNewPromoCoins(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded bg-[#121721] border border-white/15 text-xs text-amber-300 font-mono outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] text-slate-400 block mb-1">Límite Máximo de Canjes</label>
                <input
                  type="number"
                  min={1}
                  max={1000}
                  value={newPromoMaxUses}
                  onChange={(e) => setNewPromoMaxUses(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded bg-[#121721] border border-white/15 text-xs text-sky-300 font-mono outline-none"
                />
              </div>
              <div className="flex items-end">
                <button
                  disabled={creatingPromo || !newPromoCode.trim()}
                  onClick={handleCreatePromoCode}
                  className="w-full py-2 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold"
                >
                  {creatingPromo ? 'Creando...' : 'Crear Código'}
                </button>
              </div>
            </div>

            {promoCodesList.length > 0 && (
              <div className="pt-2">
                <div className="text-xs font-bold text-slate-300 mb-2">Códigos Activos en el Sistema</div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {promoCodesList.map((pc) => (
                    <div
                      key={pc.code}
                      className="p-2.5 rounded-lg bg-[#121721] border border-white/10 flex items-center justify-between gap-2"
                    >
                      <div>
                        <div className="font-mono font-bold text-amber-300 text-xs tracking-wider">{pc.code}</div>
                        <div className="text-[10px] text-slate-400">
                          +{pc.coins.toLocaleString()} Coins · <span className="text-sky-300">{pc.usedCount || 0} / {pc.maxUses} canjes</span>
                        </div>
                      </div>
                      <button
                        onClick={() => handleDeletePromoCode(pc.code)}
                        className="p-1.5 rounded hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition-colors"
                        title="Eliminar código"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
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
                          {op.numericUid ? `UID #${op.numericUid} · ` : ''}{op.team} · {op.roomName}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => setTagModalTarget({ uid: op.id, name: op.name })}
                          className="px-2 py-1 rounded bg-amber-500/20 border border-amber-500/40 text-amber-300 hover:bg-amber-500/30 font-semibold flex items-center gap-1"
                        >
                          <Tag className="w-3 h-3" /> Dar TAG
                        </button>
                        {op.id !== profile.uid && !op.isCreator && (
                          <button
                            onClick={() => handleKickOnlineOnly(op.id, op.name)}
                            className="px-2.5 py-1 rounded bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 font-semibold flex items-center gap-1"
                          >
                            <Ban className="w-3 h-3" /> Ban
                          </button>
                        )}
                      </div>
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
                        <div className="font-semibold text-white flex flex-wrap items-center gap-1.5 truncate">
                          {p.clanTag && <TagBadge tag={p.clanTag} compact />}
                          <button
                            type="button"
                            onClick={() => onInspectPlayer?.(p)}
                            className="hover:text-amber-400 transition-colors text-left truncate"
                          >
                            {p.username}
                          </button>
                          {p.role === 'creator' && <CreatorBadge compact />}
                          {p.isVip && <TagBadge tag="VIP" compact />}
                          {p.banned && (
                            <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[9px] font-bold uppercase">
                              BANEADO
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400 font-mono truncate">
                          UID #{formatNumericUid(p)} · {getRankForMmr(p.mmr).name} ({p.mmr} MMR) · {p.coins.toLocaleString()} Coins
                        </div>
                        {p.banned && p.banReason && (
                          <div className="text-[10px] text-red-300 truncate">Motivo: {p.banReason}</div>
                        )}
                      </div>
                    </div>

                    {p.role !== 'creator' && p.uid !== profile.uid && (
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleTogglePlayerVip(p)}
                          className={`px-2 py-1.5 rounded border font-semibold flex items-center gap-1 ${
                            p.isVip
                              ? 'bg-fuchsia-500/20 border-fuchsia-400/50 text-fuchsia-200 hover:bg-fuchsia-500/30'
                              : 'bg-amber-500/15 border-amber-400/40 text-amber-300 hover:bg-amber-500/25'
                          }`}
                        >
                          <Crown className="w-3 h-3" /> {p.isVip ? 'Quitar VIP' : 'Dar VIP'}
                        </button>
                        <button
                          onClick={() => setTagModalTarget({ uid: p.uid, name: p.username })}
                          className="px-2 py-1.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 hover:bg-amber-500/25 font-semibold flex items-center gap-1"
                        >
                          <Tag className="w-3 h-3" /> TAG
                        </button>
                        <button
                          onClick={() => handleSetPlayerMmr(p.uid, p.username, (p.mmr || 0) - 100)}
                          className="px-2 py-1.5 rounded bg-orange-500/15 border border-orange-500/30 text-orange-300 hover:bg-orange-500/25 font-mono font-semibold"
                        >
                          -100 Elo
                        </button>
                        <button
                          onClick={() => handleSetPlayerMmr(p.uid, p.username, (p.mmr || 0) + 100)}
                          className="px-2 py-1.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/25 font-mono font-semibold"
                        >
                          +100 Elo
                        </button>
                        <button
                          onClick={() => {
                            setEloModalTarget({ uid: p.uid, name: p.username, mmr: p.mmr || 0 });
                            setEloTargetInput(String(p.mmr || 0));
                          }}
                          className="px-2 py-1.5 rounded bg-purple-500/15 border border-purple-500/30 text-purple-300 hover:bg-purple-500/25 font-semibold flex items-center gap-1"
                        >
                          <Trophy className="w-3 h-3" /> Elo
                        </button>
                        <button
                          onClick={() => handleGrantPlayerCoins(p, 1000)}
                          className="px-2 py-1.5 rounded bg-sky-500/15 border border-sky-500/30 text-sky-300 hover:bg-sky-500/25 font-semibold"
                        >
                          +1k Coins
                        </button>
                        {p.banned ? (
                          <button
                            onClick={() => handleUnbanPlayer(p.uid, p.username)}
                            className="px-2.5 py-1.5 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 font-bold flex items-center gap-1"
                          >
                            <ShieldCheck className="w-3.5 h-3.5" /> Desbanear
                          </button>
                        ) : (
                          <button
                            onClick={() => handleBanPlayer(p.uid, p.username)}
                            className="px-2.5 py-1.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 hover:bg-red-500/30 font-bold flex items-center gap-1"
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

            {bannedRecords.length > 0 && (
              <div className="space-y-2 pt-3 border-t border-white/10">
                <div className="text-xs font-bold text-red-300 flex items-center gap-1.5">
                  <Ban className="w-3.5 h-3.5" /> Registro de Cuentas Baneadas ({bannedRecords.length})
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {bannedRecords.map((b) => (
                    <div
                      key={b.uid}
                      className="p-2.5 rounded-lg bg-red-950/35 border border-red-500/30 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-white truncate">{b.username}</div>
                        <div className="text-[10px] text-red-200 truncate">{b.reason}</div>
                      </div>
                      <button
                        onClick={() => handleUnbanPlayer(b.uid, b.username)}
                        className="px-2.5 py-1 rounded bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30 text-[11px] font-bold shrink-0"
                      >
                        Desbanear
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal to Assign Exclusive Tag */}
      {tagModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121721] border border-amber-500/40 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-amber-400" />
                <h4 className="text-base font-bold text-white">Asignar TAG Exclusivo</h4>
              </div>
              <button
                onClick={() => setTagModalTarget(null)}
                className="text-slate-400 hover:text-white font-bold"
              >
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-300">
              Selecciona o escribe una etiqueta exclusiva para <strong className="text-amber-300">{tagModalTarget.name}</strong>. Aparecerá en el chat, marcadores y sala.
            </p>

            {/* Quick Presets */}
            <div className="flex flex-wrap gap-2">
              {['CREATOR', 'DEV', 'VIP', 'PRO', 'MVP', 'MOD', 'ELITE'].map((preset) => (
                <button
                  key={preset}
                  onClick={() => handleApplyTag(preset)}
                  className="transition-transform hover:scale-105"
                >
                  <TagBadge tag={preset} />
                </button>
              ))}
              <button
                onClick={() => handleApplyTag('')}
                className="px-2 py-0.5 rounded bg-red-500/15 border border-red-500/40 text-red-300 text-[10px] font-bold hover:bg-red-500/25"
              >
                Quitar TAG
              </button>
            </div>

            <div className="flex gap-2">
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value.toUpperCase())}
                placeholder="Personalizado (máx 8, ej: CREATOR)"
                maxLength={8}
                className="flex-1 px-3 py-2 rounded bg-[#0B0E14] border border-white/15 text-xs text-white uppercase font-mono tracking-wider outline-none focus:border-amber-400"
              />
              <button
                disabled={!tagInput.trim()}
                onClick={() => handleApplyTag()}
                className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black text-xs font-bold"
              >
                Asignar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal to Grant/Edit Elo (MMR) for a Player */}
      {eloModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#121721] border border-amber-500/40 rounded-xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <Trophy className="w-5 h-5 text-amber-400" />
                <h4 className="text-base font-bold text-white">Editar Elo de {eloModalTarget.name}</h4>
              </div>
              <button
                onClick={() => setEloModalTarget(null)}
                className="text-slate-400 hover:text-white font-bold"
              >
                ✕
              </button>
            </div>
            <div className="text-xs text-slate-300">
              Elo actual: <strong className="text-amber-300 font-mono">{eloModalTarget.mmr} MMR</strong> ({getRankForMmr(eloModalTarget.mmr).name})
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { label: 'Bronce I (0)', val: 0 },
                { label: 'Oro I (1250)', val: 1250 },
                { label: 'Esmeralda I (3200)', val: 3200 },
                { label: 'Diamante I (3850)', val: 3850 },
                { label: 'Leyenda (5500)', val: 5500 },
                { label: 'Élite Global (6000)', val: 6000 },
              ].map((p) => (
                <button
                  key={p.val}
                  onClick={async () => {
                    await handleSetPlayerMmr(eloModalTarget.uid, eloModalTarget.name, p.val);
                    setEloModalTarget(null);
                  }}
                  className="px-2.5 py-1 rounded bg-[#0B0E14] border border-amber-500/30 hover:bg-amber-500 hover:text-black text-amber-300 text-xs font-bold"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                max={10000}
                value={eloTargetInput}
                onChange={(e) => setEloTargetInput(e.target.value)}
                className="flex-1 px-3 py-2 rounded bg-[#0B0E14] border border-white/15 text-xs text-white font-mono outline-none focus:border-amber-400"
              />
              <button
                onClick={async () => {
                  await handleSetPlayerMmr(eloModalTarget.uid, eloModalTarget.name, Number(eloTargetInput));
                  setEloModalTarget(null);
                }}
                className="px-4 py-2 rounded bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold"
              >
                Aplicar Elo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
