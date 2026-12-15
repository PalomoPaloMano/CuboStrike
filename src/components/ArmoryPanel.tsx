import { useState } from 'react';
import { Check, Shield, Sparkles } from 'lucide-react';
import {
  RARITY_COLORS,
  SKINS,
  WEAPONS,
  type WeaponId,
} from '../shared/gameData';
import type { PlayerProfile } from '../client/firebaseService';
import { WeaponPreview3D } from './WeaponPreview3D';

interface ArmoryPanelProps {
  profile: PlayerProfile;
  onEquipSkin: (weaponId: WeaponId, skinId: string) => void;
}

const EQUIP_WEAPONS: WeaponId[] = [
  'gloves', 'ak47', 'm4a1', 'aug', 'sg553', 'famas', 'galil', 'm249', 'negev',
  'awp', 'scar20', 'scout', 'nova', 'xm1014', 'mp5', 'mp7', 'ump45', 'bizon',
  'mac10', 'p90', 'deagle', 'usp', 'glock', 'dualies', 'cz75', 'fiveseven',
  'knife', 'butterfly', 'm9bayonet', 'talon',
];

export function ArmoryPanel({ profile, onEquipSkin }: ArmoryPanelProps) {
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('ak47');
  const ownedForWeapon = SKINS.filter(
    (skin) => skin.weaponId === selectedWeapon && profile.ownedSkins.includes(skin.id)
  );
  const equippedId = profile.equippedSkins[selectedWeapon] || `${selectedWeapon}_default`;
  const equippedSkin =
    SKINS.find((skin) => skin.id === equippedId && skin.weaponId === selectedWeapon) ||
    ownedForWeapon[0] ||
    SKINS.find((skin) => skin.weaponId === selectedWeapon)!;

  return (
    <div className="space-y-6">
      <div className="bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.18em] text-sky-400 font-bold">Loadout</div>
          <h2 className="text-2xl font-display font-bold text-white mt-1">Equipamiento</h2>
          <p className="text-xs text-slate-400 mt-1">Aquí solo aparecen cosméticos que ya tienes. Visita la Tienda para conseguir más.</p>
        </div>
        <div className="px-3 py-2 rounded-lg bg-[#0B0E14] border border-white/10 text-xs text-slate-300">
          <span className="text-amber-400 font-bold">{profile.ownedSkins.length}</span> cosméticos desbloqueados
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-3 bg-[#121721] border border-white/10 rounded-xl p-4">
          <h3 className="text-xs font-display font-bold text-white mb-3">Armas y guantes</h3>
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 max-h-[560px] overflow-y-auto pr-1">
            {EQUIP_WEAPONS.map((weaponId) => (
              <button key={weaponId} onClick={() => setSelectedWeapon(weaponId)}
                className={`px-3 py-2 rounded-lg text-left text-xs font-semibold flex items-center justify-between gap-2 ${selectedWeapon === weaponId ? 'bg-amber-500 text-black' : 'bg-[#0B0E14] border border-white/5 text-slate-300 hover:text-white'}`}>
                <span className="truncate">{WEAPONS[weaponId].name}</span>
                <span className={`text-[10px] ${selectedWeapon === weaponId ? 'text-black/70' : 'text-slate-500'}`}>
                  {SKINS.filter((skin) => skin.weaponId === weaponId && profile.ownedSkins.includes(skin.id)).length}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col min-h-[420px]">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs text-slate-400">{WEAPONS[selectedWeapon].category}</div>
              <h3 className="text-xl font-display font-bold text-white">{WEAPONS[selectedWeapon].name}</h3>
              <div className="text-xs mt-1" style={{ color: RARITY_COLORS[equippedSkin.rarity] }}>{equippedSkin.rarity} · {equippedSkin.name}</div>
            </div>
            <Shield className="w-5 h-5 text-amber-400" />
          </div>
          <div className="flex-1 min-h-[270px] mt-3">
            <WeaponPreview3D weaponId={selectedWeapon} skinId={equippedSkin.id} />
          </div>
          <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
            <div className="flex gap-1.5">
              {[equippedSkin.primaryColor, equippedSkin.secondaryColor, equippedSkin.accentColor].map((c, i) => (
                <span key={i} className="w-4 h-4 rounded border border-white/20" style={{ backgroundColor: c }} />
              ))}
              <span className="text-[10px] text-slate-500 ml-1">{equippedSkin.pattern}</span>
            </div>
            <span className="text-[11px] text-emerald-400 font-bold flex items-center gap-1"><Check className="w-3.5 h-3.5" /> Equipada</span>
          </div>
        </div>

        <div className="lg:col-span-4 bg-[#121721] border border-white/10 rounded-xl p-4">
          <h3 className="text-sm font-display font-bold text-white mb-3">Cosméticos disponibles</h3>
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {ownedForWeapon.map((skin) => {
              const equipped = skin.id === equippedId;
              return (
                <div key={skin.id} className="p-3 rounded-lg bg-[#0B0E14] border border-white/10 flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-3">
                      <span className="w-9 h-9 rounded-md border border-white/15 shrink-0"
                        style={{ background: `linear-gradient(135deg, ${skin.primaryColor}, ${skin.secondaryColor}, ${skin.accentColor})` }} />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-white truncate">{skin.name}</span>
                        <span className="block text-[10px]" style={{ color: RARITY_COLORS[skin.rarity] }}>{skin.rarity}</span>
                      </span>
                    </div>
                  </div>
                  {equipped ? (
                    <span className="text-[10px] text-emerald-400 font-bold">Activa</span>
                  ) : (
                    <button onClick={() => onEquipSkin(selectedWeapon, skin.id)}
                      className="px-3 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-black text-[10px] font-bold">Equipar</button>
                  )}
                </div>
              );
            })}
            {ownedForWeapon.length === 0 && (
              <div className="py-10 text-center text-xs text-slate-500">
                <Sparkles className="w-6 h-6 mx-auto mb-2 opacity-50" />
                Todavía no tienes cosméticos para este elemento.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
