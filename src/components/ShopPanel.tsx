import { useState, useRef, useEffect } from 'react';
import { PackageOpen, Sparkles, Check, Lock, Tag, Coins, Crown, MessageCircle } from 'lucide-react';
import {
  CRATES,
  CUSTOMIZABLE_WEAPON_IDS,
  RARITY_COLORS,
  SKINS,
  VIP_DAILY_COINS,
  VIP_WHATSAPP_URL,
  WEAPONS,
  type WeaponId,
  type WeaponSkin,
} from '../shared/gameData';
import { WeaponPreview3D } from './WeaponPreview3D';
import { audioFX } from '../client/audio';
import { getTodayDayKey, type PlayerProfile } from '../client/firebaseService';

interface ShopPanelProps {
  profile: PlayerProfile;
  onBuySkin: (skin: WeaponSkin) => void;
  onOpenCrateResult: (wonSkin: WeaponSkin, cost: number, isDuplicate: boolean) => void;
  onRedeemPromoCode: (code: string) => Promise<{ success: boolean; message: string }>;
  onClaimDailyVip: () => Promise<{ success: boolean; message: string }>;
  onEquipAllVipSkins: () => Promise<void>;
}

export function ShopPanel({
  profile,
  onBuySkin,
  onOpenCrateResult,
  onRedeemPromoCode,
  onClaimDailyVip,
  onEquipAllVipSkins,
}: ShopPanelProps) {
  const [selectedWeapon, setSelectedWeapon] = useState<WeaponId>('ak47');
  const [previewSkinId, setPreviewSkinId] = useState<string>(profile.equippedSkins['ak47'] || 'ak47_default');
  const [spinningCrate, setSpinningCrate] = useState<string | null>(null);
  const [rouletteStrip, setRouletteStrip] = useState<WeaponSkin[]>([]);
  const [spinOffset, setSpinOffset] = useState(0);
  const [crateModalResult, setCrateModalResult] = useState<{ skin: WeaponSkin; duplicate: boolean } | null>(null);

  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoMsg, setPromoMsg] = useState<{ success: boolean; text: string } | null>(null);
  const [vipMsg, setVipMsg] = useState<{ success: boolean; text: string } | null>(null);
  const [claimingVip, setClaimingVip] = useState(false);

  const rouletteBoxRef = useRef<HTMLDivElement>(null);
  const latestOwnedRef = useRef<string[]>(profile.ownedSkins);
  latestOwnedRef.current = profile.ownedSkins;
  const spinTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  const todayKey = getTodayDayKey();
  const isVipActive = Boolean(profile.isVip);
  const claimedVipToday = isVipActive && profile.vipLastClaimDay === todayKey;

  const weaponSkins = SKINS.filter((s) => s.weaponId === selectedWeapon && (s.price > 0 || s.vipOnly));
  const activePreviewSkin =
    SKINS.find((s) => s.id === previewSkinId && s.weaponId === selectedWeapon) || weaponSkins[0] || SKINS[0];

  const handleClaimDailyVip = async () => {
    if (claimingVip) return;
    setClaimingVip(true);
    try {
      const res = await onClaimDailyVip();
      setVipMsg({ success: res.success, text: res.message });
      if (res.success) audioFX.playUiTick(1180);
    } finally {
      setClaimingVip(false);
    }
  };

  const handleEquipAllVip = async () => {
    await onEquipAllVipSkins();
    setSelectedWeapon('ak47');
    setPreviewSkinId('ak47_vip_imperial');
    setVipMsg({
      success: true,
      text: `Skin exclusiva "Corona Imperial VIP" equipada en las ${CUSTOMIZABLE_WEAPON_IDS.length} armas.`,
    });
    audioFX.playUiTick(1120);
  };

  const handleOpenCrate = (crateId: string) => {
    const crate = CRATES.find((c) => c.id === crateId);
    if (!crate || profile.coins < crate.price || spinningCrate) return;

    const pool = crate.poolSkinIds
      .map((id) => SKINS.find((s) => s.id === id))
      .filter((s): s is WeaponSkin => Boolean(s));
    if (pool.length === 0) return;

    // Rebalanced drop rates to make Legendary and Secret skins much rarer
    const weights = pool.map((s) =>
      s.rarity === 'Secreto' ? 0.8 : s.rarity === 'Legendario' ? 2.2 : s.rarity === 'Épico' ? 7 : s.rarity === 'Raro' ? 22 : 68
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
        const cardStep = 136;
        const containerPaddingLeft = 16;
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

  const handleRedeem = async () => {
    const code = promoCodeInput.trim();
    if (!code) return;
    const res = await onRedeemPromoCode(code);
    setPromoMsg({ success: res.success, text: res.message });
    if (res.success) setPromoCodeInput('');
    audioFX.playUiTick(950);
  };

  return (
    <div className="space-y-8">
      {/* Top Banner & Balance */}
      <div className="bg-gradient-to-r from-[#161f33] to-[#121721] border border-amber-500/30 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-display font-bold text-white">Tienda Oficial CuboStrike</h2>
          <p className="text-xs text-slate-300">
            Adquiere skins exclusivas con CuboCoins, obtén la membresía VIP, abre cajas de suministros o canjea códigos.
          </p>
        </div>
        <div className="flex items-center gap-3 px-4 py-2.5 rounded-xl bg-[#0B0E14] border border-amber-500/40">
          <Coins className="w-5 h-5 text-amber-400" />
          <div>
            <div className="text-[10px] text-slate-400">Tus CuboCoins</div>
            <div className="text-base font-display font-bold text-amber-400 font-mono-num">
              {profile.coins.toLocaleString()}
            </div>
          </div>
        </div>
      </div>

      {/* VIP Membership Purchase & Daily Claim Section */}
      <div className="bg-gradient-to-br from-[#23123a] via-[#171226] to-[#121721] border-2 border-amber-400/50 rounded-xl p-6 shadow-[0_12px_36px_rgba(245,158,11,0.12)] space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                <Crown className="w-5 h-5 text-amber-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-xl font-display font-bold text-white">Membresía VIP CuboStrike</h3>
                  {isVipActive && (
                    <span className="px-2 py-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[10px] font-bold uppercase tracking-wider">
                      VIP Activo
                    </span>
                  )}
                </div>
                <p className="text-xs text-amber-200/80">
                  Desbloquea recompensas diarias y la colección exclusiva imperial para todo tu arsenal.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div className="p-3 rounded-lg bg-[#0B0E14]/80 border border-amber-500/25 flex items-center gap-2.5">
                <Coins className="w-4 h-4 text-amber-400 shrink-0" />
                <div>
                  <div className="font-bold text-white">+{VIP_DAILY_COINS} CuboCoins cada día</div>
                  <div className="text-[11px] text-slate-400">Reclama 500 monedas gratis diariamente en la tienda.</div>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B0E14]/80 border border-fuchsia-500/30 flex items-center gap-2.5">
                <Sparkles className="w-4 h-4 text-fuchsia-400 shrink-0" />
                <div>
                  <div className="font-bold text-white">Skin Exclusiva VIP (Todas las Armas)</div>
                  <div className="text-[11px] text-slate-400">
                    Corona Imperial VIP para las {CUSTOMIZABLE_WEAPON_IDS.length} armas, cuchillos y guantes.
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-2.5 shrink-0">
            {isVipActive ? (
              <>
                <button
                  disabled={claimedVipToday || claimingVip}
                  onClick={handleClaimDailyVip}
                  className="px-5 py-2.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 disabled:opacity-45 text-black font-display font-bold text-xs flex items-center justify-center gap-2 whitespace-nowrap shadow-[0_0_20px_rgba(245,158,11,0.35)]"
                >
                  <Coins className="w-4 h-4" />
                  {claimedVipToday
                    ? '500 CuboCoins Reclamados Hoy ✓'
                    : claimingVip
                    ? 'Reclamando...'
                    : `Reclamar +${VIP_DAILY_COINS} CuboCoins Hoy`}
                </button>
                <button
                  onClick={handleEquipAllVip}
                  className="px-4 py-2 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/50 hover:bg-fuchsia-500/30 text-fuchsia-200 text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Equipar Skin VIP en Todas las Armas
                </button>
              </>
            ) : (
              <>
                <a
                  href={VIP_WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => audioFX.playUiTick(1050)}
                  className="px-6 py-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black font-display font-bold text-xs flex items-center justify-center gap-2 whitespace-nowrap shadow-[0_0_24px_rgba(16,185,129,0.4)] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Comprar VIP por WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewSkinId(`${selectedWeapon}_vip_imperial`);
                    audioFX.playUiTick(880);
                  }}
                  className="px-4 py-1.5 rounded-lg bg-[#0B0E14] border border-amber-400/40 hover:border-amber-400 text-amber-300 text-[11px] font-semibold text-center"
                >
                  Ver Skin VIP en 3D
                </button>
              </>
            )}
          </div>
        </div>

        {vipMsg && (
          <div
            className={`text-xs p-2.5 rounded-lg ${
              vipMsg.success
                ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/35'
                : 'bg-red-950/70 text-red-300 border border-red-500/35'
            }`}
          >
            {vipMsg.text}
          </div>
        )}
      </div>

      {/* Promo Code Redemption Section */}
      <div className="bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Tag className="w-6 h-6 text-amber-400" />
          <div>
            <h3 className="text-base font-display font-bold text-white">Canjear Código Promocional</h3>
            <p className="text-xs text-slate-400">Introduce un código del creador para recibir CuboCoins y recompensas.</p>
          </div>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          <input
            value={promoCodeInput}
            onChange={(e) => setPromoCodeInput(e.target.value.toUpperCase())}
            placeholder="EJ: VOX2026"
            className="px-3.5 py-2 rounded-lg bg-[#0B0E14] border border-white/15 text-xs text-white uppercase outline-none focus:border-amber-500 w-full sm:w-44 font-mono-num"
          />
          <button
            onClick={handleRedeem}
            className="px-5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold whitespace-nowrap"
          >
            Canjear
          </button>
        </div>
        {promoMsg && (
          <div className={`w-full text-xs p-2 rounded ${promoMsg.success ? 'bg-emerald-950/70 text-emerald-300 border border-emerald-500/30' : 'bg-red-950/70 text-red-300 border border-red-500/30'}`}>
            {promoMsg.text}
          </div>
        )}
      </div>

      {/* Skin Purchase Shop + 3D Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col justify-between min-h-[380px]">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs text-slate-400">
                {WEAPONS[selectedWeapon]?.category || 'Arma'} · Vista Previa de Tienda
              </div>
              <h2 className="text-2xl font-display font-bold text-white mt-0.5 flex items-center gap-2">
                <span>{WEAPONS[selectedWeapon]?.name} | {activePreviewSkin.name}</span>
                {activePreviewSkin.vipOnly && (
                  <Crown className="w-5 h-5 text-amber-400 shrink-0" />
                )}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-xs font-semibold" style={{ color: RARITY_COLORS[activePreviewSkin.rarity] }}>
                {activePreviewSkin.vipOnly ? 'Exclusiva VIP' : activePreviewSkin.rarity}
              </div>
              <div className="text-xs text-amber-400 font-mono-num font-bold">
                {profile.ownedSkins.includes(activePreviewSkin.id)
                  ? 'En Inventario'
                  : activePreviewSkin.vipOnly
                  ? 'Solo VIP'
                  : `${activePreviewSkin.price} Coins`}
              </div>
            </div>
          </div>

          <div className="flex-1 h-[260px] my-2">
            <WeaponPreview3D weaponId={selectedWeapon} skinId={activePreviewSkin.id} />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-white/10 gap-3 flex-wrap">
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
              <span className="px-4 py-2 rounded-lg bg-emerald-500/15 text-emerald-400 text-xs font-bold flex items-center gap-1.5">
                <Check className="w-4 h-4" /> Ya Adquirida
              </span>
            ) : activePreviewSkin.vipOnly ? (
              <a
                href={VIP_WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => audioFX.playUiTick(1050)}
                className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-bold transition-colors whitespace-nowrap flex items-center gap-1.5 shadow-[0_0_16px_rgba(16,185,129,0.3)]"
              >
                <MessageCircle className="w-4 h-4" /> Comprar VIP por WhatsApp
              </a>
            ) : (
              <button
                disabled={profile.coins < activePreviewSkin.price}
                onClick={() => {
                  onBuySkin(activePreviewSkin);
                  audioFX.playUiTick(1050);
                }}
                className="px-6 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-black text-xs font-bold transition-colors whitespace-nowrap shadow-[0_0_16px_rgba(245,158,11,0.3)]"
              >
                Comprar Skin · {activePreviewSkin.price} Coins
              </button>
            )}
          </div>
        </div>

        {/* Shop Weapon & Skin Selector */}
        <div className="lg:col-span-5 bg-[#121721] border border-white/10 rounded-xl p-5 flex flex-col">
          <h3 className="text-sm font-display font-bold text-white mb-3">Catálogo de Armería & Skins</h3>
          <div className="flex flex-wrap gap-1.5 mb-4 pb-3 border-b border-white/10 max-h-36 overflow-y-auto pr-1">
            {CUSTOMIZABLE_WEAPON_IDS.map((wId) => (
              <button
                key={wId}
                onClick={() => {
                  setSelectedWeapon(wId);
                  const first = SKINS.find((s) => s.weaponId === wId && (s.price > 0 || s.vipOnly));
                  if (first) setPreviewSkinId(first.id);
                  audioFX.playUiTick(780);
                }}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors whitespace-nowrap ${
                  selectedWeapon === wId
                    ? 'bg-amber-500 text-black'
                    : 'bg-[#0B0E14] text-slate-300 hover:text-white border border-white/10'
                }`}
              >
                {WEAPONS[wId]?.name}
              </button>
            ))}
          </div>

          <div className="space-y-2.5 overflow-y-auto max-h-[300px] pr-1">
            {weaponSkins.map((skin) => {
              const owned = profile.ownedSkins.includes(skin.id);
              const isSelected = activePreviewSkin.id === skin.id;
              return (
                <button
                  key={skin.id}
                  onClick={() => setPreviewSkinId(skin.id)}
                  className={`w-full p-3 rounded-lg border text-left flex items-center justify-between transition-colors ${
                    isSelected
                      ? 'bg-[#1A2130] border-amber-500/70'
                      : skin.vipOnly
                      ? 'bg-[#1a112a] border-fuchsia-500/35 hover:border-amber-400/60'
                      : 'bg-[#0B0E14] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-9 h-9 rounded-md border border-white/15 shrink-0 flex items-center justify-center"
                      style={{
                        background: `linear-gradient(135deg, ${skin.primaryColor}, ${skin.secondaryColor}, ${skin.accentColor})`,
                      }}
                    >
                      {skin.vipOnly && <Crown className="w-4 h-4 text-amber-300 drop-shadow" />}
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white truncate flex items-center gap-1.5">
                        <span className="truncate">{skin.name}</span>
                        {skin.vipOnly && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-black uppercase">
                            VIP
                          </span>
                        )}
                      </div>
                      <div className="text-xs flex items-center gap-1.5">
                        <span style={{ color: RARITY_COLORS[skin.rarity] }}>{skin.rarity}</span>
                        <span className="text-slate-500">·</span>
                        <span className="text-amber-400 font-mono-num font-bold">
                          {owned ? 'Adquirida' : skin.vipOnly ? 'Exclusiva VIP' : `${skin.price} Coins`}
                        </span>
                      </div>
                    </div>
                  </div>
                  {owned ? <Check className="w-4 h-4 text-emerald-400 shrink-0" /> : <Lock className="w-4 h-4 text-slate-500 shrink-0" />}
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
            <h3 className="text-xl font-display font-bold text-white">Cajas de Suministros (Exclusivas)</h3>
            <p className="text-xs text-slate-400">
              Abre cajas con tasas de probabilidad realistas. Las skins Legendarias y Secretas son extremadamente raras.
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
                  <div className="text-[11px] font-semibold text-white truncate">{WEAPONS[s.weaponId]?.name.split(' ')[0]}</div>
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
                  ¡Obtuviste {WEAPONS[crateModalResult.skin.weaponId]?.name} | {crateModalResult.skin.name}!
                </div>
                <div className="text-xs text-slate-400">
                  Rareza {crateModalResult.skin.rarity}
                  {crateModalResult.duplicate
                    ? ' · Ya la tenías (+180 Coins reembolsados)'
                    : ' · ¡Guardada en tu inventario!'}
                </div>
              </div>
            </div>
            <button
              onClick={() => setCrateModalResult(null)}
              className="px-4 py-1.5 rounded bg-amber-500 hover:bg-amber-400 text-xs font-bold text-black"
            >
              Aceptar
            </button>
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
                Abrir · {crate.price} Coins
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
