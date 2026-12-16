import { useEffect, useState } from 'react';
import { Eye, Play, Search, Trash2, UserPlus, Users, Trophy } from 'lucide-react';
import { getRankForMmr, type ServerRoomSummary } from '../shared/gameData';
import {
  addFriendInDb,
  fetchFriends,
  fetchPlayerProfileByUid,
  formatNumericUid,
  removeFriendInDb,
  searchPlayersByNameOrUid,
  type FriendRecord,
  type PlayerProfile,
} from '../client/firebaseService';
import { CreatorBadge, PlayerAvatar, TagBadge } from './PlayerAvatar';
import type { InspectablePlayer } from './PlayerInspectModal';
import { audioFX } from '../client/audio';

interface OnlineEntry {
  uid: string;
  numericUid?: number;
  name: string;
  roomId: string;
  roomName: string;
  hasPassword: boolean;
}

interface FriendsPanelProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  onJoinRoom: (room: ServerRoomSummary) => void;
  onRequireLogin: () => void;
  onInspectPlayer: (player: InspectablePlayer) => void;
}

export function FriendsPanel({
  profile,
  isSignedIn,
  onJoinRoom,
  onRequireLogin,
  onInspectPlayer,
}: FriendsPanelProps) {
  const [friends, setFriends] = useState<FriendRecord[]>([]);
  const [onlineMap, setOnlineMap] = useState<Map<string, OnlineEntry>>(new Map());
  const [searchInput, setSearchInput] = useState('');
  const [searchResults, setSearchResults] = useState<PlayerProfile[]>([]);
  const [searching, setSearching] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadFriendsAndOnline = async () => {
    if (!isSignedIn) return;
    try {
      const [list, onlineRes] = await Promise.all([
        fetchFriends(profile.uid),
        fetch('/api/online-players')
          .then((r) => r.json())
          .catch(() => ({ players: [] })),
      ]);
      setFriends(list);
      const map = new Map<string, OnlineEntry>();
      if (Array.isArray(onlineRes.players)) {
        for (const p of onlineRes.players as OnlineEntry[]) {
          if (p.uid) map.set(p.uid, p);
        }
      }
      setOnlineMap(map);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudieron cargar los amigos.');
    }
  };

  useEffect(() => {
    loadFriendsAndOnline();
    if (!isSignedIn) return;
    const timer = window.setInterval(loadFriendsAndOnline, 8000);
    return () => clearInterval(timer);
  }, [isSignedIn, profile.uid]);

  if (!isSignedIn) {
    return (
      <div className="bg-[#121721] border border-white/10 rounded-xl p-10 text-center max-w-lg mx-auto space-y-4">
        <Users className="w-12 h-12 text-sky-400 mx-auto" />
        <h2 className="text-2xl font-display font-bold text-white">Lista de Amigos</h2>
        <p className="text-sm text-slate-400">
          Inicia sesión con Google para buscar jugadores por su nombre o UID numérico (ej: #1, #2), ver su rango competitivo y unirte a sus salas.
        </p>
        <button
          onClick={onRequireLogin}
          className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-sm"
        >
          Conectar Cuenta Google
        </button>
      </div>
    );
  }

  const handleSearch = async () => {
    if (!searchInput.trim()) return;
    setSearching(true);
    setHasSearched(true);
    setStatusMsg(null);
    try {
      const found = await searchPlayersByNameOrUid(searchInput);
      setSearchResults(found.filter((p) => p.uid !== profile.uid));
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al buscar jugadores.');
    } finally {
      setSearching(false);
    }
  };

  const handleAddFriend = async (target: PlayerProfile) => {
    setBusyUid(target.uid);
    setStatusMsg(null);
    try {
      await addFriendInDb(profile.uid, target);
      setStatusMsg(`${target.username} (UID #${formatNumericUid(target)}) añadido a tu lista de amigos.`);
      audioFX.playUiTick(1050);
      await loadFriendsAndOnline();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'No se pudo agregar al amigo.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRemoveFriend = async (friendUid: string, friendName: string) => {
    setBusyUid(friendUid);
    try {
      await removeFriendInDb(profile.uid, friendUid);
      setFriends((prev) => prev.filter((f) => f.uid !== friendUid));
      setStatusMsg(`${friendName} eliminado de tus amigos.`);
      audioFX.playUiTick(650);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Error al eliminar amigo.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleInspect = async (fallback: InspectablePlayer) => {
    const full = await fetchPlayerProfileByUid(fallback.uid);
    onInspectPlayer(full || fallback);
  };

  const handleJoinFriendRoom = async (roomId: string) => {
    try {
      const res = await fetch(`/api/servers/${encodeURIComponent(roomId)}`);
      const data = await res.json();
      if (data.server) {
        onJoinRoom(data.server);
      } else {
        setStatusMsg('La sala de tu amigo ya no está disponible.');
      }
    } catch {
      setStatusMsg('No se pudo conectar a la sala del amigo.');
    }
  };

  const friendUidSet = new Set(friends.map((f) => f.uid));

  return (
    <div className="space-y-6">
      {statusMsg && (
        <div className="p-3 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between">
          <span>{statusMsg}</span>
          <button onClick={() => setStatusMsg(null)} className="text-amber-300 font-bold px-2">
            OK
          </button>
        </div>
      )}

      {/* Search Players by Name or Numeric UID */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6 space-y-4">
        <div>
          <h2 className="text-xl font-display font-bold text-white flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-sky-400" /> Buscar y Agregar Amigos
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Tu UID numérico personal es <strong className="text-amber-400 font-mono">#{formatNumericUid(profile)}</strong>. Busca a tus amigos por nombre o por su número de UID (ej: 1, 2, 3...).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              placeholder="Escribe el nombre del operador o UID numérico (ej: 1, 2)..."
              className="w-full pl-9 pr-3 py-2.5 rounded-lg bg-[#0B0E14] border border-white/10 text-sm text-white outline-none focus:border-sky-400"
            />
          </div>
          <button
            disabled={searching || !searchInput.trim()}
            onClick={handleSearch}
            className="px-6 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-black font-display font-bold text-xs shrink-0"
          >
            {searching ? 'Buscando...' : 'Buscar Operador'}
          </button>
        </div>

        {hasSearched && (
          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-slate-300">
              Resultados ({searchResults.length})
            </div>
            {searchResults.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#0B0E14] border border-white/5 text-xs text-slate-400">
                No se encontraron jugadores con "{searchInput}". Verifica el nombre o el UID numérico.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {searchResults.map((p) => {
                  const r = getRankForMmr(p.mmr || 0);
                  const already = friendUidSet.has(p.uid);
                  return (
                    <div
                      key={p.uid}
                      className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <PlayerAvatar
                          avatarUrl={p.avatarUrl}
                          username={p.username}
                          isCreator={p.role === 'creator'}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate flex items-center gap-1.5">
                            {p.clanTag && <TagBadge tag={p.clanTag} compact />}
                            <span className="truncate">{p.username}</span>
                            {p.role === 'creator' && <CreatorBadge compact />}
                          </div>
                          <div className="text-[11px] flex items-center gap-2 mt-0.5">
                            <span className="font-mono text-amber-400 font-bold">UID #{formatNumericUid(p)}</span>
                            <span style={{ color: r.color }}>{r.name}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => handleInspect(p)}
                          className="p-1.5 rounded bg-white/5 hover:bg-white/15 text-slate-300"
                          title="Ver perfil y rango"
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </button>
                        <button
                          disabled={already || busyUid === p.uid}
                          onClick={() => handleAddFriend(p)}
                          className={`px-3 py-1.5 rounded text-xs font-bold ${
                            already
                              ? 'bg-emerald-500/20 text-emerald-300 cursor-default'
                              : 'bg-sky-500 hover:bg-sky-400 text-black'
                          }`}
                        >
                          {already ? 'Amigo' : 'Agregar'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* My Friends List */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-amber-400" /> Mis Amigos ({friends.length})
          </h3>
          <button
            onClick={loadFriendsAndOnline}
            className="text-xs text-sky-400 hover:text-sky-300 font-semibold"
          >
            Actualizar estado
          </button>
        </div>

        {friends.length === 0 ? (
          <div className="p-8 rounded-lg bg-[#0B0E14] border border-white/5 text-center text-xs text-slate-400">
            Tu lista de amigos está vacía. Busca a tus compañeros arriba por nombre o UID numérico (#1, #2...).
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {friends.map((f) => {
              const r = getRankForMmr(f.mmr || 0);
              const online = onlineMap.get(f.uid);
              return (
                <div
                  key={f.uid}
                  className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/10 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <PlayerAvatar
                      avatarUrl={f.avatarUrl}
                      username={f.username}
                      isCreator={f.role === 'creator'}
                      size="md"
                    />
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-bold text-white truncate flex items-center gap-1.5">
                        {f.clanTag && <TagBadge tag={f.clanTag} compact />}
                        <span className="truncate">{f.username}</span>
                        {f.role === 'creator' && <CreatorBadge compact />}
                      </div>
                      <div className="text-[11px] flex flex-wrap items-center gap-2">
                        <span className="font-mono text-amber-400 font-bold">
                          UID #{formatNumericUid(f)}
                        </span>
                        <span className="font-semibold flex items-center gap-1" style={{ color: r.color }}>
                          <Trophy className="w-3 h-3" /> {r.name} ({f.mmr} MMR)
                        </span>
                      </div>
                      {online ? (
                        <div className="text-[10px] text-emerald-400 font-semibold truncate">
                          En línea · {online.roomName}
                        </div>
                      ) : (
                        <div className="text-[10px] text-slate-500">Desconectado de sala</div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {online && (
                      <button
                        onClick={() => handleJoinFriendRoom(online.roomId)}
                        className="px-2.5 py-1.5 rounded bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold flex items-center gap-1"
                        title={`Unirse a ${online.roomName}`}
                      >
                        <Play className="w-3 h-3" /> Unirse
                      </button>
                    )}
                    <button
                      onClick={() => handleInspect(f)}
                      className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-white text-xs font-semibold flex items-center gap-1"
                      title="Ver perfil completo"
                    >
                      <Eye className="w-3.5 h-3.5" /> Perfil
                    </button>
                    <button
                      disabled={busyUid === f.uid}
                      onClick={() => handleRemoveFriend(f.uid, f.username)}
                      className="p-1.5 rounded bg-red-500/15 hover:bg-red-500/30 text-red-300"
                      title="Eliminar amigo"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
