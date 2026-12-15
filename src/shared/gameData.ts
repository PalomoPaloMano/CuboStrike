export type Team = 'CT' | 'T';
export type GameMode = 'defusal' | 'tdm' | 'gungame' | 'competitive';
export type MapId = 'dust2' | 'warehouse' | 'nuke';
export type WeaponId =
  | 'knife'
  | 'usp'
  | 'glock'
  | 'deagle'
  | 'mp5'
  | 'p90'
  | 'ak47'
  | 'm4a1'
  | 'awp'
  | 'he';

export type WeaponSlot = 1 | 2 | 3 | 4;

export interface WeaponDef {
  id: WeaponId;
  name: string;
  slot: WeaponSlot;
  price: number;
  damage: number;
  headshotMult: number;
  fireRate: number; // seconds between shots
  reloadTime: number; // seconds
  magSize: number;
  reserveAmmo: number;
  auto: boolean;
  spread: number;
  recoilKick: number;
  range: number;
  moveMult: number;
  suppressed?: boolean;
  hasScope?: boolean;
  killReward: number;
  category: 'Rifle' | 'Subfusil' | 'Pistola' | 'Francotirador' | 'Cuerpo a Cuerpo' | 'Granada';
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  knife: {
    id: 'knife',
    name: 'Karambit Táctico',
    slot: 3,
    price: 0,
    damage: 55,
    headshotMult: 1.8,
    fireRate: 0.45,
    reloadTime: 0,
    magSize: 1,
    reserveAmmo: 0,
    auto: false,
    spread: 0,
    recoilKick: 0.04,
    range: 3.1,
    moveMult: 1.16,
    killReward: 1500,
    category: 'Cuerpo a Cuerpo',
  },
  usp: {
    id: 'usp',
    name: 'USP-S Táctica',
    slot: 2,
    price: 200,
    damage: 34,
    headshotMult: 2.6,
    fireRate: 0.19,
    reloadTime: 1.7,
    magSize: 12,
    reserveAmmo: 36,
    auto: false,
    spread: 0.011,
    recoilKick: 0.035,
    range: 85,
    moveMult: 1.04,
    suppressed: true,
    killReward: 300,
    category: 'Pistola',
  },
  glock: {
    id: 'glock',
    name: 'Glock-18',
    slot: 2,
    price: 200,
    damage: 27,
    headshotMult: 2.4,
    fireRate: 0.14,
    reloadTime: 1.6,
    magSize: 20,
    reserveAmmo: 100,
    auto: false,
    spread: 0.016,
    recoilKick: 0.028,
    range: 80,
    moveMult: 1.04,
    killReward: 300,
    category: 'Pistola',
  },
  deagle: {
    id: 'deagle',
    name: 'Desert Eagle',
    slot: 2,
    price: 700,
    damage: 62,
    headshotMult: 2.6,
    fireRate: 0.36,
    reloadTime: 2.0,
    magSize: 7,
    reserveAmmo: 35,
    auto: false,
    spread: 0.01,
    recoilKick: 0.085,
    range: 95,
    moveMult: 1.0,
    killReward: 300,
    category: 'Pistola',
  },
  mp5: {
    id: 'mp5',
    name: 'MP5-SD',
    slot: 1,
    price: 1500,
    damage: 27,
    headshotMult: 2.0,
    fireRate: 0.085,
    reloadTime: 2.1,
    magSize: 30,
    reserveAmmo: 120,
    auto: true,
    spread: 0.022,
    recoilKick: 0.022,
    range: 70,
    moveMult: 1.02,
    suppressed: true,
    killReward: 600,
    category: 'Subfusil',
  },
  p90: {
    id: 'p90',
    name: 'P90 Rush',
    slot: 1,
    price: 2350,
    damage: 24,
    headshotMult: 2.0,
    fireRate: 0.068,
    reloadTime: 2.4,
    magSize: 50,
    reserveAmmo: 100,
    auto: true,
    spread: 0.028,
    recoilKick: 0.019,
    range: 65,
    moveMult: 1.01,
    killReward: 300,
    category: 'Subfusil',
  },
  ak47: {
    id: 'ak47',
    name: 'AK-47',
    slot: 1,
    price: 2700,
    damage: 36,
    headshotMult: 3.0,
    fireRate: 0.105,
    reloadTime: 2.3,
    magSize: 30,
    reserveAmmo: 90,
    auto: true,
    spread: 0.015,
    recoilKick: 0.048,
    range: 110,
    moveMult: 0.94,
    killReward: 300,
    category: 'Rifle',
  },
  m4a1: {
    id: 'm4a1',
    name: 'M4A1-S',
    slot: 1,
    price: 2900,
    damage: 33,
    headshotMult: 2.5,
    fireRate: 0.095,
    reloadTime: 2.15,
    magSize: 25,
    reserveAmmo: 75,
    auto: true,
    spread: 0.01,
    recoilKick: 0.034,
    range: 110,
    moveMult: 0.95,
    suppressed: true,
    killReward: 300,
    category: 'Rifle',
  },
  awp: {
    id: 'awp',
    name: 'AWP Francotirador',
    slot: 1,
    price: 4750,
    damage: 115,
    headshotMult: 2.5,
    fireRate: 1.2,
    reloadTime: 2.9,
    magSize: 5,
    reserveAmmo: 20,
    auto: false,
    spread: 0.002,
    recoilKick: 0.14,
    range: 150,
    moveMult: 0.88,
    hasScope: true,
    killReward: 100,
    category: 'Francotirador',
  },
  he: {
    id: 'he',
    name: 'Granada HE',
    slot: 4,
    price: 300,
    damage: 88,
    headshotMult: 1,
    fireRate: 0.8,
    reloadTime: 0,
    magSize: 1,
    reserveAmmo: 0,
    auto: false,
    spread: 0,
    recoilKick: 0.02,
    range: 40,
    moveMult: 1.05,
    killReward: 300,
    category: 'Granada',
  },
};

export const GUN_GAME_ORDER: WeaponId[] = [
  'ak47',
  'm4a1',
  'p90',
  'mp5',
  'awp',
  'deagle',
  'usp',
  'glock',
  'knife',
];

export type SkinRarity = 'Común' | 'Raro' | 'Épico' | 'Legendario' | 'Secreto';
export type SkinPattern = 'solid' | 'stripe' | 'camo' | 'neon' | 'gold' | 'carbon' | 'fade' | 'hazard';

export interface WeaponSkin {
  id: string;
  weaponId: WeaponId;
  name: string;
  rarity: SkinRarity;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  pattern: SkinPattern;
  metalness: number;
  roughness: number;
  emissive?: string;
  price: number;
}

export const RARITY_COLORS: Record<SkinRarity, string> = {
  Común: '#9CA3AF',
  Raro: '#38BDF8',
  Épico: '#A855F7',
  Legendario: '#F59E0B',
  Secreto: '#EF4444',
};

export const SKINS: WeaponSkin[] = [
  // Default free skins
  {
    id: 'ak47_default',
    weaponId: 'ak47',
    name: 'Estándar Madera',
    rarity: 'Común',
    primaryColor: '#2B2F36',
    secondaryColor: '#7C4A26',
    accentColor: '#181B20',
    pattern: 'solid',
    metalness: 0.55,
    roughness: 0.55,
    price: 0,
  },
  {
    id: 'm4a1_default',
    weaponId: 'm4a1',
    name: 'Negro Táctico',
    rarity: 'Común',
    primaryColor: '#20242B',
    secondaryColor: '#374151',
    accentColor: '#111827',
    pattern: 'solid',
    metalness: 0.65,
    roughness: 0.45,
    price: 0,
  },
  {
    id: 'awp_default',
    weaponId: 'awp',
    name: 'Oliva Militar',
    rarity: 'Común',
    primaryColor: '#3F4E3A',
    secondaryColor: '#1F242B',
    accentColor: '#111827',
    pattern: 'solid',
    metalness: 0.45,
    roughness: 0.55,
    price: 0,
  },
  {
    id: 'deagle_default',
    weaponId: 'deagle',
    name: 'Acero Cepillado',
    rarity: 'Común',
    primaryColor: '#6B7280',
    secondaryColor: '#1F2937',
    accentColor: '#374151',
    pattern: 'solid',
    metalness: 0.85,
    roughness: 0.25,
    price: 0,
  },
  {
    id: 'usp_default',
    weaponId: 'usp',
    name: 'Grafito Mate',
    rarity: 'Común',
    primaryColor: '#272C35',
    secondaryColor: '#171A21',
    accentColor: '#4B5563',
    pattern: 'solid',
    metalness: 0.6,
    roughness: 0.45,
    price: 0,
  },
  {
    id: 'glock_default',
    weaponId: 'glock',
    name: 'Polímero Oscuro',
    rarity: 'Común',
    primaryColor: '#1E222A',
    secondaryColor: '#2E3440',
    accentColor: '#4B5563',
    pattern: 'solid',
    metalness: 0.4,
    roughness: 0.6,
    price: 0,
  },
  {
    id: 'mp5_default',
    weaponId: 'mp5',
    name: 'Urbano Estándar',
    rarity: 'Común',
    primaryColor: '#252932',
    secondaryColor: '#161920',
    accentColor: '#475569',
    pattern: 'solid',
    metalness: 0.6,
    roughness: 0.45,
    price: 0,
  },
  {
    id: 'p90_default',
    weaponId: 'p90',
    name: 'Carbón Polímero',
    rarity: 'Común',
    primaryColor: '#262A33',
    secondaryColor: '#3B4252',
    accentColor: '#111827',
    pattern: 'solid',
    metalness: 0.45,
    roughness: 0.5,
    price: 0,
  },
  {
    id: 'knife_default',
    weaponId: 'knife',
    name: 'Acero Táctico',
    rarity: 'Común',
    primaryColor: '#9CA3AF',
    secondaryColor: '#1F2937',
    accentColor: '#4B5563',
    pattern: 'solid',
    metalness: 0.88,
    roughness: 0.22,
    price: 0,
  },

  // Collectible Skins
  {
    id: 'ak47_redline',
    weaponId: 'ak47',
    name: 'Línea Roja Carbono',
    rarity: 'Épico',
    primaryColor: '#16181D',
    secondaryColor: '#232730',
    accentColor: '#EF4444',
    pattern: 'carbon',
    metalness: 0.7,
    roughness: 0.3,
    emissive: '#450a0a',
    price: 650,
  },
  {
    id: 'ak47_gold',
    weaponId: 'ak47',
    name: 'Oro Imperial',
    rarity: 'Legendario',
    primaryColor: '#F59E0B',
    secondaryColor: '#18181B',
    accentColor: '#FDE68A',
    pattern: 'gold',
    metalness: 0.95,
    roughness: 0.16,
    price: 1250,
  },
  {
    id: 'ak47_cyber',
    weaponId: 'ak47',
    name: 'Dragón Cibernético',
    rarity: 'Secreto',
    primaryColor: '#0F172A',
    secondaryColor: '#06B6D4',
    accentColor: '#F43F5E',
    pattern: 'neon',
    metalness: 0.75,
    roughness: 0.25,
    emissive: '#083344',
    price: 2200,
  },
  {
    id: 'm4a1_hyper',
    weaponId: 'm4a1',
    name: 'Hiperbestia Cubo',
    rarity: 'Legendario',
    primaryColor: '#1E1B4B',
    secondaryColor: '#EC4899',
    accentColor: '#22D3EE',
    pattern: 'fade',
    metalness: 0.68,
    roughness: 0.28,
    emissive: '#3b0764',
    price: 1300,
  },
  {
    id: 'm4a1_hazard',
    weaponId: 'm4a1',
    name: 'Alerta Industrial',
    rarity: 'Raro',
    primaryColor: '#EAB308',
    secondaryColor: '#18181B',
    accentColor: '#FACC15',
    pattern: 'hazard',
    metalness: 0.55,
    roughness: 0.4,
    price: 420,
  },
  {
    id: 'awp_asiimov',
    weaponId: 'awp',
    name: 'Asiimov Voxel',
    rarity: 'Legendario',
    primaryColor: '#F8FAFC',
    secondaryColor: '#F97316',
    accentColor: '#0F172A',
    pattern: 'stripe',
    metalness: 0.45,
    roughness: 0.3,
    price: 1450,
  },
  {
    id: 'awp_emerald',
    weaponId: 'awp',
    name: 'Dragón Esmeralda',
    rarity: 'Secreto',
    primaryColor: '#064E3B',
    secondaryColor: '#10B981',
    accentColor: '#FBBF24',
    pattern: 'neon',
    metalness: 0.8,
    roughness: 0.2,
    emissive: '#022c22',
    price: 2400,
  },
  {
    id: 'deagle_golden',
    weaponId: 'deagle',
    name: 'Llama Dorada',
    rarity: 'Legendario',
    primaryColor: '#D97706',
    secondaryColor: '#FEF08A',
    accentColor: '#DC2626',
    pattern: 'gold',
    metalness: 0.94,
    roughness: 0.15,
    price: 1100,
  },
  {
    id: 'deagle_cobalt',
    weaponId: 'deagle',
    name: 'Cobalto Eléctrico',
    rarity: 'Raro',
    primaryColor: '#1D4ED8',
    secondaryColor: '#60A5FA',
    accentColor: '#0F172A',
    pattern: 'stripe',
    metalness: 0.8,
    roughness: 0.25,
    price: 380,
  },
  {
    id: 'usp_neonoir',
    weaponId: 'usp',
    name: 'Neo-Noir Carmesí',
    rarity: 'Épico',
    primaryColor: '#18181B',
    secondaryColor: '#E11D48',
    accentColor: '#38BDF8',
    pattern: 'fade',
    metalness: 0.65,
    roughness: 0.3,
    price: 580,
  },
  {
    id: 'glock_fade',
    weaponId: 'glock',
    name: 'Degradado Solar',
    rarity: 'Épico',
    primaryColor: '#A855F7',
    secondaryColor: '#F59E0B',
    accentColor: '#EC4899',
    pattern: 'fade',
    metalness: 0.82,
    roughness: 0.22,
    price: 540,
  },
  {
    id: 'mp5_neon',
    weaponId: 'mp5',
    name: 'Neón Cian',
    rarity: 'Raro',
    primaryColor: '#0F172A',
    secondaryColor: '#06B6D4',
    accentColor: '#22D3EE',
    pattern: 'neon',
    metalness: 0.6,
    roughness: 0.35,
    emissive: '#083344',
    price: 360,
  },
  {
    id: 'p90_camo',
    weaponId: 'p90',
    name: 'Desierto Táctico',
    rarity: 'Raro',
    primaryColor: '#D6B683',
    secondaryColor: '#8C6D46',
    accentColor: '#4A3B28',
    pattern: 'camo',
    metalness: 0.35,
    roughness: 0.65,
    price: 320,
  },
  {
    id: 'knife_sapphire',
    weaponId: 'knife',
    name: 'Karambit Zafiro',
    rarity: 'Secreto',
    primaryColor: '#1E40AF',
    secondaryColor: '#38BDF8',
    accentColor: '#E0F2FE',
    pattern: 'fade',
    metalness: 0.96,
    roughness: 0.12,
    emissive: '#172554',
    price: 2600,
  },
  {
    id: 'knife_crimson',
    weaponId: 'knife',
    name: 'Karambit Carmesí',
    rarity: 'Legendario',
    primaryColor: '#991B1B',
    secondaryColor: '#EF4444',
    accentColor: '#111827',
    pattern: 'stripe',
    metalness: 0.9,
    roughness: 0.18,
    price: 1600,
  },
];

export interface CrateDef {
  id: string;
  name: string;
  description: string;
  price: number;
  accent: string;
  poolSkinIds: string[];
}

export const CRATES: CrateDef[] = [
  {
    id: 'crate_tactica',
    name: 'Caja Táctica Operación Cubo',
    description: 'Contiene acabados militares, carbono y posibilidad de Dragón Cibernético.',
    price: 350,
    accent: '#38BDF8',
    poolSkinIds: [
      'p90_camo',
      'mp5_neon',
      'deagle_cobalt',
      'm4a1_hazard',
      'ak47_redline',
      'usp_neonoir',
      'ak47_gold',
      'ak47_cyber',
    ],
  },
  {
    id: 'crate_elite',
    name: 'Caja Élite Competitiva',
    description: 'Colección de alto calibre con rifles legendarios y cuchillos Karambit.',
    price: 650,
    accent: '#F59E0B',
    poolSkinIds: [
      'deagle_cobalt',
      'usp_neonoir',
      'glock_fade',
      'ak47_redline',
      'm4a1_hyper',
      'awp_asiimov',
      'deagle_golden',
      'knife_crimson',
      'awp_emerald',
      'knife_sapphire',
    ],
  },
];

export interface RankTier {
  id: string;
  name: string;
  minMmr: number;
  color: string;
  rewardCoins: number;
  rewardSkinId?: string;
}

export const RANKS: RankTier[] = [
  { id: 'bronze_1', name: 'Bronce I', minMmr: 0, color: '#B45309', rewardCoins: 150 },
  { id: 'bronze_2', name: 'Bronce II', minMmr: 500, color: '#D97706', rewardCoins: 200 },
  { id: 'silver_1', name: 'Plata I', minMmr: 800, color: '#94A3B8', rewardCoins: 300, rewardSkinId: 'mp5_neon' },
  { id: 'silver_elite', name: 'Plata Élite', minMmr: 1100, color: '#CBD5E1', rewardCoins: 400 },
  { id: 'gold_1', name: 'Oro I', minMmr: 1400, color: '#FACC15', rewardCoins: 550, rewardSkinId: 'm4a1_hazard' },
  { id: 'gold_master', name: 'Oro Maestro', minMmr: 1700, color: '#F59E0B', rewardCoins: 700 },
  { id: 'platinum', name: 'Platino', minMmr: 2000, color: '#38BDF8', rewardCoins: 900, rewardSkinId: 'ak47_redline' },
  { id: 'diamond', name: 'Diamante', minMmr: 2400, color: '#818CF8', rewardCoins: 1200, rewardSkinId: 'awp_asiimov' },
  { id: 'master_cube', name: 'Maestro Cubo', minMmr: 2800, color: '#C084FC', rewardCoins: 1600, rewardSkinId: 'knife_crimson' },
  { id: 'global_elite', name: 'Élite Global', minMmr: 3300, color: '#EF4444', rewardCoins: 2500, rewardSkinId: 'knife_sapphire' },
];

export function getRankForMmr(mmr: number): RankTier {
  let current = RANKS[0];
  for (const r of RANKS) {
    if (mmr >= r.minMmr) current = r;
  }
  return current;
}

export function getNextRank(mmr: number): RankTier | null {
  for (const r of RANKS) {
    if (mmr < r.minMmr) return r;
  }
  return null;
}

export interface DailyMissionDef {
  id: string;
  title: string;
  target: number;
  rewardCoins: number;
  rewardXp: number;
  statKey: 'kills' | 'headshots' | 'wins' | 'plantsOrDefuses';
}

export const DAILY_MISSIONS: DailyMissionDef[] = [
  { id: 'm_kills', title: 'Consigue 15 eliminaciones', target: 15, rewardCoins: 250, rewardXp: 300, statKey: 'kills' },
  { id: 'm_hs', title: 'Logra 5 tiros a la cabeza', target: 5, rewardCoins: 300, rewardXp: 350, statKey: 'headshots' },
  { id: 'm_wins', title: 'Gana 2 partidas', target: 2, rewardCoins: 450, rewardXp: 500, statKey: 'wins' },
  { id: 'm_obj', title: 'Planta o desactiva 2 bombas C4', target: 2, rewardCoins: 350, rewardXp: 400, statKey: 'plantsOrDefuses' },
];

export interface VoxelBlock {
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  material: 'sandstone' | 'crate' | 'metal_blue' | 'metal_orange' | 'concrete' | 'hazard' | 'brick' | 'silo' | 'floor_sand' | 'floor_concrete';
  solid?: boolean;
}

export interface MapDef {
  id: MapId;
  name: string;
  subtitle: string;
  skyColor: string;
  fogColor: string;
  ambientColor: string;
  sunColor: string;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  floorMaterial: 'floor_sand' | 'floor_concrete';
  spawnsCT: Array<{ x: number; y: number; z: number; yaw: number }>;
  spawnsT: Array<{ x: number; y: number; z: number; yaw: number }>;
  siteA: { x: number; y: number; z: number; radius: number };
  siteB: { x: number; y: number; z: number; radius: number };
  blocks: VoxelBlock[];
  waypoints: Array<{ x: number; z: number }>;
}

export const MAPS: Record<MapId, MapDef> = {
  dust2: {
    id: 'dust2',
    name: 'VoxDust II',
    subtitle: 'Desierto Clásico · Bombas A y B',
    skyColor: '#D6B88D',
    fogColor: '#D6B88D',
    ambientColor: '#93C5FD',
    sunColor: '#FFF3D1',
    bounds: { minX: -36, maxX: 36, minZ: -42, maxZ: 42 },
    floorMaterial: 'floor_sand',
    spawnsCT: [
      { x: 4, y: 0, z: -34, yaw: Math.PI },
      { x: 0, y: 0, z: -36, yaw: Math.PI },
      { x: -4, y: 0, z: -34, yaw: Math.PI },
      { x: 8, y: 0, z: -35, yaw: Math.PI },
      { x: -8, y: 0, z: -35, yaw: Math.PI },
    ],
    spawnsT: [
      { x: 0, y: 0, z: 34, yaw: 0 },
      { x: -4, y: 0, z: 35, yaw: 0 },
      { x: 4, y: 0, z: 35, yaw: 0 },
      { x: -8, y: 0, z: 34, yaw: 0 },
      { x: 8, y: 0, z: 34, yaw: 0 },
    ],
    siteA: { x: 24, y: 0, z: -26, radius: 5.5 },
    siteB: { x: -24, y: 0, z: -26, radius: 5.5 },
    waypoints: [
      { x: 0, z: 22 },
      { x: 0, z: 0 },
      { x: 22, z: 18 },
      { x: 24, z: -8 },
      { x: 24, z: -26 },
      { x: -22, z: 16 },
      { x: -24, z: -6 },
      { x: -24, z: -26 },
      { x: 0, z: -28 },
    ],
    blocks: [
      // Perimeter walls
      { x: 0, y: 3, z: -42.5, w: 74, h: 6, d: 2, material: 'sandstone' },
      { x: 0, y: 3, z: 42.5, w: 74, h: 6, d: 2, material: 'sandstone' },
      { x: -36.5, y: 3, z: 0, w: 2, h: 6, d: 86, material: 'sandstone' },
      { x: 36.5, y: 3, z: 0, w: 2, h: 6, d: 86, material: 'sandstone' },

      // Mid dividers & Mid Doors
      { x: -11, y: 2.5, z: 8, w: 8, h: 5, d: 22, material: 'sandstone' },
      { x: 11, y: 2.5, z: 8, w: 8, h: 5, d: 22, material: 'sandstone' },
      { x: -3.2, y: 2.2, z: -2, w: 3.5, h: 4.4, d: 1.5, material: 'crate' },
      { x: 3.2, y: 2.2, z: -2, w: 3.5, h: 4.4, d: 1.5, material: 'crate' },
      { x: 0, y: 5.2, z: -2, w: 12, h: 1.6, d: 2, material: 'sandstone' },

      // T Spawn arches & cover
      { x: -8, y: 1.5, z: 26, w: 4, h: 3, d: 4, material: 'sandstone' },
      { x: 8, y: 1.5, z: 26, w: 4, h: 3, d: 4, material: 'sandstone' },
      { x: 0, y: 1, z: 18, w: 3, h: 2, d: 2, material: 'crate' },

      // Long A corridor & Pit
      { x: 24, y: 2.5, z: 12, w: 10, h: 5, d: 2, material: 'sandstone' },
      { x: 16, y: 2.5, z: -12, w: 4, h: 5, d: 14, material: 'sandstone' },
      { x: 28, y: 1.1, z: 2, w: 3, h: 2.2, d: 3, material: 'crate' },
      { x: 21, y: 1.0, z: -16, w: 2.5, h: 2, d: 2.5, material: 'crate' },

      // Bombsite A (Crates & Platform)
      { x: 24, y: 0.4, z: -26, w: 10, h: 0.8, d: 10, material: 'sandstone' },
      { x: 22, y: 1.8, z: -25, w: 2.4, h: 2.2, d: 2.4, material: 'crate' },
      { x: 26.5, y: 1.8, z: -28, w: 2.4, h: 2.2, d: 2.4, material: 'crate' },
      { x: 19, y: 0.25, z: -26, w: 2, h: 0.5, d: 4, material: 'sandstone' },

      // B Tunnels & Bombsite B
      { x: -16, y: 2.5, z: -12, w: 4, h: 5, d: 14, material: 'sandstone' },
      { x: -25, y: 2.5, z: 12, w: 10, h: 5, d: 2, material: 'sandstone' },
      { x: -24, y: 0.4, z: -26, w: 10, h: 0.8, d: 10, material: 'sandstone' },
      { x: -22, y: 1.8, z: -25, w: 2.4, h: 2.2, d: 2.4, material: 'crate' },
      { x: -27, y: 1.8, z: -28, w: 2.4, h: 2.2, d: 2.4, material: 'crate' },
      { x: -28, y: 1.1, z: -4, w: 3, h: 2.2, d: 3, material: 'crate' },

      // CT Mid & Spawn Cover
      { x: 0, y: 1.1, z: -22, w: 4, h: 2.2, d: 2.5, material: 'crate' },
      { x: -10, y: 2.5, z: -28, w: 3, h: 5, d: 8, material: 'sandstone' },
      { x: 10, y: 2.5, z: -28, w: 3, h: 5, d: 8, material: 'sandstone' },
    ],
  },

  warehouse: {
    id: 'warehouse',
    name: 'CuboWarehouse',
    subtitle: 'Almacén de Contenedores · Acción Rápida',
    skyColor: '#1E293B',
    fogColor: '#1E293B',
    ambientColor: '#94A3B8',
    sunColor: '#E2E8F0',
    bounds: { minX: -30, maxX: 30, minZ: -34, maxZ: 34 },
    floorMaterial: 'floor_concrete',
    spawnsCT: [
      { x: 0, y: 0, z: -28, yaw: Math.PI },
      { x: -6, y: 0, z: -28, yaw: Math.PI },
      { x: 6, y: 0, z: -28, yaw: Math.PI },
      { x: -12, y: 0, z: -26, yaw: Math.PI },
      { x: 12, y: 0, z: -26, yaw: Math.PI },
    ],
    spawnsT: [
      { x: 0, y: 0, z: 28, yaw: 0 },
      { x: -6, y: 0, z: 28, yaw: 0 },
      { x: 6, y: 0, z: 28, yaw: 0 },
      { x: -12, y: 0, z: 26, yaw: 0 },
      { x: 12, y: 0, z: 26, yaw: 0 },
    ],
    siteA: { x: 18, y: 0, z: -6, radius: 5 },
    siteB: { x: -18, y: 0, z: -6, radius: 5 },
    waypoints: [
      { x: 0, z: 16 },
      { x: 0, z: 0 },
      { x: 18, z: 12 },
      { x: 18, z: -6 },
      { x: -18, z: 12 },
      { x: -18, z: -6 },
      { x: 0, z: -18 },
    ],
    blocks: [
      { x: 0, y: 4, z: -34.5, w: 62, h: 8, d: 2, material: 'concrete' },
      { x: 0, y: 4, z: 34.5, w: 62, h: 8, d: 2, material: 'concrete' },
      { x: -30.5, y: 4, z: 0, w: 2, h: 8, d: 70, material: 'concrete' },
      { x: 30.5, y: 4, z: 0, w: 2, h: 8, d: 70, material: 'concrete' },

      // Blue & Orange Shipping Containers
      { x: -10, y: 1.6, z: 12, w: 4, h: 3.2, d: 10, material: 'metal_blue' },
      { x: 10, y: 1.6, z: 12, w: 4, h: 3.2, d: 10, material: 'metal_orange' },
      { x: -10, y: 1.6, z: -12, w: 4, h: 3.2, d: 10, material: 'metal_orange' },
      { x: 10, y: 1.6, z: -12, w: 4, h: 3.2, d: 10, material: 'metal_blue' },

      // Double stacked center container
      { x: 0, y: 1.6, z: 0, w: 10, h: 3.2, d: 4, material: 'metal_blue' },
      { x: 0, y: 4.8, z: 0, w: 6, h: 3.2, d: 4, material: 'metal_orange' },

      // Side cover crates
      { x: 20, y: 1.2, z: 0, w: 3, h: 2.4, d: 3, material: 'crate' },
      { x: -20, y: 1.2, z: 0, w: 3, h: 2.4, d: 3, material: 'crate' },
      { x: 0, y: 1.1, z: 20, w: 4, h: 2.2, d: 2.5, material: 'hazard' },
      { x: 0, y: 1.1, z: -20, w: 4, h: 2.2, d: 2.5, material: 'hazard' },
      { x: 21, y: 1.2, z: -14, w: 3, h: 2.4, d: 3, material: 'crate' },
      { x: -21, y: 1.2, z: -14, w: 3, h: 2.4, d: 3, material: 'crate' },
    ],
  },

  nuke: {
    id: 'nuke',
    name: 'Reactor Nuke',
    subtitle: 'Complejo Industrial · Silo Central',
    skyColor: '#64748B',
    fogColor: '#64748B',
    ambientColor: '#CBD5E1',
    sunColor: '#F8FAFC',
    bounds: { minX: -32, maxX: 32, minZ: -36, maxZ: 36 },
    floorMaterial: 'floor_concrete',
    spawnsCT: [
      { x: 0, y: 0, z: -30, yaw: Math.PI },
      { x: -6, y: 0, z: -30, yaw: Math.PI },
      { x: 6, y: 0, z: -30, yaw: Math.PI },
      { x: -10, y: 0, z: -28, yaw: Math.PI },
      { x: 10, y: 0, z: -28, yaw: Math.PI },
    ],
    spawnsT: [
      { x: 0, y: 0, z: 30, yaw: 0 },
      { x: -6, y: 0, z: 30, yaw: 0 },
      { x: 6, y: 0, z: 30, yaw: 0 },
      { x: -10, y: 0, z: 28, yaw: 0 },
      { x: 10, y: 0, z: 28, yaw: 0 },
    ],
    siteA: { x: 16, y: 0, z: -10, radius: 5 },
    siteB: { x: -16, y: 0, z: -10, radius: 5 },
    waypoints: [
      { x: 0, z: 20 },
      { x: 16, z: 12 },
      { x: 16, z: -10 },
      { x: -16, z: 12 },
      { x: -16, z: -10 },
      { x: 0, z: -22 },
    ],
    blocks: [
      { x: 0, y: 3.5, z: -36.5, w: 66, h: 7, d: 2, material: 'concrete' },
      { x: 0, y: 3.5, z: 36.5, w: 66, h: 7, d: 2, material: 'concrete' },
      { x: -32.5, y: 3.5, z: 0, w: 2, h: 7, d: 74, material: 'concrete' },
      { x: 32.5, y: 3.5, z: 0, w: 2, h: 7, d: 74, material: 'concrete' },

      // Central Silo Reactor Structure
      { x: 0, y: 4.5, z: 0, w: 9, h: 9, d: 9, material: 'silo' },
      { x: 0, y: 0.7, z: 6, w: 11, h: 1.4, d: 2, material: 'hazard' },
      { x: 0, y: 0.7, z: -6, w: 11, h: 1.4, d: 2, material: 'hazard' },

      // Reactor Buildings & Cover
      { x: -18, y: 2.5, z: 6, w: 8, h: 5, d: 4, material: 'brick' },
      { x: 18, y: 2.5, z: 6, w: 8, h: 5, d: 4, material: 'brick' },
      { x: -16, y: 1.3, z: -10, w: 3, h: 2.6, d: 3, material: 'metal_orange' },
      { x: 16, y: 1.3, z: -10, w: 3, h: 2.6, d: 3, material: 'metal_blue' },
      { x: -9, y: 1.1, z: -20, w: 4, h: 2.2, d: 2.5, material: 'concrete' },
      { x: 9, y: 1.1, z: -20, w: 4, h: 2.2, d: 2.5, material: 'concrete' },
      { x: -10, y: 1.1, z: 18, w: 4, h: 2.2, d: 2.5, material: 'crate' },
      { x: 10, y: 1.1, z: 18, w: 4, h: 2.2, d: 2.5, material: 'crate' },
    ],
  },
};

export interface ServerRoomSummary {
  id: string;
  name: string;
  region: string;
  mapId: MapId;
  mode: GameMode;
  playerCount: number;
  maxPlayers: number;
  fillBots: boolean;
  hasPassword: boolean;
  roundCT: number;
  roundT: number;
}
