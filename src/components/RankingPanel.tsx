import { useEffect, useMemo, useState } from 'react';
import {
  Crown,
  Medal,
  RefreshCw,
  Search,
  Shield,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import {
  RANKS,
  SKINS,
  getClanLevelInfo,
  getPlayerLevel,
  getRankForMmr,
} from '../shared/gameData';
import {
  fetchClans,
  fetchLeaderboard,
  formatNumericUid,
  isCreatorProfile,
  type ClanDoc,
  type PlayerProfile,
} from '../client/firebaseService';
import { audioFX } from '../client/audio';
import { CreatorBadge, PlayerAvatar, TagBadge } from './PlayerAvatar';
import type { InspectablePlayer } from './PlayerInspectModal';

interface RankingPanelProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  onRequireLogin: () => void;
  onInspectPlayer?: (player: InspectablePlayer) => void;
}

type SortKey = 'mmr' | 'kills' | 'wins' | 'kd' | 'headshots';
type RankingTab = 'players' | 'clans' | 'ranks';

function calcKd(p: Pick<PlayerProfile, 'kills' | 'deaths'>): number {
  return p.deaths > 0 ? p.kills / p.deaths : p.kills;
}

export function RankingPanel({
  profile,
  isSignedIn,
  onRequireLogin,
  onInspectPlayer,
}: RankingPanelProps) {
  const [subTab, setSubTab] = useState<RankingTab>('players');
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [clans, setClans] = useState<ClanDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [sortBy, setSortBy] = useState<SortKey>('mmr');
  const [searchQuery, setSearchQuery] = useState('');

  const loadRankings = async () => {
    if (!isSignedIn) return;
    setLoading(true);
    try {
      const [lb, cl] = await Promise.all([fetchLeaderboard(50), fetchClans()]);
      setPlayers(lb);
      setClans(cl);
    } catch {
      // Ignore network hiccup
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isSignedIn) {
      loadRankings();
    }
  }, [isSignedIn, profile.mmr]);

  const sortedPlayers = useMemo(() => {
    const list = [...players];
    list.sort((a, b) => {
      if (sortBy === 'kills') return b.kills - a.kills || b.mmr - a.mmr;
      if (sortBy === 'wins') return b.wins - a.wins || b.mmr - a.mmr;
      if (sortBy === 'headshots') return b.headshots - a.headshots || b.mmr - a.mmr;
      if (sortBy === 'kd') return calcKd(b) - calcKd(a) || b.kills - a.kills;
      return b.mmr - a.mmr || b.wins - a.wins;
    });
    return list;
  }, [players, sortBy]);

  const filteredPlayers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) return sortedPlayers;
    return sortedPlayers.filter((p) => {
      const numStr = formatNumericUid(p).toLowerCase();
      return (
        p.username.toLowerCase().includes(q) ||
        numStr === q ||
        (p.clanTag || '').toLowerCase().includes(q)
      );
    });
  }, [sortedPlayers, searchQuery]);

  const myGlobalPosition = useMemo(() => {
    const idx = sortedPlayers.findIndex((p) => p.uid === profile.uid);
    return idx >= 0 ? idx + 1 : null;
  }, [sortedPlayers, profile.uid]);

  const topThree = sortedPlayers.slice(0, 3);
  const myRank = getRankForMmr(profile.mmr);
  const myLvl = getPlayerLevel(profile.xp);

  const inspectPlayer = (p: PlayerProfile) => {
    onInspectPlayer?.({
      uid: p.uid,
      numericUid: p.numericUid,
      username: p.username,
      mmr: p.mmr,
      xp: p.xp,
      wins: p.wins,
      kills: p.kills,
      deaths: p.deaths,
      headshots: p.headshots,
      clanTag: p.clanTag,
      avatarUrl: p.avatarUrl,
      selectedCharacter: p.selectedCharacter,
      role: p.role,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Own Standing */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="text-xs uppercase tracking-[0.2em] text-amber-400 font-semibold">
            Clasificación Global · Temporada 2026
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-white text-balance">
            Ranking Mundial de Operadores y Clanes
          </h1>
          <p className="text-sm text-slate-400 max-w-2xl">
            Consulta el Top 50 mundial por Elo competitivo, eliminaciones, precisión y liderazgo de clanes a lo largo de 22 rangos oficiales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 border-t lg:border-t-0 lg:border-l border-white/10 pt-4 lg:pt-0 lg:pl-6 shrink-0">
          <div className="flex items-center gap-3">
            <PlayerAvatar
              avatarUrl={profile.avatarUrl}
              username={profile.username}
              isCreator={isCreatorProfile(profile)}
              size="md"
            />
            <div>
              <div className="text-xs text-slate-400">Tu Posición Global</div>
              <div className="text-2xl font-display font-bold font-mono-num text-white">
                {myGlobalPosition ? `#${myGlobalPosition}` : 'Top 50+'}
              </div>
              <div className="text-xs font-semibold" style={{ color: myRank.color }}>
                {myRank.name} · <span className="font-mono-num">{profile.mmr} MMR</span> · Nv.{myLvl.level}
              </div>
            </div>
          </div>

          {isSignedIn && (
            <button
              onClick={() => {
                audioFX.playUiTick(820);
                loadRankings();
              }}
              className="px-3.5 py-2 rounded-lg bg-[#0B0E14] border border-white/15 hover:border-amber-500/50 text-xs font-semibold text-slate-200 flex items-center gap-2 transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-amber-400' : ''}`} />
              Actualizar
            </button>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-3">
        <div className="flex items-center gap-2">
          {[
            { id: 'players' as RankingTab, label: 'Top 50 Jugadores', icon: Trophy },
            { id: 'clans' as RankingTab, label: 'Ranking de Clanes', icon: Shield },
            { id: 'ranks' as RankingTab, label: `22 Rangos Oficiales`, icon: Medal },
          ].map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setSubTab(item.id);
                  audioFX.playUiTick(780);
                }}
                className={`px-4 py-2 rounded-lg text-xs font-display font-bold flex items-center gap-2 transition-colors ${
                  active
                    ? 'bg-amber-500 text-black'
                    : 'bg-[#121721] text-slate-300 border border-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>

        {subTab === 'players' && isSignedIn && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar nombre, tag o #UID..."
                className="pl-8 pr-3 py-1.5 rounded-lg bg-[#121721] border border-white/10 text-xs text-white outline-none focus:border-amber-500/60 w-52"
              />
            </div>
            <div className="flex items-center bg-[#121721] border border-white/10 rounded-lg p-0.5 text-[11px]">
              {(
                [
                  { id: 'mmr', label: 'MMR' },
                  { id: 'kills', label: 'Kills' },
                  { id: 'wins', label: 'Victorias' },
                  { id: 'kd', label: 'K/D' },
                  { id: 'headshots', label: 'HS' },
                ] as { id: SortKey; label: string }[]
              ).map((s) => (
                <button
                  key={s.id}
                  onClick={() => {
                    setSortBy(s.id);
                    audioFX.playUiTick(740);
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition-colors ${
                    sortBy === s.id
                      ? 'bg-amber-500 text-black'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Sub-Tab 1: Top 50 Players */}
      {subTab === 'players' && (
        <>
          {!isSignedIn ? (
            <div className="bg-[#121721] border border-white/10 rounded-xl p-10 text-center space-y-4">
              <Trophy className="w-10 h-10 text-amber-400 mx-auto" />
              <div className="space-y-1">
                <h2 className="text-xl font-display font-bold text-white">
                  Conecta tu cuenta para ver el Ranking Mundial en vivo
                </h2>
                <p className="text-sm text-slate-400 max-w-md mx-auto">
                  Inicia sesión con Google para consultar el Top 50 mundial, guardar tu MMR competitivo y escalar desde Bronce I hasta Élite Global.
                </p>
              </div>
              <button
                onClick={onRequireLogin}
                className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs transition-colors"
              >
                Iniciar sesión con Google
              </button>
            </div>
          ) : loading && players.length === 0 ? (
            <div className="bg-[#121721] border border-white/10 rounded-xl p-10 text-center text-sm text-slate-400">
              Sincronizando clasificación global...
            </div>
          ) : (
            <div className="space-y-6">
              {/* Top 3 Podium */}
              {topThree.length > 0 && !searchQuery.trim() && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {topThree.map((p, idx) => {
                    const pRank = getRankForMmr(p.mmr);
                    const pLvl = getPlayerLevel(p.xp);
                    const accent =
                      idx === 0 ? '#F59E0B' : idx === 1 ? '#CBD5E1' : '#D97706';
                    return (
                      <button
                        key={p.uid}
                        type="button"
                        onClick={() => inspectPlayer(p)}
                        className="text-left bg-[#121721] border border-white/10 hover:border-amber-500/45 rounded-xl p-5 transition-colors space-y-4"
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="font-display font-bold text-xl font-mono-num flex items-center gap-1.5"
                            style={{ color: accent }}
                          >
                            {idx === 0 && <Crown className="w-5 h-5" />}
                            #{idx + 1}
                          </span>
                          <span className="text-xs font-mono-num text-slate-400">
                            UID #{formatNumericUid(p)}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 min-w-0">
                          <PlayerAvatar
                            avatarUrl={p.avatarUrl}
                            username={p.username}
                            isCreator={isCreatorProfile(p)}
                            size="md"
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              {p.clanTag && <TagBadge tag={p.clanTag} compact />}
                              <span className="font-display font-bold text-white truncate">
                                {p.username}
                              </span>
                              {isCreatorProfile(p) && <CreatorBadge compact />}
                            </div>
                            <div className="text-xs font-semibold mt-0.5" style={{ color: pRank.color }}>
                              {pRank.name} · Nv.{pLvl.level}
                            </div>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/10 text-xs font-mono-num">
                          <div>
                            <div className="text-slate-500">MMR</div>
                            <div className="font-bold text-amber-400">{p.mmr}</div>
                          </div>
                          <div>
                            <div className="text-slate-500">K/D</div>
                            <div className="font-bold text-white">{calcKd(p).toFixed(2)}</div>
                          </div>
                          <div>
                            <div className="text-slate-500">Victorias</div>
                            <div className="font-bold text-emerald-400">{p.wins}</div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Full Ranked Table */}
              <div className="bg-[#121721] border border-white/10 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-white/10 bg-[#0B0E14] text-[11px] uppercase tracking-wider text-slate-400">
                        <th className="py-3 px-4 w-16">#</th>
                        <th className="py-3 px-4">Operador</th>
                        <th className="py-3 px-4">Rango</th>
                        <th className="py-3 px-4 text-right">MMR</th>
                        <th className="py-3 px-4 text-right">Victorias</th>
                        <th className="py-3 px-4 text-right">Elim.</th>
                        <th className="py-3 px-4 text-right">K/D</th>
                        <th className="py-3 px-4 text-right">HS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/5 text-xs">
                      {filteredPlayers.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-8 text-center text-slate-400">
                            No se encontraron jugadores con ese criterio.
                          </td>
                        </tr>
                      ) : (
                        filteredPlayers.map((p) => {
                          const globalPos = sortedPlayers.findIndex((item) => item.uid === p.uid) + 1;
                          const pRank = getRankForMmr(p.mmr);
                          const pLvl = getPlayerLevel(p.xp);
                          const isMe = p.uid === profile.uid;
                          return (
                            <tr
                              key={p.uid}
                              onClick={() => inspectPlayer(p)}
                              className={`cursor-pointer transition-colors ${
                                isMe
                                  ? 'bg-amber-500/10 hover:bg-amber-500/15'
                                  : 'hover:bg-white/[0.03]'
                              }`}
                            >
                              <td className="py-3 px-4 font-mono-num font-bold text-slate-300">
                                <span
                                  className={
                                    globalPos === 1
                                      ? 'text-amber-400'
                                      : globalPos === 2
                                      ? 'text-slate-200'
                                      : globalPos === 3
                                      ? 'text-amber-600'
                                      : 'text-slate-400'
                                  }
                                >
                                  #{globalPos}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <PlayerAvatar
                                    avatarUrl={p.avatarUrl}
                                    username={p.username}
                                    isCreator={isCreatorProfile(p)}
                                    size="sm"
                                  />
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      {p.clanTag && <TagBadge tag={p.clanTag} compact />}
                                      <span className="font-semibold text-white truncate max-w-[160px]">
                                        {p.username}
                                      </span>
                                      {isCreatorProfile(p) && <CreatorBadge compact />}
                                      {isMe && (
                                        <span className="text-[10px] font-bold text-amber-400">
                                          (Tú)
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-mono-num text-slate-500">
                                      UID #{formatNumericUid(p)} · Nv.{pLvl.level}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-semibold whitespace-nowrap" style={{ color: pRank.color }}>
                                {pRank.name}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num font-bold text-amber-400">
                                {p.mmr}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num text-emerald-400">
                                {p.wins}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num text-slate-200">
                                {p.kills}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num text-slate-200">
                                {calcKd(p).toFixed(2)}
                              </td>
                              <td className="py-3 px-4 text-right font-mono-num text-sky-300">
                                {p.headshots}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Sub-Tab 2: Clans Ranking */}
      {subTab === 'clans' && (
        <div className="bg-[#121721] border border-white/10 rounded-xl overflow-hidden">
          {!isSignedIn ? (
            <div className="p-10 text-center space-y-4">
              <Shield className="w-10 h-10 text-sky-400 mx-auto" />
              <h2 className="text-lg font-display font-bold text-white">
                Inicia sesión para ver el Ranking de Clanes
              </h2>
              <button
                onClick={onRequireLogin}
                className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black font-display font-bold text-xs"
              >
                Iniciar sesión con Google
              </button>
            </div>
          ) : clans.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No hay clanes registrados en la clasificación todavía.
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {clans.map((c, idx) => {
                const lvl = getClanLevelInfo(c.xp || 0);
                const isMyClan = profile.clanId === c.id;
                return (
                  <div
                    key={c.id}
                    className={`p-4 flex flex-wrap items-center justify-between gap-4 ${
                      isMyClan ? 'bg-amber-500/10' : ''
                    }`}
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <div className="w-9 text-center font-mono-num font-bold text-sm text-amber-400">
                        #{idx + 1}
                      </div>
                      <div
                        className="w-10 h-10 rounded-lg border flex items-center justify-center font-display font-bold text-base shrink-0"
                        style={{
                          borderColor: c.color || '#F59E0B',
                          color: c.color || '#F59E0B',
                          backgroundColor: `${c.color || '#F59E0B'}18`,
                        }}
                      >
                        {c.emblem || '◆'}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <TagBadge tag={c.tag} compact />
                          <span className="font-display font-bold text-white truncate">
                            {c.name}
                          </span>
                          {isMyClan && (
                            <span className="text-[11px] font-bold text-amber-400">(Tu Clan)</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-400 truncate max-w-md mt-0.5">
                          {c.description || 'Escuadrón competitivo de CuboStrike'}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-6 text-xs font-mono-num shrink-0">
                      <div>
                        <div className="text-slate-500">Nivel</div>
                        <div className="font-bold text-sky-300">Nv.{lvl.current.level}</div>
                      </div>
                      <div>
                        <div className="text-slate-500">Miembros</div>
                        <div className="font-bold text-white flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-slate-400" />
                          {c.memberCount}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-slate-500">MMR Total</div>
                        <div className="font-bold text-amber-400 text-sm">{c.totalMmr}</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Sub-Tab 3: 22-Rank Official Ladder */}
      {subTab === 'ranks' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {RANKS.map((r, idx) => {
            const unlocked = profile.mmr >= r.minMmr;
            const isCurrent = myRank.id === r.id;
            const skinReward = r.rewardSkinId
              ? SKINS.find((s) => s.id === r.rewardSkinId)
              : null;

            return (
              <div
                key={r.id}
                className={`rounded-xl p-4 border transition-colors ${
                  isCurrent
                    ? 'bg-[#171E2C] border-amber-500/70'
                    : unlocked
                    ? 'bg-[#121721] border-white/15'
                    : 'bg-[#0B0E14] border-white/5 opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono-num text-xs text-slate-500 w-6">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <Target className="w-4 h-4 shrink-0" style={{ color: r.color }} />
                    <span className="font-display font-bold text-sm truncate" style={{ color: r.color }}>
                      {r.name}
                    </span>
                  </div>
                  <span className="font-mono-num text-xs font-bold text-slate-300 shrink-0">
                    {r.minMmr} MMR
                  </span>
                </div>

                <div className="mt-3 pt-2.5 border-t border-white/5 flex items-center justify-between text-[11px]">
                  <span className="text-amber-400 font-mono-num font-semibold">
                    +{r.rewardCoins.toLocaleString()} CuboCoins
                    {skinReward ? ` · ${skinReward.name}` : ''}
                  </span>
                  <span className={isCurrent ? 'text-amber-400 font-bold' : unlocked ? 'text-emerald-400' : 'text-slate-500'}>
                    {isCurrent ? 'Rango Actual' : unlocked ? 'Desbloqueado' : 'Bloqueado'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
