import { Crown } from 'lucide-react';
import { AVATAR_PRESETS } from '../shared/gameData';

interface PlayerAvatarProps {
  avatarUrl?: string;
  username: string;
  isCreator?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
}

const SIZE_MAP = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-8 h-8 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function PlayerAvatar({
  avatarUrl,
  username,
  isCreator,
  size = 'sm',
}: PlayerAvatarProps) {
  const sizeClass = SIZE_MAP[size];
  const preset = AVATAR_PRESETS.find((p) => p.id === avatarUrl);
  const isImage = Boolean(avatarUrl && (avatarUrl.startsWith('http') || avatarUrl.startsWith('data:image/')));

  return (
    <div
      className={`relative rounded-lg overflow-hidden shrink-0 flex items-center justify-center border ${
        isCreator ? 'border-amber-400 ring-1 ring-amber-400/50' : 'border-white/15'
      } ${sizeClass}`}
      style={{ backgroundColor: preset?.bg || '#1E293B' }}
    >
      {isImage ? (
        <img
          src={avatarUrl}
          alt={username}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      ) : preset ? (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <rect width="64" height="64" fill={preset.bg} />
          {/* Voxel Operator Silhouette */}
          <rect x="14" y="12" width="36" height="34" rx="5" fill={preset.accent} opacity="0.25" />
          <rect x="16" y="14" width="32" height="16" rx="3" fill={preset.accent} />
          <rect x="18" y="25" width="28" height="10" rx="2" fill={preset.visor} />
          <rect x="20" y="36" width="24" height="16" rx="2" fill="#0F172A" />
          <text
            x="32"
            y="47"
            textAnchor="middle"
            fill={preset.visor}
            fontSize="9"
            fontWeight="bold"
            fontFamily="monospace"
          >
            {preset.tag}
          </text>
        </svg>
      ) : (
        <span className="font-display font-bold text-white uppercase">
          {(username || 'O').slice(0, 2)}
        </span>
      )}
    </div>
  );
}

export function CreatorBadge({ compact = false }: { compact?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded border border-amber-400/60 bg-gradient-to-r from-amber-500/25 to-yellow-500/20 text-amber-300 font-display font-bold uppercase tracking-wider shrink-0 ${
        compact ? 'px-1.5 py-0.5 text-[9px]' : 'px-2 py-0.5 text-[10px]'
      }`}
      title="Creador Oficial de CuboStrike"
    >
      <Crown className={compact ? 'w-2.5 h-2.5 text-amber-400' : 'w-3 h-3 text-amber-400'} />
      <span>Creator</span>
    </span>
  );
}
