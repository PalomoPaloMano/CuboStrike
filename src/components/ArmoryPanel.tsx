import { useState, useEffect } from 'react';
import { Check } from 'lucide-react';
import {
  RARITY_COLORS,
  SKINS,
  WEAPONS,
  type WeaponId,
  type WeaponSkin,
} from '../shared/gameData';
import { WeaponPreview3D } from './WeaponPreview3D';
import { audioFX } from '../client/audio';
import type { PlayerProfile } from '../client/firebaseService';

interface ArmoryPanelProps {
  profile: PlayerProfile;
  onEquipSkin: (weaponId: WeaponId, skinId: string) => void;
}

const WEAPON_TABS: WeaponId[] = [
  'gloves',
  'ak47',
  'm4a1',
  'aug',
  'sg553',
  'famas',
  'galil',
  'm249',
  'negev',
  'awp',
  'scar20',
  'scout',
  'nova',
  'xm1014',
  'mag7',
  'mp5',
  'mp7',
  'ump45',
  'bizon',
  'mac10',
  'p90',
  'vector',
  'deagle',
  'r8',
  'usp',
  'glock',
  'dualies',
  'cz75',
  'fiveseven',
  'knife',
  'butterfly',
  'm9bayonet',
  'talon',
  'stiletto',
];

export function ArmoryPanel({ profile, onEquipSkin }: ArmoryPanelProps) {
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('ak47');
  const [previewSkinId, setPreviewSkinId] = useState<string>(profile.equippedSkins['ak47'] || 'ak47_default');

  useEffect(() => {
    const equipped = profile.equippedSkins[selectedWeapon];
    if (equipped && SKINS.some((s) => s.id === equipped && s.weaponId === selectedWeapon)) {
      setPreviewSkinId((prev) =>
        SKINS.some((s) => s.id === prev && s.weaponId === selectedWeapon) ? prev : equipped
      );
    }
  }, [profile.equippedSkins, selectedWeapon]);

  const weaponSkins = SKINS.filter((s) => s.weaponId === selectedWeapon);
  const activePreviewSkin =
    SKINS.find((s) => s.id === previewSkinId && s.weaponId === selectedWeapon) || weaponSkins[0];
  const equippedId = profile.equippedSkins[selectedWeapon];

  const handleSelectWeapon = (wId: WeaponId) => {
    setSelectedWeapon(wId);
    setPreviewSkinId(profile.equippedSkins[wId] || `${wId}_default`);
    audioFX.playUiTick(780);
  };

  return (
    <div className="space-y-8">
      {/* Top Split: 3D Weapon Inspector + Owned Skin List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col justify-between min-h-[420px]">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">
                {WEAPONS[selectedWeapon].category} · Daño {WEAPONS[selectedWeapon].damage} · Inspección 360°
              </div>
              <h2 className="text-2xl font-display font-bold text-white mt-0.5">
                {WEAPONS[selectedWeapon].name} | {activePreviewSkin.name}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold" style={{ color: RARITY_COLORS[activePreviewSkin.rarity] }}>
                {activePreviewSkin.rarity}
              </div>
              <div className="text-xs text-slate-400 font-mono-num">
                {profile.ownedSkins.includes(activePreviewSkin.id) ? 'En tu Inventario' : 'Bloqueada (Adquiérela en Tienda)'}
              </div>
            </div>
          </div>

          <div className="flex-1 h-[280px] my-2">
            <WeaponPreview3D weaponId={selectedWeapon} skinId={activePreviewSkin.id} />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/10">
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span
                className="w-3.5 h-3.5 rounded-sm border border-white/20"
                style={{ backgroundColor: activePreviewSkin.primaryColor }}
              />
              <span
                className="w-3.5 h-3.5 rounded-sm border border-white/20"
                style={{ backgroundColor: activePreviewSkin.secondaryColor }}
              />
              <span
                className="w-3.5 h-3.5 rounded-sm border border-white/20"
                style={{ backgroundColor: activePreviewSkin.accentColor }}
              />
              <span className="ml-1">Acabado {activePreviewSkin.pattern}</span>
            </div>

            {profile.ownedSkins.includes(activePreviewSkin.id) ? (
              equippedId === activePreviewSkin.id ? (
                <span className="px-4 py-2 rounded-lg bg-emerald-500/15 text-emerald-400 text-xs font-bold flex items-center gap-1.5">
                  <Check className="w-4 h-4" /> Equipada
                </span>
              ) : (
                <button
                  onClick={() => {
                    onEquipSkin(selectedWeapon, activePreviewSkin.id);
                    audioFX.playUiTick(960);
                  }}
                  className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold transition-colors whitespace-nowrap"
                >
                  Equipar Skin
                </button>
              )
            ) : (
              <span className="text-xs text-slate-500 font-semibold">
                Disponible en la pestaña Tienda
              </span>
            )}
          </div>
        </div>

        {/* Weapon & Skin Selector */}
        <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col">
          <div className="flex flex-wrap gap-1.5 mb-4 pb-3 border-b border-white/10">
            {WEAPON_TABS.map((wId) => (
              <button
                key={wId}
                onClick={() => handleSelectWeapon(wId)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                  selectedWeapon === wId
                    ? 'bg-amber-500 text-black'
                    : 'bg-[#0B0E14] text-slate-300 hover:text-white border border-white/10'
                }`}
              >
                {WEAPONS[wId].name.split(' ')[0]}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-[340px] pr-1">
            {weaponSkins.map((skin) => {
              const owned = profile.ownedSkins.includes(skin.id);
              const isEquipped = equippedId === skin.id;
              const isSelected = activePreviewSkin.id === skin.id;
              return (
                <button
                  key={skin.id}
                  onClick={() => setPreviewSkinId(skin.id)}
                  className={`w-full p-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    isSelected
                      ? 'bg-[#1A2130] border-amber-500/70'
                      : 'bg-[#0B0E14] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-md border border-white/15 shrink-0"
                      style={{
                        background: `linear-gradient(135deg, ${skin.primaryColor}, ${skin.secondaryColor}, ${skin.accentColor})`,
                      }}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate">{skin.name}</div>
                      <div className="text-xs flex items-center gap-1.5">
                        <span style={{ color: RARITY_COLORS[skin.rarity] }}>{skin.rarity}</span>
                        <span className="text-slate-500">·</span>
                        <span className={owned ? 'text-emerald-400' : 'text-slate-500'}>
                          {isEquipped ? 'Equipada' : owned ? 'En propiedad' : 'Bloqueada'}
                        </span>
                      </div>
                    </div>
                  </div>
                  {isEquipped && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
