import { useEffect, useState } from 'react';
import { Award, CheckCircle2, Gift, Trophy, Target } from 'lucide-react';
import {
  DAILY_MISSIONS,
  RANKS,
  SKINS,
  WEAPONS,
  getNextRank,
  getRankForMmr,
  type DailyMissionDef,
  type RankTier,
} from '../shared/gameData';
import {
  fetchLeaderboard,
  fetchMyMatches,
  type MatchRecordDoc,
  type PlayerProfile,
} from '../client/firebaseService';
import { audioFX } from '../client/audio';
import { CreatorBadge, PlayerAvatar } from './PlayerAvatar';

interface RankedPanelProps {
  profile: PlayerProfile;
  isSignedIn: boolean;
  onClaimRankReward: (rank: RankTier) => void;
  onClaimMissionReward: (mission: DailyMissionDef) => void;
}

export function RankedPanel({
  profile,
  isSignedIn,
  onClaimRankReward,
  onClaimMissionReward,
}: RankedPanelProps) {
  const [leaderboard, setLeaderboard] = useState<PlayerProfile[]>([]);
  const [matches, setMatches] = useState<MatchRecordDoc[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!isSignedIn) return;
    let active = true;
    setLoading(true);
    Promise.all([fetchLeaderboard(), fetchMyMatches()])
      .then(([lb, mh]) => {
        if (!active) return;
        setLeaderboard(lb);
        setMatches(mh);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isSignedIn, profile.mmr]);

  const currentRank = getRankForMmr(profile.mmr);
  const nextRank = getNextRank(profile.mmr);
  const progressPct = nextRank
    ? Math.min(100, Math.max(5, Math.round(((profile.mmr - currentRank.minMmr) / (nextRank.minMmr - currentRank.minMmr)) * 100)))
    : 100;

  const kdRatio = profile.deaths > 0 ? (profile.kills / profile.deaths).toFixed(2) : profile.kills.toFixed(2);
  const weaponTop = Object.values(WEAPONS)
    .filter((weapon) => weapon.damage > 0 && ['Rifle', 'Subfusil', 'Escopeta', 'Pistola', 'Francotirador'].includes(weapon.category))
    .sort((a, b) => (b.damage * b.headshotMult) - (a.damage * a.headshotMult))
    .slice(0, 5);

  return (
    <div className="space-y-8">
      <div className="bg-[#121721] border border-white/10 rounded-xl p-5">
        <div className="flex items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-lg font-display font-bold text-white">Top de armas</h3>
            <p className="text-[11px] text-slate-400">Clasificación por daño máximo teórico de las estadísticas internas del juego.</p>
          </div>
          <Target className="w-5 h-5 text-amber-400" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {weaponTop.map((weapon, index) => (
            <div key={weapon.id} className="p-3 rounded-lg bg-[#0B0E14] border border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span className={`text-[10px] font-bold ${index === 0 ? 'text-amber-400' : 'text-slate-500'}`}>#{index + 1}</span>
                <span className="text-[9px] text-slate-500">{weapon.category}</span>
              </div>
              <div className="text-sm font-display font-bold text-white mt-2 truncate">{weapon.name}</div>
              <div className="text-xs text-slate-400 mt-1">Daño base: <span className="text-white font-semibold">{weapon.damage}</span></div>
              <div className="text-xs text-slate-400">Headshot: <span className="text-amber-300 font-semibold">{(weapon.damage * weapon.headshotMult).toFixed(0)}</span></div>
            </div>
          ))}
        </div>
      </div>

      {/* Current Rank & Season Progression */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-slate-400">Temporada Competitiva 2026</div>
              <h2 className="text-3xl font-display font-bold mt-1" style={{ color: currentRank.color }}>
                {currentRank.name}
              </h2>
              <div className="text-sm text-slate-300 mt-1 font-mono-num">
                {profile.mmr} MMR · {nextRank ? `Faltan ${nextRank.minMmr - profile.mmr} MMR para ${nextRank.name}` : 'Rango Máximo Alcanzado'}
              </div>
            </div>
            <div
              className="w-16 h-16 rounded-xl border-2 flex items-center justify-center shrink-0"
              style={{ borderColor: currentRank.color, backgroundColor: `${currentRank.color}18` }}
            >
              <Trophy className="w-8 h-8" style={{ color: currentRank.color }} />
            </div>
          </div>

          <div className="my-5">
            <div className="h-2.5 w-full rounded-full bg-[#0B0E14] overflow-hidden border border-white/10">
              <div
                className="h-full transition-all duration-500"
                style={{ width: `${progressPct}%`, backgroundColor: currentRank.color }}
              />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3 pt-4 border-t border-white/10 text-center">
            <div>
              <div className="text-xs text-slate-400">Victorias</div>
              <div className="text-lg font-display font-bold text-white font-mono-num">{profile.wins}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">K/D Ratio</div>
              <div className="text-lg font-display font-bold text-amber-400 font-mono-num">{kdRatio}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">Headshots</div>
              <div className="text-lg font-display font-bold text-white font-mono-num">{profile.headshots}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400">C4 Obj.</div>
              <div className="text-lg font-display font-bold text-sky-400 font-mono-num">
                {profile.plants + profile.defuses}
              </div>
            </div>
          </div>
        </div>

        {/* Daily Missions */}
        <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-display font-bold text-white flex items-center gap-2">
              <Target className="w-5 h-5 text-amber-400" /> Misiones Diarias
            </h3>
            <span className="text-xs text-slate-400">Recompensas instantáneas</span>
          </div>

          <div className="space-y-3">
            {DAILY_MISSIONS.map((m) => {
              const val = profile.dailyMissions[m.statKey] || 0;
              const done = val >= m.target;
              const claimed = profile.dailyMissions.claimed.includes(m.id);
              return (
                <div key={m.id} className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-white truncate">{m.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono-num mt-0.5">
                      {Math.min(val, m.target)}/{m.target} · +{m.rewardCoins} Coins · +{m.rewardXp} XP
                    </div>
                  </div>
                  {claimed ? (
                    <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1 shrink-0">
                      <CheckCircle2 className="w-4 h-4" /> Reclamado
                    </span>
                  ) : (
                    <button
                      disabled={!done}
                      onClick={() => {
                        onClaimMissionReward(m);
                        audioFX.playUiTick(1050);
                      }}
                      className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-black text-xs font-bold shrink-0"
                    >
                      Reclamar
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Rank Rewards Ladder */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xl font-display font-bold text-white flex items-center gap-2">
              <Gift className="w-5 h-5 text-amber-400" /> Camino de Rangos y Recompensas
            </h3>
            <p className="text-xs text-slate-400">Sube de MMR en partidas Competitivas 5v5 para desbloquear skins exclusivas y CuboCoins.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {RANKS.map((rank) => {
            const unlocked = profile.mmr >= rank.minMmr;
            const claimed = profile.claimedRewards.includes(rank.id);
            const rewardSkin = rank.rewardSkinId ? SKINS.find((s) => s.id === rank.rewardSkinId) : null;

            return (
              <div
                key={rank.id}
                className={`p-3.5 rounded-lg border flex flex-col justify-between gap-3 ${
                  unlocked ? 'bg-[#0B0E14] border-amber-500/40' : 'bg-[#0B0E14]/50 border-white/5 opacity-70'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-display font-bold" style={{ color: rank.color }}>
                      {rank.name}
                    </span>
                    <span className="text-[11px] font-mono-num text-slate-400">{rank.minMmr}+</span>
                  </div>
                  <div className="text-xs text-amber-400 font-mono-num mt-1">+{rank.rewardCoins} CuboCoins</div>
                  {rewardSkin && (
                    <div className="text-[11px] text-sky-400 mt-0.5 truncate">
                      Skin: {WEAPONS[rewardSkin.weaponId].name.split(' ')[0]} | {rewardSkin.name}
                    </div>
                  )}
                </div>

                {claimed ? (
                  <div className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Recompensa obtenida
                  </div>
                ) : (
                  <button
                    disabled={!unlocked}
                    onClick={() => {
                      onClaimRankReward(rank);
                      audioFX.playUiTick(1100);
                    }}
                    className="w-full py-1.5 rounded bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-black text-xs font-bold"
                  >
                    {unlocked ? 'Reclamar' : 'Bloqueado'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Global Leaderboard & Match History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-6">
          <h3 className="text-lg font-display font-bold text-white mb-4 flex items-center gap-2">
            <Award className="w-5 h-5 text-amber-400" /> Clasificación Global Top 20
          </h3>
          {!isSignedIn ? (
            <p className="text-sm text-slate-400">
              Inicia sesión con Google en el encabezado para guardar tu MMR y aparecer en la clasificación global.
            </p>
          ) : loading ? (
            <p className="text-sm text-slate-400">Cargando clasificación...</p>
          ) : (
            <div className="space-y-2">
              {leaderboard.map((p, i) => {
                const r = getRankForMmr(p.mmr);
                return (
                  <div
                    key={p.uid}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg text-xs ${
                      p.uid === profile.uid ? 'bg-amber-500/15 border border-amber-500/50' : 'bg-[#0B0E14] border border-white/5'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-num text-slate-400 w-5 shrink-0">#{i + 1}</span>
                      <PlayerAvatar
                        avatarUrl={p.avatarUrl}
                        username={p.username}
                        isCreator={p.role === 'creator'}
                        size="xs"
                      />
                      <span className="font-semibold text-white truncate">
                        {p.clanTag ? `[${p.clanTag}] ` : ''}
                        {p.username}
                      </span>
                      {p.role === 'creator' && <CreatorBadge compact />}
                      <span className="shrink-0" style={{ color: r.color }}>{r.name}</span>
                    </div>
                    <div className="flex items-center gap-4 font-mono-num">
                      <span className="text-slate-400">{p.wins}V</span>
                      <span className="text-amber-400 font-bold">{p.mmr} MMR</span>
                    </div>
                  </div>
                );
              })}
              {leaderboard.length === 0 && <p className="text-sm text-slate-400">Aún no hay jugadores registrados.</p>}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-6">
          <h3 className="text-lg font-display font-bold text-white mb-4">Historial Reciente</h3>
          {!isSignedIn ? (
            <p className="text-sm text-slate-400">Conecta tu cuenta para guardar el historial de tus partidas.</p>
          ) : matches.length === 0 ? (
            <p className="text-sm text-slate-400">Completa una partida para registrar tu historial.</p>
          ) : (
            <div className="space-y-2">
              {matches.map((m) => (
                <div key={m.id} className="px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between text-xs">
                  <div>
                    <div className={`font-bold ${m.won ? 'text-emerald-400' : 'text-red-400'}`}>
                      {m.won ? 'VICTORIA' : 'DERROTA'} · {m.map}
                    </div>
                    <div className="text-slate-400">{m.mode.toUpperCase()}</div>
                  </div>
                  <div className="text-right font-mono-num">
                    <div className="text-white">
                      {m.kills}/{m.deaths} ({m.headshots} HS)
                    </div>
                    <div className={m.mmrDelta >= 0 ? 'text-emerald-400' : 'text-red-400'}>
                      {m.mmrDelta >= 0 ? `+${m.mmrDelta}` : m.mmrDelta} MMR
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
