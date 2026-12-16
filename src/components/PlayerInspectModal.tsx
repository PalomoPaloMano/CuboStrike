import { Shield, Trophy, UserPlus, Check, X, Sparkles, Crosshair } from 'lucide-react';
import {
  getCharacterById,
  getPlayerLevel,
  getRankForMmr,
} from '../shared/gameData';
import { formatNumericUid, type PlayerProfile } from '../client/firebaseService';
import { CreatorBadge, PlayerAvatar, TagBadge } from './PlayerAvatar';

export interface InspectablePlayer {
  uid: string;
  numericUid?: number;
  username: string;
  mmr: number;
  xp?: number;
  coins?: number;
  wins?: number;
  losses?: number;
  kills?: number;
  deaths?: number;
  headshots?: number;
  plants?: number;
  defuses?: number;
  clanTag?: string;
  avatarUrl?: string;
  selectedCharacter?: string;
  role?: 'player' | 'creator';
}

interface PlayerInspectModalProps {
  player: InspectablePlayer | null;
  myUid?: string;
  isFriend?: boolean;
  onAddFriend?: (player: InspectablePlayer) => void;
  onClose: () => void;
}

export function PlayerInspectModal({
  player,
  myUid,
  isFriend,
  onAddFriend,
  onClose,
}: PlayerInspectModalProps) {
  if (!player) return null;

  const rank = getRankForMmr(player.mmr || 0);
  const lvl = getPlayerLevel(player.xp || 0);
  const charDef = getCharacterById(player.selectedCharacter);
  const kills = player.kills ?? 0;
  const deaths = player.deaths ?? 0;
  const kd = deaths > 0 ? (kills / deaths).toFixed(2) : kills.toFixed(2);
  const wins = player.wins ?? 0;
  const headshots = player.headshots ?? 0;
  const isSelf = myUid === player.uid;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-[#121721] border border-amber-500/40 rounded-xl p-6 space-y-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <PlayerAvatar
              avatarUrl={player.avatarUrl}
              username={player.username}
              isCreator={player.role === 'creator'}
              size="lg"
            />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {player.clanTag && <TagBadge tag={player.clanTag} compact />}
                <h3 className="text-xl font-display font-bold text-white truncate">
                  {player.username}
                </h3>
                {player.role === 'creator' && <CreatorBadge compact />}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2 py-0.5 rounded bg-[#0B0E14] border border-white/10 text-amber-400 font-mono font-bold">
                  UID #{formatNumericUid(player)}
                </span>
                <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-300 font-semibold">
                  Nivel {lvl.level}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-[#0B0E14] border border-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Competitive Rank Showcase */}
        <div
          className="p-3.5 rounded-xl border flex items-center justify-between gap-3"
          style={{
            borderColor: `${rank.color}66`,
            backgroundColor: `${rank.color}14`,
          }}
        >
          <div>
            <div className="text-[11px] text-slate-300">Rango Competitivo</div>
            <div className="text-lg font-display font-bold" style={{ color: rank.color }}>
              {rank.name}
            </div>
          </div>
          <div className="text-right">
            <div className="text-sm font-mono-num font-bold text-white">{player.mmr} MMR</div>
            <Trophy className="w-4 h-4 ml-auto mt-0.5" style={{ color: rank.color }} />
          </div>
        </div>

        {/* Equipped Character & Ability */}
        <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/10 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-slate-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Personaje Equipado
            </span>
            <span
              className="text-[10px] font-bold px-2 py-0.5 rounded"
              style={{ backgroundColor: `${charDef.color}22`, color: charDef.color }}
            >
              {charDef.abilityName}
            </span>
          </div>
          <div className="text-sm font-display font-bold text-white">{charDef.name}</div>
          <div className="text-[11px] text-slate-400">{charDef.abilityDesc}</div>
        </div>

        {/* Combat Stats */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/10">
            <div className="text-[10px] text-slate-400">Kills</div>
            <div className="text-sm font-bold text-white font-mono-num">{kills}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/10">
            <div className="text-[10px] text-slate-400">K/D</div>
            <div className="text-sm font-bold text-amber-400 font-mono-num">{kd}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/10">
            <div className="text-[10px] text-slate-400">Victorias</div>
            <div className="text-sm font-bold text-emerald-400 font-mono-num">{wins}</div>
          </div>
          <div className="p-2.5 rounded-lg bg-[#0B0E14] border border-white/10">
            <div className="text-[10px] text-slate-400">Headshots</div>
            <div className="text-sm font-bold text-red-400 font-mono-num">{headshots}</div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
          {!isSelf && onAddFriend && (
            isFriend ? (
              <span className="px-3.5 py-2 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Ya es tu amigo
              </span>
            ) : (
              <button
                onClick={() => onAddFriend(player)}
                className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-xs font-bold flex items-center gap-1.5"
              >
                <UserPlus className="w-3.5 h-3.5" /> Agregar Amigo
              </button>
            )
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold flex items-center gap-1"
          >
            <Crosshair className="w-3.5 h-3.5 hidden" />
            <Shield className="w-3.5 h-3.5 hidden" />
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
