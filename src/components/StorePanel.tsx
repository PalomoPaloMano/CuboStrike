import { useEffect, useRef, useState } from 'react';
import { PackageOpen, Check, Lock, Sparkles } from 'lucide-react';
import {
  CRATES,
  RARITY_COLORS,
  SKINS,
  WEAPONS,
  type WeaponId,
  type WeaponSkin,
} from '../shared/gameData';
import { WeaponPreview3D } from './WeaponPreview3D';
import { audioFX } from '../client/audio';
import type { PlayerProfile } from '../client/firebaseService';

interface StorePanelProps {
  profile: PlayerProfile;
  onEquipSkin: (weaponId: WeaponId, skinId: string) => void;
  onBuySkin: (skin: WeaponSkin) => void;
  onOpenCrateResult: (wonSkin: WeaponSkin, cost: number, isDuplicate: boolean) => void;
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
  'mp5',
  'mp7',
  'ump45',
  'bizon',
  'mac10',
  'p90',
  'deagle',
  'usp',
  'glock',
  'dualies',
  'cz75',
  'fiveseven',
  'knife',
  'butterfly',
  'm9bayonet',
  'talon',
];

export function StorePanel({
  profile,
  onEquipSkin,
  onBuySkin,
  onOpenCrateResult,
}: StorePanelProps) {
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('ak47');
  const [previewSkinId, setPreviewSkinId] = useState<string>(profile.equippedSkins['ak47'] || 'ak47_default');
  const [spinningCrate, setSpinningCrate] = useState<string | null>(null);
  const [rouletteStrip, setRouletteStrip] = useState<WeaponSkin[]>([]);
  const [spinOffset, setSpinOffset] = useState(0);
  const [crateModalResult, setCrateModalResult] = useState<{ skin: WeaponSkin; duplicate: boolean } | null>(null);

  const rouletteBoxRef = useRef<HTMLDivElement>(null);
  const latestOwnedRef = useRef<string[]>(profile.ownedSkins);
  latestOwnedRef.current = profile.ownedSkins;
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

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

  const handleOpenCrate = (crateId: string) => {
    const crate = CRATES.find((c) => c.id === crateId);
    if (!crate || profile.coins < crate.price || spinningCrate) return;

    const pool = crate.poolSkinIds
      .map((id) => SKINS.find((s) => s.id === id))
      .filter((s): s is WeaponSkin => Boolean(s));
    if (pool.length === 0) return;

    const weights = pool.map((s) =>
      s.rarity === 'Secreto' ? 0.35 : s.rarity === 'Legendario' ? 2 : s.rarity === 'Épico' ? 10 : s.rarity === 'Raro' ? 26 : 50
    );
    const totalW = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * totalW;
    let winner = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) {
        winner = pool[i];
        break;
      }
    }

    const winIndex = 26;
    const strip: WeaponSkin[] = [];
    for (let i = 0; i < 34; i++) {
      strip.push(i === winIndex ? winner : pool[Math.floor(Math.random() * pool.length)]);
    }

    setCrateModalResult(null);
    setRouletteStrip(strip);
    setSpinningCrate(crate.id);
    setSpinOffset(0);
    audioFX.playUiTick(620);

    requestAnimationFrame(() => {
      setTimeout(() => {
        const boxWidth = rouletteBoxRef.current?.clientWidth || 640;
        const cardStep = 136; // 124px width + 12px gap
        const containerPaddingLeft = 16; // p-4
        const cardCenter = containerPaddingLeft + winIndex * cardStep + 62;
        const jitter = Math.round((Math.random() - 0.5) * 28);
        setSpinOffset(Math.max(0, cardCenter - boxWidth / 2 + jitter));
      }, 60);
    });

    if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    spinTimerRef.current = window.setTimeout(() => {
      const duplicate = latestOwnedRef.current.includes(winner.id);
      setSpinningCrate(null);
      setCrateModalResult({ skin: winner, duplicate });
      onOpenCrateResult(winner, crate.price, duplicate);
      setSelectedWeapon(winner.weaponId);
      setPreviewSkinId(winner.id);
      audioFX.playHitmarker(winner.rarity === 'Secreto' || winner.rarity === 'Legendario');
    }, 3200);
  };

  return (
    <div className="space-y-8">
      <div className="bg-gradient-to-r from-[#191510] to-[#121721] border border-amber-500/30 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-[0.2em] text-amber-400 font-bold">CuboStrike Market</div>
          <h2 className="text-2xl font-display font-bold text-white mt-1">Tienda de cosméticos</h2>
          <p className="text-xs text-slate-400 mt-1">Compra acabados, guantes y abre cajas. Las rarezas más altas son mucho menos frecuentes.</p>
        </div>
        <div className="px-4 py-2 rounded-lg bg-[#0B0E14] border border-amber-500/20 text-right">
          <div className="text-[10px] text-slate-500">TU SALDO</div>
          <div className="text-lg font-bold font-mono-num text-amber-400">{profile.coins.toLocaleString()} Coins</div>
        </div>
      </div>
      {/* Top Split: 3D Weapon Inspector + Skin List */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col justify-between min-h-[380px]">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">
                {WEAPONS[selectedWeapon].category} · Daño {WEAPONS[selectedWeapon].damage} · Arrastre 360° para inspeccionar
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
                {profile.ownedSkins.includes(activePreviewSkin.id) ? 'En Inventario' : `${activePreviewSkin.price} CuboCoins`}
              </div>
            </div>
          </div>

          <div className="flex-1 h-[260px] my-2">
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
              <button
                disabled={profile.coins < activePreviewSkin.price}
                onClick={() => {
                  onBuySkin(activePreviewSkin);
                  audioFX.playUiTick(1050);
                }}
                className="px-5 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-black text-xs font-bold transition-colors whitespace-nowrap"
              >
                Desbloquear · {activePreviewSkin.price} Coins
              </button>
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

          <div className="space-y-2.5 overflow-y-auto max-h-[300px] pr-1">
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
                        <span className="text-slate-400">
                          {isEquipped ? 'Equipada' : owned ? 'Desbloqueada' : `${skin.price} Coins`}
                        </span>
                      </div>
                    </div>
                  </div>
                  {!owned && <Lock className="w-4 h-4 text-slate-500 shrink-0" />}
                  {isEquipped && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Supply Crates / Case Opening */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-6">
        <div className="flex items-center justify-between mb-5">
          <div>
            <h3 className="text-xl font-display font-bold text-white">Cajas de Suministros</h3>
            <p className="text-xs text-slate-400">
              Abre cajas con tus CuboCoins ganados en combate. Las skins repetidas se convierten en +180 Coins. Las skins Legendarias y Secretas tienen una probabilidad reducida.
            </p>
          </div>
          <div className="text-sm font-mono-num text-amber-400 font-bold">
            Saldo: {profile.coins.toLocaleString()} CuboCoins
          </div>
        </div>

        {/* Roulette Spinner */}
        {spinningCrate && (
          <div
            ref={rouletteBoxRef}
            className="mb-6 bg-[#0B0E14] border border-amber-500/60 rounded-xl p-4 overflow-hidden relative"
          >
            <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-amber-400 z-10 shadow-[0_0_12px_rgba(251,191,36,0.9)]" />
            <div
              className="flex gap-3 transition-transform duration-[3000ms] ease-[cubic-bezier(0.12,0.85,0.2,1)]"
              style={{ transform: `translateX(-${spinOffset}px)` }}
            >
              {rouletteStrip.map((s, idx) => (
                <div
                  key={`${s.id}_${idx}`}
                  className="w-[124px] shrink-0 p-2.5 rounded-lg bg-[#121721] border border-white/10 text-center"
                  style={{ borderBottomColor: RARITY_COLORS[s.rarity], borderBottomWidth: 3 }}
                >
                  <div
                    className="w-full h-12 rounded mb-2"
                    style={{ background: `linear-gradient(135deg, ${s.primaryColor}, ${s.secondaryColor})` }}
                  />
                  <div className="text-[11px] font-semibold text-white truncate">{WEAPONS[s.weaponId].name.split(' ')[0]}</div>
                  <div className="text-[10px] truncate" style={{ color: RARITY_COLORS[s.rarity] }}>
                    {s.name}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {crateModalResult && !spinningCrate && (
          <div className="mb-6 p-4 rounded-xl bg-[#0B0E14] border border-emerald-500/50 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Sparkles className="w-6 h-6 text-amber-400 shrink-0" />
              <div>
                <div className="text-sm font-bold text-white">
                  ¡Obtuviste {WEAPONS[crateModalResult.skin.weaponId].name} | {crateModalResult.skin.name}!
                </div>
                <div className="text-xs text-slate-400">
                  Rareza {crateModalResult.skin.rarity}
                  {crateModalResult.duplicate
                    ? ' · Ya la tenías (+180 Coins reembolsados)'
                    : ' · ¡Guardada en tu inventario!'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  onEquipSkin(crateModalResult.skin.weaponId, crateModalResult.skin.id);
                  setSelectedWeapon(crateModalResult.skin.weaponId);
                  setPreviewSkinId(crateModalResult.skin.id);
                  audioFX.playUiTick(1020);
                }}
                className="px-4 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
              >
                Equipar Ahora
              </button>
              <button
                onClick={() => setCrateModalResult(null)}
                className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {CRATES.map((crate) => (
            <div
              key={crate.id}
              className="p-4 rounded-xl bg-[#0B0E14] border border-white/10 flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-4">
                <div
                  className="w-14 h-14 rounded-lg flex items-center justify-center border border-white/15 shrink-0"
                  style={{ backgroundColor: `${crate.accent}20` }}
                >
                  <PackageOpen className="w-7 h-7" style={{ color: crate.accent }} />
                </div>
                <div>
                  <h4 className="text-base font-display font-bold text-white">{crate.name}</h4>
                  <p className="text-xs text-slate-400 max-w-sm">{crate.description}</p>
                </div>
              </div>

              <button
                disabled={profile.coins < crate.price || Boolean(spinningCrate)}
                onClick={() => handleOpenCrate(crate.id)}
                className="px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black font-display font-bold text-xs shrink-0 whitespace-nowrap"
              >
                Abrir · {crate.price}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
