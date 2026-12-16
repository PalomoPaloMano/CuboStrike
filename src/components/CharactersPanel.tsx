import { Check, Heart, Lock, Shield, Sparkles, Trophy, VolumeX, Zap, RotateCw } from 'lucide-react';
import {
  CHARACTERS,
  getCharacterById,
  getPlayerLevel,
  getRankForMmr,
  isCharacterUnlocked,
  type CharacterDef,
} from '../shared/gameData';
import { isCreatorProfile, type PlayerProfile } from '../client/firebaseService';
import { audioFX } from '../client/audio';

interface CharactersPanelProps {
  profile: PlayerProfile;
  onSelectCharacter: (characterId: string) => Promise<void> | void;
}

export function CharactersPanel({ profile, onSelectCharacter }: CharactersPanelProps) {
  const isCreator = isCreatorProfile(profile);
  const lvlInfo = getPlayerLevel(profile.xp);
  const rank = getRankForMmr(profile.mmr);
  const activeChar = getCharacterById(profile.selectedCharacter);

  const renderPerkChips = (c: CharacterDef) => {
    const chips: Array<{ label: string; icon: typeof Heart; cls: string }> = [];
    if (c.hpBonus > 0) {
      chips.push({ label: `+${c.hpBonus} HP Máx`, icon: Heart, cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' });
    }
    if (c.armorBonus > 0) {
      chips.push({ label: `+${c.armorBonus} Chaleco`, icon: Shield, cls: 'bg-sky-500/15 text-sky-300 border-sky-500/30' });
    }
    if (c.speedMult > 1) {
      chips.push({
        label: `+${Math.round((c.speedMult - 1) * 100)}% Velocidad`,
        icon: Zap,
        cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      });
    }
    if (c.killHeal > 0) {
      chips.push({
        label: `+${c.killHeal} HP / Kill`,
        icon: Heart,
        cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
      });
    }
    if (c.reloadMult < 1) {
      chips.push({
        label: `Recarga -${Math.round((1 - c.reloadMult) * 100)}%`,
        icon: RotateCw,
        cls: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
      });
    }
    if (c.silentSteps) {
      chips.push({
        label: 'Pasos Silenciosos',
        icon: VolumeX,
        cls: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
      });
    }
    if (chips.length === 0) {
      chips.push({
        label: 'Stats Equilibrados',
        icon: Sparkles,
        cls: 'bg-slate-700/40 text-slate-300 border-white/10',
      });
    }
    return chips;
  };

  return (
    <div className="space-y-6">
      {/* Level & Active Character Banner */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 flex-1">
          <div className="text-xs text-amber-400 font-semibold flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" /> Especialistas de Combate CuboStrike
          </div>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-white">
            Personajes y Habilidades Únicas
          </h2>
          <p className="text-xs sm:text-sm text-slate-400 max-w-2xl">
            Desbloquea operadores subiendo de <strong className="text-white">Nivel (XP)</strong> o escalando en{' '}
            <strong className="text-amber-400">Competitivo (MMR)</strong>. Cada personaje aplica su habilidad automáticamente en partida.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 shrink-0 lg:w-[460px]">
          <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Tu Nivel</span>
              <span className="font-mono-num font-bold text-sky-400">Nivel {lvlInfo.level}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-all"
                style={{ width: `${lvlInfo.progressPct}%` }}
              />
            </div>
            <div className="text-[10px] text-slate-400 font-mono-num">
              {lvlInfo.currentXp.toLocaleString()} / {lvlInfo.nextLevelXp.toLocaleString()} XP
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#0B0E14] border border-amber-500/30 space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Equipado</span>
              <span className="font-bold flex items-center gap-1" style={{ color: rank.color }}>
                <Trophy className="w-3 h-3" /> {rank.name}
              </span>
            </div>
            <div className="text-sm font-display font-bold text-white truncate">{activeChar.name}</div>
            <div className="text-[11px] text-amber-300 truncate">{activeChar.abilityName}</div>
          </div>
        </div>
      </div>

      {/* Characters Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {CHARACTERS.map((char) => {
          const unlocked = isCharacterUnlocked(char, profile.xp, profile.mmr, isCreator);
          const equipped = activeChar.id === char.id;
          const chips = renderPerkChips(char);
          const unlockRank = char.unlockMmr !== undefined ? getRankForMmr(char.unlockMmr) : null;

          return (
            <div
              key={char.id}
              className={`rounded-xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                equipped
                  ? 'bg-gradient-to-br from-[#191610] to-[#121721] border-amber-500 ring-1 ring-amber-500/50 shadow-[0_8px_30px_rgba(245,158,11,0.12)]'
                  : unlocked
                  ? 'bg-[#121721] border-white/10 hover:border-white/25'
                  : 'bg-[#121721]/60 border-white/5 opacity-80'
              }`}
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center font-display font-black text-xs text-black shrink-0 border border-white/20 shadow-lg"
                      style={{ backgroundColor: char.color }}
                    >
                      {char.badge}
                    </div>
                    <div>
                      <h3 className="text-base font-display font-bold text-white">{char.name}</h3>
                      <div className="text-xs font-semibold" style={{ color: char.color }}>
                        {char.abilityName}
                      </div>
                    </div>
                  </div>
                  {equipped ? (
                    <span className="px-2 py-0.5 rounded bg-amber-500 text-black text-[10px] font-bold flex items-center gap-1 shrink-0">
                      <Check className="w-3 h-3" /> Activo
                    </span>
                  ) : !unlocked ? (
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-400 text-[10px] font-bold flex items-center gap-1 shrink-0">
                      <Lock className="w-3 h-3" /> Bloqueado
                    </span>
                  ) : null}
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">{char.abilityDesc}</p>

                <div className="flex flex-wrap gap-1.5">
                  {chips.map((ch) => {
                    const Icon = ch.icon;
                    return (
                      <span
                        key={ch.label}
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold flex items-center gap-1 ${ch.cls}`}
                      >
                        <Icon className="w-3 h-3" />
                        {ch.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              <div className="pt-3 border-t border-white/10 space-y-2.5">
                <div className="text-[11px] text-slate-400 flex items-center justify-between">
                  <span>Requisito de desbloqueo:</span>
                  <span className="text-slate-200 font-semibold">
                    Nivel {char.unlockLevel}
                    {unlockRank ? ` o ${unlockRank.name} (${char.unlockMmr} MMR)` : ''}
                  </span>
                </div>

                <button
                  disabled={!unlocked || equipped}
                  onClick={() => {
                    onSelectCharacter(char.id);
                    audioFX.playUiTick(1020);
                  }}
                  className={`w-full py-2 rounded-lg text-xs font-bold transition-all ${
                    equipped
                      ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 cursor-default'
                      : unlocked
                      ? 'bg-amber-500 hover:bg-amber-400 text-black'
                      : 'bg-slate-800/80 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {equipped
                    ? 'Personaje Equipado'
                    : unlocked
                    ? 'Equipar Personaje'
                    : `Sube a Nivel ${char.unlockLevel} o ${char.unlockMmr} MMR`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
