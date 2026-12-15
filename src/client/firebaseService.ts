import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  setPersistence,
  browserLocalPersistence,
  signOut,
  onAuthStateChanged,
  type User,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
  where,
  getDocs,
  onSnapshot,
  writeBatch,
  serverTimestamp,
  runTransaction,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { CREATOR_EMAIL, SKINS, type WeaponId } from '../shared/gameData';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
auth.useDeviceLanguage();
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: { providerId?: string | null; email?: string | null }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((p) => ({
          providerId: p.providerId,
          email: p.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
testConnection();

export interface PlayerProfile {
  uid: string;
  username: string;
  mmr: number;
  xp: number;
  coins: number;
  wins: number;
  losses: number;
  kills: number;
  deaths: number;
  headshots: number;
  plants: number;
  defuses: number;
  clanId?: string;
  clanTag?: string;
  avatarUrl?: string;
  role?: 'player' | 'creator';
  tags?: string[];
  banned?: boolean;
  banReason?: string;
  equippedSkins: Record<string, string>;
  ownedSkins: string[];
  claimedRewards: string[];
  dailyMissions: {
    kills: number;
    headshots: number;
    wins: number;
    plantsOrDefuses: number;
    claimed: string[];
  };
}

export function isCreatorUser(user?: User | null): boolean {
  return Boolean(
    user?.email &&
      user.emailVerified &&
      user.email.toLowerCase() === CREATOR_EMAIL.toLowerCase()
  );
}

export function isCreatorProfile(profile?: PlayerProfile | null): boolean {
  if (profile?.role === 'creator') return true;
  if (auth.currentUser && profile?.uid === auth.currentUser.uid && isCreatorUser(auth.currentUser)) {
    return true;
  }
  return false;
}

export async function getAuthIdToken(): Promise<string | null> {
  if (!auth.currentUser) return null;
  try {
    return await auth.currentUser.getIdToken();
  } catch {
    return null;
  }
}

export function parseFriendlyAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string };
      if (parsed.error) {
        if (parsed.error.includes('Missing or insufficient permissions')) {
          return 'Permisos de Firestore rechazados al cargar tu perfil. Vuelve a iniciar sesión.';
        }
        return parsed.error;
      }
    } catch {}
  }
  return raw || 'No se pudo completar la conexión con Google.';
}

export type ClanRecruitRole = 'Creador de contenido' | 'Desarrollador' | 'Creador' | 'Editor' | 'Streamer';

export interface ClanDoc {
  id: string;
  name: string;
  tag: string;
  description: string;
  color: string;
  emblem: string;
  leaderId: string;
  memberCount: number;
  totalMmr: number;
  requiredRoles?: ClanRecruitRole[];
  memberLimit?: number;
  openRecruitment?: boolean;
}

export interface PromoCodeDoc {
  code: string;
  rewardCoins: number;
  maxRedemptions: number;
  redemptionCount: number;
  active: boolean;
  createdBy: string;
}

export interface ClanMemberDoc {
  uid: string;
  username: string;
  role: 'leader' | 'officer' | 'member';
  mmr: number;
}

export interface ClanMessageDoc {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt?: unknown;
}

export interface MatchRecordDoc {
  id: string;
  playerId: string;
  map: string;
  mode: string;
  won: boolean;
  kills: number;
  deaths: number;
  headshots: number;
  mmrDelta: number;
  coinsEarned: number;
}

const DEFAULT_EQUIPPED: Record<string, string> = {
  gloves: 'gloves_default',
  ak47: 'ak47_default',
  m4a1: 'm4a1_default',
  aug: 'aug_default',
  sg553: 'sg553_default',
  famas: 'famas_default',
  galil: 'galil_default',
  m249: 'm249_default',
  negev: 'negev_default',
  awp: 'awp_default',
  scar20: 'scar20_default',
  scout: 'scout_default',
  nova: 'nova_default',
  xm1014: 'xm1014_default',
  deagle: 'deagle_default',
  usp: 'usp_default',
  glock: 'glock_default',
  dualies: 'dualies_default',
  cz75: 'cz75_default',
  fiveseven: 'fiveseven_default',
  mac10: 'mac10_default',
  mp5: 'mp5_default',
  mp7: 'mp7_default',
  ump45: 'ump45_default',
  bizon: 'bizon_default',
  p90: 'p90_default',
  knife: 'knife_default',
  butterfly: 'butterfly_default',
  m9bayonet: 'm9bayonet_default',
  talon: 'talon_default',
};

const DEFAULT_OWNED = SKINS.filter((s) => s.price === 0).map((s) => s.id);

export function createDefaultGuestProfile(username = 'Operador'): PlayerProfile {
  return {
    uid: `guest_${Math.random().toString(36).slice(2, 9)}`,
    username,
    mmr: 1000,
    xp: 0,
    coins: 800,
    wins: 0,
    losses: 0,
    kills: 0,
    deaths: 0,
    headshots: 0,
    plants: 0,
    defuses: 0,
    avatarUrl: 'preset:ct_alpha',
    role: 'player',
    banned: false,
    equippedSkins: { ...DEFAULT_EQUIPPED },
    ownedSkins: [...DEFAULT_OWNED],
    claimedRewards: [],
    tags: [],
    dailyMissions: { kills: 0, headshots: 0, wins: 0, plantsOrDefuses: 0, claimed: [] },
  };
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function consumeGoogleRedirect(): Promise<User | null> {
  try {
    const res = await getRedirectResult(auth);
    return res?.user ?? null;
  } catch {
    return null;
  }
}

export async function loginWithGoogle(): Promise<User> {
  try {
    try {
      await setPersistence(auth, browserLocalPersistence);
    } catch {
      // Ignore storage persistence restriction in sandboxed frames
    }
    const res = await signInWithPopup(auth, googleProvider);
    return res.user;
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const msg = (err as { message?: string })?.message || '';
    if (code === 'auth/popup-blocked') {
      throw new Error('El navegador bloqueó la ventana emergente de Google. Usa "Acceso alternativo" o permite ventanas emergentes.');
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Cerraste la ventana de Google antes de completar el acceso.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error(`Este dominio (${window.location.hostname}) no está autorizado en Firebase Auth.`);
    }
    if (code === 'auth/missing-initial-state' || code === 'auth/web-storage-unsupported') {
      throw new Error('El navegador restringió el almacenamiento de sesión de la ventana emergente. Prueba el botón "Acceso alternativo" o abre en pestaña normal.');
    }
    const detail = code || msg ? ` (${code || msg.slice(0, 80)})` : '';
    throw new Error(`No se pudo iniciar sesión con Google${detail}.`);
  }
}

export async function loginWithGoogleRedirect(): Promise<void> {
  await signInWithRedirect(auth, googleProvider);
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

const inFlightProfileLoads = new Map<string, Promise<PlayerProfile>>();

export async function getOrCreatePlayerProfile(user: User, guestFallback?: PlayerProfile): Promise<PlayerProfile> {
  const existingPromise = inFlightProfileLoads.get(user.uid);
  if (existingPromise) return existingPromise;

  const task = (async (): Promise<PlayerProfile> => {
    const path = `players/${user.uid}`;
    const ref = doc(db, 'players', user.uid);
    const creatorAccount = isCreatorUser(user);
    try {
      const [snap, banSnap] = await Promise.all([
        getDoc(ref),
        getDoc(doc(db, 'bans', user.uid)).catch(() => null),
      ]);

      if (!creatorAccount && banSnap?.exists()) {
        const banData = banSnap.data() as { reason?: string };
        await signOut(auth).catch(() => {});
        throw new Error(`Tu cuenta está baneada de CuboStrike. Motivo: ${banData.reason || 'Infracción de reglas'}`);
      }

      if (snap.exists()) {
        const existing = snap.data() as PlayerProfile;
        if (!creatorAccount && existing.banned) {
          await signOut(auth).catch(() => {});
          throw new Error(`Tu cuenta está baneada de CuboStrike. Motivo: ${existing.banReason || 'Infracción de reglas'}`);
        }
        const mergedSkins = { ...DEFAULT_EQUIPPED, ...(existing.equippedSkins || {}) };
        const mergedOwned = Array.from(new Set([...DEFAULT_OWNED, ...(existing.ownedSkins || [])]));
        const resolvedRole: 'player' | 'creator' = creatorAccount ? 'creator' : existing.role === 'creator' ? 'creator' : 'player';
        const resolvedAvatar =
          existing.avatarUrl ||
          (guestFallback?.avatarUrl && guestFallback.avatarUrl !== 'preset:ct_alpha' ? guestFallback.avatarUrl : undefined) ||
          user.photoURL ||
          'preset:ct_alpha';

        if (creatorAccount && existing.role !== 'creator') {
          updateDoc(ref, { role: 'creator', updatedAt: serverTimestamp() }).catch(() => {});
        }

        return {
          ...existing,
          tags: Array.isArray(existing.tags) ? existing.tags : [],
          avatarUrl: resolvedAvatar,
          role: resolvedRole,
          banned: Boolean(existing.banned),
          equippedSkins: mergedSkins,
          ownedSkins: mergedOwned,
          claimedRewards: Array.isArray(existing.claimedRewards) ? existing.claimedRewards : [],
          dailyMissions: {
            kills: existing.dailyMissions?.kills ?? 0,
            headshots: existing.dailyMissions?.headshots ?? 0,
            wins: existing.dailyMissions?.wins ?? 0,
            plantsOrDefuses: existing.dailyMissions?.plantsOrDefuses ?? 0,
            claimed: Array.isArray(existing.dailyMissions?.claimed) ? existing.dailyMissions.claimed : [],
          },
        };
      }

      const rawName = (user.displayName || guestFallback?.username || 'Operador')
        .replace(/[^a-zA-Z0-9 _\-áéíóúÁÉÍÓÚñÑ]/g, '')
        .trim()
        .slice(0, 20);
      const cleanName = rawName.length >= 2 ? rawName : 'Operador';

      const newProfile: PlayerProfile = {
        uid: user.uid,
        username: cleanName,
        mmr: Math.max(0, Math.min(10000, Math.round(guestFallback?.mmr ?? 1000))),
        xp: Math.max(0, Math.min(10000000, Math.round(guestFallback?.xp ?? 0))),
        coins: Math.max(900, Math.min(1000000, Math.round(guestFallback?.coins ?? 900))),
        wins: Math.max(0, Math.round(guestFallback?.wins ?? 0)),
        losses: Math.max(0, Math.round(guestFallback?.losses ?? 0)),
        kills: Math.max(0, Math.round(guestFallback?.kills ?? 0)),
        deaths: Math.max(0, Math.round(guestFallback?.deaths ?? 0)),
        headshots: Math.max(0, Math.round(guestFallback?.headshots ?? 0)),
        plants: Math.max(0, Math.round(guestFallback?.plants ?? 0)),
        defuses: Math.max(0, Math.round(guestFallback?.defuses ?? 0)),
        avatarUrl: (user.photoURL || guestFallback?.avatarUrl || 'preset:ct_alpha').slice(0, 47000),
        role: creatorAccount ? 'creator' : 'player',
        banned: false,
        equippedSkins: { ...DEFAULT_EQUIPPED, ...(guestFallback?.equippedSkins || {}) },
        ownedSkins: Array.from(new Set([...DEFAULT_OWNED, ...(guestFallback?.ownedSkins || [])])).slice(0, 450),
        claimedRewards: (guestFallback?.claimedRewards ?? []).slice(0, 30),
        tags: [],
        dailyMissions: {
          kills: Math.max(0, Math.round(guestFallback?.dailyMissions?.kills ?? 0)),
          headshots: Math.max(0, Math.round(guestFallback?.dailyMissions?.headshots ?? 0)),
          wins: Math.max(0, Math.round(guestFallback?.dailyMissions?.wins ?? 0)),
          plantsOrDefuses: Math.max(0, Math.round(guestFallback?.dailyMissions?.plantsOrDefuses ?? 0)),
          claimed: Array.isArray(guestFallback?.dailyMissions?.claimed) ? guestFallback.dailyMissions.claimed : [],
        },
      };

      await setDoc(ref, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return newProfile;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Tu cuenta está baneada')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.GET, path);
    } finally {
      inFlightProfileLoads.delete(user.uid);
    }
  })();

  inFlightProfileLoads.set(user.uid, task);
  return task;
}

export async function savePlayerProfile(profile: PlayerProfile, patch: Partial<PlayerProfile>): Promise<void> {
  if (!auth.currentUser) return;
  const path = `players/${auth.currentUser.uid}`;
  const ref = doc(db, 'players', auth.currentUser.uid);
  try {
    const safePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.username !== undefined) safePatch.username = patch.username.trim().slice(0, 24) || 'Operador';
    if (patch.mmr !== undefined) safePatch.mmr = Math.max(0, Math.min(10000, Math.round(patch.mmr)));
    if (patch.xp !== undefined) safePatch.xp = Math.max(0, Math.min(10000000, Math.round(patch.xp)));
    if (patch.coins !== undefined) safePatch.coins = Math.max(0, Math.min(1000000, Math.round(patch.coins)));
    if (patch.wins !== undefined) safePatch.wins = Math.max(0, Math.round(patch.wins));
    if (patch.losses !== undefined) safePatch.losses = Math.max(0, Math.round(patch.losses));
    if (patch.kills !== undefined) safePatch.kills = Math.max(0, Math.round(patch.kills));
    if (patch.deaths !== undefined) safePatch.deaths = Math.max(0, Math.round(patch.deaths));
    if (patch.headshots !== undefined) safePatch.headshots = Math.max(0, Math.round(patch.headshots));
    if (patch.plants !== undefined) safePatch.plants = Math.max(0, Math.round(patch.plants));
    if (patch.defuses !== undefined) safePatch.defuses = Math.max(0, Math.round(patch.defuses));
    if (patch.avatarUrl !== undefined) safePatch.avatarUrl = patch.avatarUrl.slice(0, 47500);
    if (patch.equippedSkins !== undefined) safePatch.equippedSkins = patch.equippedSkins;
    if (patch.ownedSkins !== undefined) safePatch.ownedSkins = patch.ownedSkins.slice(0, 450);
    if (patch.claimedRewards !== undefined) safePatch.claimedRewards = patch.claimedRewards.slice(0, 30);
    if (patch.dailyMissions !== undefined) safePatch.dailyMissions = patch.dailyMissions;
    if (patch.clanId !== undefined) safePatch.clanId = patch.clanId.slice(0, 64);
    if (patch.clanTag !== undefined) safePatch.clanTag = patch.clanTag.slice(0, 6);

    await updateDoc(ref, safePatch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function fetchAllPlayersForCreator(): Promise<PlayerProfile[]> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) return [];
  const path = 'players';
  try {
    const q = query(collection(db, 'players'), orderBy('mmr', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PlayerProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function banPlayerInDb(targetUid: string, targetUsername: string, reason: string): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador verificado puede banear jugadores.');
  }
  const cleanReason = reason.trim().slice(0, 200) || 'Infracción de normas de CuboStrike';
  const batch = writeBatch(db);
  batch.set(doc(db, 'bans', targetUid), {
    uid: targetUid,
    username: targetUsername.slice(0, 24) || 'Operador',
    reason: cleanReason,
    bannedBy: auth.currentUser.uid,
    bannedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'players', targetUid), {
    banned: true,
    banReason: cleanReason,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bans/${targetUid}`);
  }
}

export async function unbanPlayerInDb(targetUid: string): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador verificado puede desbanear jugadores.');
  }
  const batch = writeBatch(db);
  batch.delete(doc(db, 'bans', targetUid));
  batch.update(doc(db, 'players', targetUid), {
    banned: false,
    banReason: '',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `bans/${targetUid}`);
  }
}

export async function grantPlayerTagsInDb(targetUid: string, tags: string[]): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador verificado puede asignar etiquetas.');
  }
  const allowed = new Set<ClanRecruitRole>([
    'Creador de contenido', 'Desarrollador', 'Creador', 'Editor', 'Streamer',
  ]);
  const cleanTags = Array.from(new Set(tags.filter((tag): tag is ClanRecruitRole => allowed.has(tag as ClanRecruitRole)))).slice(0, 8);
  try {
    await updateDoc(doc(db, 'players', targetUid), { tags: cleanTags, updatedAt: serverTimestamp() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${targetUid}`);
  }
}

export async function createPromoCode(code: string, rewardCoins: number, maxRedemptions: number): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador verificado puede crear códigos.');
  }
  const cleanCode = code.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
  const reward = Math.max(1, Math.min(25000, Math.round(rewardCoins)));
  const maxUses = Math.max(1, Math.min(10000, Math.round(maxRedemptions)));
  if (cleanCode.length < 3) throw new Error('El código debe tener al menos 3 caracteres.');
  const codeRef = doc(db, 'promoCodes', cleanCode);
  try {
    await runTransaction(db, async (tx) => {
      const current = await tx.get(codeRef);
      if (current.exists()) throw new Error('Ese código ya existe. Elige otro.');
      tx.set(codeRef, {
        code: cleanCode, rewardCoins: reward,
        maxRedemptions: maxUses, redemptionCount: 0,
        active: true, createdBy: auth.currentUser!.uid,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.startsWith('{')) throw err;
    handleFirestoreError(err, OperationType.CREATE, `promoCodes/${cleanCode}`);
  }
}

export async function redeemPromoCode(code: string): Promise<{ rewardCoins: number; newBalance: number }> {
  if (!auth.currentUser) throw new Error('Inicia sesión con Google para canjear códigos.');
  const uid = auth.currentUser.uid;
  const cleanCode = code.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 20);
  if (cleanCode.length < 3) throw new Error('Introduce un código válido.');
  const codeRef = doc(db, 'promoCodes', cleanCode);
  const redemptionRef = doc(db, 'promoCodes', cleanCode, 'redemptions', uid);
  const playerRef = doc(db, 'players', uid);
  let result = { rewardCoins: 0, newBalance: 0 };
  try {
    await runTransaction(db, async (tx) => {
      const [codeSnap, redemptionSnap, playerSnap] = await Promise.all([
        tx.get(codeRef), tx.get(redemptionRef), tx.get(playerRef),
      ]);
      if (!codeSnap.exists()) throw new Error('Ese código no existe.');
      if (redemptionSnap.exists()) throw new Error('Ya has canjeado este código.');
      if (!playerSnap.exists()) throw new Error('No se encontró tu perfil.');
      const promo = codeSnap.data() as PromoCodeDoc;
      const used = Math.max(0, Number(promo.redemptionCount) || 0);
      const maximum = Math.max(0, Number(promo.maxRedemptions) || 0);
      if (!promo.active) throw new Error('Este código está desactivado.');
      if (used >= maximum) throw new Error('Este código ya alcanzó su límite de canjeos.');
      const reward = Math.max(0, Math.min(25000, Number(promo.rewardCoins) || 0));
      if (reward <= 0) throw new Error('Este código no tiene una recompensa válida.');
      const balance = Math.max(0, Number(playerSnap.data().coins) || 0);
      const nextBalance = Math.min(1000000, balance + reward);
      tx.update(codeRef, { redemptionCount: used + 1, updatedAt: serverTimestamp() });
      tx.set(redemptionRef, { uid, coins: reward, redeemedAt: serverTimestamp() });
      tx.update(playerRef, { coins: nextBalance, updatedAt: serverTimestamp() });
      result = { rewardCoins: reward, newBalance: nextBalance };
    });
    return result;
  } catch (err) {
    if (err instanceof Error && !err.message.startsWith('{')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `promoCodes/${cleanCode}`);
  }
}

export async function grantPlayerResourcesInDb(
  targetUid: string,
  patch: { coins?: number; mmr?: number; ownedSkins?: string[] }
): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador verificado puede otorgar recompensas.');
  }
  const path = `players/${targetUid}`;
  const updateData: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.coins !== undefined) updateData.coins = Math.max(0, Math.min(1000000, Math.round(patch.coins)));
  if (patch.mmr !== undefined) updateData.mmr = Math.max(0, Math.min(10000, Math.round(patch.mmr)));
  if (patch.ownedSkins !== undefined) updateData.ownedSkins = patch.ownedSkins.slice(0, 450);
  try {
    await updateDoc(doc(db, 'players', targetUid), updateData);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function recordMatchResult(
  profile: PlayerProfile,
  data: {
    map: string;
    mode: string;
    won: boolean;
    kills: number;
    deaths: number;
    headshots: number;
    plants: number;
    defuses: number;
    mmrDelta: number;
    coinsEarned: number;
    xpEarned: number;
  }
): Promise<PlayerProfile> {
  const nextProfile: PlayerProfile = {
    ...profile,
    mmr: Math.max(0, Math.min(10000, profile.mmr + data.mmrDelta)),
    xp: profile.xp + data.xpEarned,
    coins: Math.min(1000000, profile.coins + data.coinsEarned),
    wins: profile.wins + (data.won ? 1 : 0),
    losses: profile.losses + (data.won ? 0 : 1),
    kills: profile.kills + data.kills,
    deaths: profile.deaths + data.deaths,
    headshots: profile.headshots + data.headshots,
    plants: profile.plants + data.plants,
    defuses: profile.defuses + data.defuses,
    dailyMissions: {
      ...profile.dailyMissions,
      kills: profile.dailyMissions.kills + data.kills,
      headshots: profile.dailyMissions.headshots + data.headshots,
      wins: profile.dailyMissions.wins + (data.won ? 1 : 0),
      plantsOrDefuses: profile.dailyMissions.plantsOrDefuses + data.plants + data.defuses,
    },
  };

  if (auth.currentUser) {
    try {
      await savePlayerProfile(profile, nextProfile);
      const matchId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'matches', matchId), {
        id: matchId,
        playerId: auth.currentUser.uid,
        map: data.map.slice(0, 32),
        mode: data.mode.slice(0, 32),
        won: data.won,
        kills: data.kills,
        deaths: data.deaths,
        headshots: data.headshots,
        mmrDelta: data.mmrDelta,
        coinsEarned: data.coinsEarned,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      console.warn('No se pudo guardar el historial de partida en la nube:', err);
    }
  }
  return nextProfile;
}

export async function fetchLeaderboard(): Promise<PlayerProfile[]> {
  if (!auth.currentUser) return [];
  const path = 'players';
  try {
    const q = query(collection(db, 'players'), orderBy('mmr', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PlayerProfile);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchMyMatches(): Promise<MatchRecordDoc[]> {
  if (!auth.currentUser) return [];
  const path = 'matches';
  try {
    const q = query(
      collection(db, 'matches'),
      where('playerId', '==', auth.currentUser.uid),
      orderBy('createdAt', 'desc'),
      limit(15)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as MatchRecordDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

// --- Clans API ---
const ALLOWED_CLAN_ROLES: ClanRecruitRole[] = [
  'Creador de contenido', 'Desarrollador', 'Creador', 'Editor', 'Streamer',
];

function normalizeClan(data: Record<string, unknown>): ClanDoc {
  return {
    ...data,
    requiredRoles: Array.isArray(data.requiredRoles)
      ? data.requiredRoles.filter((role): role is ClanRecruitRole => ALLOWED_CLAN_ROLES.includes(role as ClanRecruitRole))
      : [],
    memberLimit: Math.max(1, Math.min(50, Number(data.memberLimit) || 50)),
    openRecruitment: data.openRecruitment !== false,
  } as ClanDoc;
}

export async function fetchClans(): Promise<ClanDoc[]> {
  if (!auth.currentUser) return [];
  const path = 'clans';
  try {
    const q = query(collection(db, 'clans'), orderBy('totalMmr', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => normalizeClan(d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function fetchClanById(clanId: string): Promise<ClanDoc | null> {
  if (!auth.currentUser || !clanId) return null;
  try {
    const snap = await getDoc(doc(db, 'clans', clanId));
    return snap.exists() ? normalizeClan(snap.data()) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `clans/${clanId}`);
  }
}

export async function createClan(
  profile: PlayerProfile,
  input: {
    name: string; tag: string; description: string; color: string; emblem: string;
    requiredRoles?: ClanRecruitRole[]; memberLimit?: number; openRecruitment?: boolean;
  }
): Promise<ClanDoc> {
  if (!auth.currentUser) throw new Error('Inicia sesión con Google para crear un clan.');
  const uid = auth.currentUser.uid;
  const clanId = `clan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const tag = input.tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const name = input.name.trim().slice(0, 28);
  if (name.length < 3 || tag.length < 2) throw new Error('Revisa el nombre y la etiqueta del clan.');
  const requiredRoles = Array.from(new Set((input.requiredRoles || []).filter((r) => ALLOWED_CLAN_ROLES.includes(r)))).slice(0, 5);
  const memberLimit = Math.max(5, Math.min(50, Math.round(input.memberLimit || 25)));
  const clanRef = doc(db, 'clans', clanId);
  const playerRef = doc(db, 'players', uid);
  const memberRef = doc(db, 'clans', clanId, 'members', uid);
  const clanData: ClanDoc = {
    id: clanId, name, tag, description: input.description.trim().slice(0, 160) || 'Clan de CuboStrike',
    color: input.color, emblem: input.emblem, leaderId: uid,
    memberCount: 1, totalMmr: profile.mmr, requiredRoles, memberLimit,
    openRecruitment: input.openRecruitment !== false,
  };
  try {
    await runTransaction(db, async (tx) => {
      const playerSnap = await tx.get(playerRef);
      if (!playerSnap.exists()) throw new Error('No se encontró tu perfil. Vuelve a iniciar sesión.');
      if (playerSnap.data().clanId) throw new Error('Ya perteneces a un clan. Sal de él antes de crear otro.');
      tx.set(clanRef, { ...clanData, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      tx.set(memberRef, {
        uid, username: profile.username.slice(0, 24), role: 'leader',
        mmr: profile.mmr, joinedAt: serverTimestamp(),
      });
      tx.update(playerRef, { clanId, clanTag: tag, updatedAt: serverTimestamp() });
    });
    return clanData;
  } catch (err) {
    if (err instanceof Error && !err.message.startsWith('{')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `clans/${clanId}`);
  }
}

export async function joinClan(profile: PlayerProfile, clan: ClanDoc): Promise<void> {
  if (!auth.currentUser) throw new Error('Inicia sesión con Google para unirte a un clan.');
  const uid = auth.currentUser.uid;
  const clanRef = doc(db, 'clans', clan.id);
  const playerRef = doc(db, 'players', uid);
  const memberRef = doc(db, 'clans', clan.id, 'members', uid);
  try {
    await runTransaction(db, async (tx) => {
      const [clanSnap, playerSnap, memberSnap] = await Promise.all([
        tx.get(clanRef), tx.get(playerRef), tx.get(memberRef),
      ]);
      if (!clanSnap.exists() || !playerSnap.exists()) throw new Error('El clan o tu perfil ya no existe.');
      if (memberSnap.exists()) throw new Error('Ya eres miembro de este clan.');
      const latest = clanSnap.data() as ClanDoc;
      const playerData = playerSnap.data();
      if (playerData.clanId) throw new Error('Ya perteneces a otro clan. Sal de él antes de unirte.');
      if (latest.openRecruitment === false) throw new Error('Este clan no está aceptando nuevos miembros.');
      const memberLimit = Math.max(1, Math.min(50, Number(latest.memberLimit) || 50));
      if ((Number(latest.memberCount) || 0) >= memberLimit) throw new Error('Este clan ha alcanzado su límite de miembros.');
      const requiredRoles = Array.isArray(latest.requiredRoles) ? latest.requiredRoles : [];
      const tags = Array.isArray(playerData.tags) ? playerData.tags : (profile.tags || []);
      if (requiredRoles.length && !requiredRoles.some((role) => tags.includes(role))) {
        throw new Error(`Este clan busca: ${requiredRoles.join(', ')}. Tu perfil todavía no tiene una de esas etiquetas.`);
      }
      tx.set(memberRef, {
        uid, username: profile.username.slice(0, 24), role: 'member',
        mmr: profile.mmr, joinedAt: serverTimestamp(),
      });
      tx.update(clanRef, {
        memberCount: (Number(latest.memberCount) || 0) + 1,
        totalMmr: (Number(latest.totalMmr) || 0) + profile.mmr,
        updatedAt: serverTimestamp(),
      });
      tx.update(playerRef, { clanId: clan.id, clanTag: latest.tag, updatedAt: serverTimestamp() });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.startsWith('{')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `clans/${clan.id}`);
  }
}

export async function leaveClan(profile: PlayerProfile, clan: ClanDoc): Promise<void> {
  if (!auth.currentUser) return;
  const uid = auth.currentUser.uid;
  const clanRef = doc(db, 'clans', clan.id);
  const playerRef = doc(db, 'players', uid);
  const memberRef = doc(db, 'clans', clan.id, 'members', uid);
  try {
    // Firestore transactions read document references, not collection queries.
    // Fetch potential successors first, then validate the selected member inside
    // the transaction before transferring leadership.
    const candidatesQuery = query(
      collection(db, 'clans', clan.id, 'members'),
      orderBy('mmr', 'desc'),
      limit(50)
    );
    const candidatesSnap = await getDocs(candidatesQuery);
    const candidateIds = candidatesSnap.docs
      .map((entry) => entry.id)
      .filter((memberId) => memberId !== uid);

    await runTransaction(db, async (tx) => {
      const [clanSnap, memberSnap, playerSnap] = await Promise.all([
        tx.get(clanRef), tx.get(memberRef), tx.get(playerRef),
      ]);
      if (!playerSnap.exists()) throw new Error('No se encontró tu perfil.');
      if (!clanSnap.exists() || !memberSnap.exists()) {
        tx.update(playerRef, { clanId: '', clanTag: '', updatedAt: serverTimestamp() });
        return;
      }
      const latest = clanSnap.data() as ClanDoc;
      const leavingMmr = Number(memberSnap.data().mmr) || profile.mmr;
      let successorId: string | null = null;
      if (latest.leaderId === uid && latest.memberCount > 1) {
        successorId = candidateIds[0] || null;
        if (!successorId) throw new Error('No se pudo transferir el liderazgo. Inténtalo otra vez.');
        const successorRef = doc(db, 'clans', clan.id, 'members', successorId);
        const successorSnap = await tx.get(successorRef);
        if (!successorSnap.exists()) {
          throw new Error('El posible sucesor ya no pertenece al clan. Vuelve a intentarlo.');
        }
        tx.update(successorRef, { role: 'leader' });
      }
      tx.delete(memberRef);
      if (latest.memberCount <= 1 && latest.leaderId === uid) {
        tx.delete(clanRef);
      } else {
        tx.update(clanRef, {
          ...(successorId ? { leaderId: successorId } : {}),
          memberCount: Math.max(1, latest.memberCount - 1),
          totalMmr: Math.max(0, latest.totalMmr - leavingMmr),
          updatedAt: serverTimestamp(),
        });
      }
      tx.update(playerRef, { clanId: '', clanTag: '', updatedAt: serverTimestamp() });
    });
  } catch (err) {
    if (err instanceof Error && !err.message.startsWith('{')) throw err;
    handleFirestoreError(err, OperationType.WRITE, `clans/${clan.id}`);
  }
}

export async function fetchClanMembers(clanId: string): Promise<ClanMemberDoc[]> {
  if (!auth.currentUser) return [];
  const path = `clans/${clanId}/members`;
  try {
    const q = query(collection(db, 'clans', clanId, 'members'), orderBy('mmr', 'desc'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClanMemberDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export function subscribeClanMessages(clanId: string, cb: (msgs: ClanMessageDoc[]) => void): Unsubscribe {
  const path = `clans/${clanId}/messages`;
  const q = query(collection(db, 'clans', clanId, 'messages'), orderBy('createdAt', 'asc'), limit(40));
  return onSnapshot(q, (snap) => {
    cb(snap.docs.map((d) => d.data() as ClanMessageDoc));
  }, (err) => {
    handleFirestoreError(err, OperationType.LIST, path);
  });
}

export async function sendClanMessage(clanId: string, profile: PlayerProfile, text: string): Promise<void> {
  if (!auth.currentUser || !text.trim()) return;
  const cleanText = text.trim().slice(0, 300);
  const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `clans/${clanId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'clans', clanId, 'messages', msgId), {
      id: msgId, authorId: auth.currentUser.uid,
      authorName: profile.username.slice(0, 24), text: cleanText,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export function equipSkinHelper(profile: PlayerProfile, weaponId: WeaponId, skinId: string): PlayerProfile {
  return {
    ...profile,
    equippedSkins: {
      ...profile.equippedSkins,
      [weaponId]: skinId,
    },
  };
}
