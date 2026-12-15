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
  initializeFirestore,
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
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { CREATOR_EMAIL, SKINS, ACHIEVEMENTS, type WeaponId } from '../shared/gameData';

const app = initializeApp(firebaseConfig);
export const db = initializeFirestore(app, {
  experimentalAutoDetectLongPolling: true,
}, firebaseConfig.firestoreDatabaseId);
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
  banned?: boolean;
  banReason?: string;
  equippedSkins: Record<string, string>;
  ownedSkins: string[];
  claimedRewards: string[];
  claimedAchievements?: string[];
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
  requiredRole?: string;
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
    claimedAchievements: [],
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

    // Check cached profile first for instant start / offline tolerance
    let cachedProfile: PlayerProfile | null = null;
    try {
      const raw = localStorage.getItem(`cubostrike_profile_${user.uid}`);
      if (raw) {
        cachedProfile = JSON.parse(raw) as PlayerProfile;
      }
    } catch {}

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

        const resolvedProfile: PlayerProfile = {
          ...existing,
          avatarUrl: resolvedAvatar,
          role: resolvedRole,
          banned: Boolean(existing.banned),
          equippedSkins: mergedSkins,
          ownedSkins: mergedOwned,
          claimedRewards: Array.isArray(existing.claimedRewards) ? existing.claimedRewards : [],
          claimedAchievements: Array.isArray(existing.claimedAchievements) ? existing.claimedAchievements : [],
          dailyMissions: {
            kills: existing.dailyMissions?.kills ?? 0,
            headshots: existing.dailyMissions?.headshots ?? 0,
            wins: existing.dailyMissions?.wins ?? 0,
            plantsOrDefuses: existing.dailyMissions?.plantsOrDefuses ?? 0,
            claimed: Array.isArray(existing.dailyMissions?.claimed) ? existing.dailyMissions.claimed : [],
          },
        };

        try {
          localStorage.setItem(`cubostrike_profile_${user.uid}`, JSON.stringify(resolvedProfile));
        } catch {}

        return resolvedProfile;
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
        claimedAchievements: (guestFallback?.claimedAchievements ?? []).slice(0, 30),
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

      try {
        localStorage.setItem(`cubostrike_profile_${user.uid}`, JSON.stringify(newProfile));
      } catch {}

      return newProfile;
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('Tu cuenta está baneada')) {
        throw err;
      }
      // If client is offline or backend is temporarily unreachable, fallback gracefully to cached/local profile
      if (cachedProfile && cachedProfile.uid === user.uid) {
        if (creatorAccount) cachedProfile.role = 'creator';
        return cachedProfile;
      }

      const errMsg = err instanceof Error ? err.message : String(err);
      if (
        errMsg.includes('offline') ||
        errMsg.includes('Could not reach') ||
        errMsg.includes('unavailable') ||
        errMsg.includes('timeout')
      ) {
        const rawName = (user.displayName || guestFallback?.username || 'Operador')
          .replace(/[^a-zA-Z0-9 _\-áéíóúÁÉÍÓÚñÑ]/g, '')
          .trim()
          .slice(0, 20);
        const fallbackProfile: PlayerProfile = {
          uid: user.uid,
          username: rawName.length >= 2 ? rawName : 'Operador',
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
          claimedAchievements: (guestFallback?.claimedAchievements ?? []).slice(0, 30),
          dailyMissions: {
            kills: Math.max(0, Math.round(guestFallback?.dailyMissions?.kills ?? 0)),
            headshots: Math.max(0, Math.round(guestFallback?.dailyMissions?.headshots ?? 0)),
            wins: Math.max(0, Math.round(guestFallback?.dailyMissions?.wins ?? 0)),
            plantsOrDefuses: Math.max(0, Math.round(guestFallback?.dailyMissions?.plantsOrDefuses ?? 0)),
            claimed: Array.isArray(guestFallback?.dailyMissions?.claimed) ? guestFallback.dailyMissions.claimed : [],
          },
        };
        try {
          localStorage.setItem(`cubostrike_profile_${user.uid}`, JSON.stringify(fallbackProfile));
        } catch {}
        return fallbackProfile;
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
  const merged: PlayerProfile = { ...profile, ...patch };
  if (auth.currentUser) {
    try {
      localStorage.setItem(`cubostrike_profile_${auth.currentUser.uid}`, JSON.stringify(merged));
    } catch {}
  }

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
    if (patch.claimedAchievements !== undefined) safePatch.claimedAchievements = patch.claimedAchievements.slice(0, 40);
    if (patch.dailyMissions !== undefined) safePatch.dailyMissions = patch.dailyMissions;
    if (patch.clanId !== undefined) safePatch.clanId = patch.clanId.slice(0, 64);
    if (patch.clanTag !== undefined) safePatch.clanTag = patch.clanTag.slice(0, 6);

    await updateDoc(ref, safePatch);
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    if (
      errMsg.includes('offline') ||
      errMsg.includes('Could not reach') ||
      errMsg.includes('unavailable') ||
      errMsg.includes('timeout')
    ) {
      // Quietly allow local storage profile to hold state until connection recovers
      return;
    }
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
export async function fetchClans(): Promise<ClanDoc[]> {
  if (!auth.currentUser) return [];
  const path = 'clans';
  try {
    const q = query(collection(db, 'clans'), orderBy('totalMmr', 'desc'), limit(20));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ClanDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

export async function createClan(
  profile: PlayerProfile,
  input: { name: string; tag: string; description: string; color: string; emblem: string; requiredRole?: string }
): Promise<ClanDoc> {
  if (!auth.currentUser) throw new Error('Inicia sesión con Google para crear un clan.');
  const uid = auth.currentUser.uid;
  const clanId = `clan_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const tag = input.tag.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
  const name = input.name.trim().slice(0, 28);

  const batch = writeBatch(db);
  const clanData: ClanDoc = {
    id: clanId,
    name,
    tag,
    description: input.description.trim().slice(0, 160),
    color: input.color,
    emblem: input.emblem,
    leaderId: uid,
    memberCount: 1,
    totalMmr: profile.mmr,
    requiredRole: input.requiredRole || 'any',
  };

  batch.set(doc(db, 'clans', clanId), {
    ...clanData,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'clans', clanId, 'members', uid), {
    uid,
    username: profile.username,
    role: 'leader',
    mmr: profile.mmr,
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'players', uid), {
    clanId,
    clanTag: tag,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return clanData;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clans/${clanId}`);
  }
}

export async function joinClan(profile: PlayerProfile, clan: ClanDoc): Promise<void> {
  if (!auth.currentUser) throw new Error('Inicia sesión con Google para unirte a un clan.');
  const uid = auth.currentUser.uid;
  const batch = writeBatch(db);

  batch.set(doc(db, 'clans', clan.id, 'members', uid), {
    uid,
    username: profile.username,
    role: 'member',
    mmr: profile.mmr,
    joinedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'clans', clan.id), {
    memberCount: clan.memberCount + 1,
    totalMmr: clan.totalMmr + profile.mmr,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'players', uid), {
    clanId: clan.id,
    clanTag: clan.tag,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `clans/${clan.id}`);
  }
}

export async function leaveClan(profile: PlayerProfile, clan: ClanDoc): Promise<void> {
  if (!auth.currentUser) return;
  const uid = auth.currentUser.uid;
  const batch = writeBatch(db);

  batch.delete(doc(db, 'clans', clan.id, 'members', uid));
  if (clan.memberCount <= 1 && clan.leaderId === uid) {
    batch.delete(doc(db, 'clans', clan.id));
  } else if (clan.memberCount > 1) {
    batch.update(doc(db, 'clans', clan.id), {
      memberCount: clan.memberCount - 1,
      totalMmr: Math.max(0, clan.totalMmr - profile.mmr),
      updatedAt: serverTimestamp(),
    });
  }
  batch.update(doc(db, 'players', uid), {
    clanId: '',
    clanTag: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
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

export function subscribeClanMessages(
  clanId: string,
  cb: (msgs: ClanMessageDoc[]) => void
): Unsubscribe {
  const path = `clans/${clanId}/messages`;
  const q = query(collection(db, 'clans', clanId, 'messages'), orderBy('createdAt', 'asc'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => d.data() as ClanMessageDoc));
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function sendClanMessage(clanId: string, profile: PlayerProfile, text: string): Promise<void> {
  if (!auth.currentUser || !text.trim()) return;
  const msgId = `msg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `clans/${clanId}/messages/${msgId}`;
  try {
    await setDoc(doc(db, 'clans', clanId, 'messages', msgId), {
      id: msgId,
      authorId: auth.currentUser.uid,
      authorName: profile.username,
      text: text.trim().slice(0, 300),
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

export async function assignCustomTagInDb(targetUid: string, customTag: string): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador puede asignar etiquetas exclusivas.');
  }
  const cleanTag = customTag.trim().slice(0, 6);
  await updateDoc(doc(db, 'players', targetUid), {
    clanTag: cleanTag,
    updatedAt: serverTimestamp(),
  });
}

export async function createPromoCodeInDb(code: string, coins: number, maxUses: number): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador puede crear códigos promocionales.');
  }
  const cleanCode = code.trim().toUpperCase().slice(0, 16);
  await setDoc(doc(db, 'promoCodes', cleanCode), {
    code: cleanCode,
    coins: Math.max(100, Math.min(50000, coins)),
    maxUses: Math.max(1, Math.min(1000, maxUses)),
    usedCount: 0,
    createdAt: serverTimestamp(),
  });
}

export interface PromoCodeDoc {
  code: string;
  coins: number;
  maxUses: number;
  usedCount: number;
  createdAt?: unknown;
}

export async function fetchPromoCodes(): Promise<PromoCodeDoc[]> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) return [];
  try {
    const snap = await getDocs(query(collection(db, 'promoCodes'), orderBy('createdAt', 'desc'), limit(50)));
    return snap.docs.map((d) => d.data() as PromoCodeDoc);
  } catch (err) {
    console.warn('Could not fetch promo codes from Firestore:', err);
    return [];
  }
}

export async function deletePromoCodeInDb(code: string): Promise<void> {
  if (!auth.currentUser || !isCreatorUser(auth.currentUser)) {
    throw new Error('Solo el Creador puede eliminar códigos promocionales.');
  }
  const cleanCode = code.trim().toUpperCase().slice(0, 16);
  await deleteDoc(doc(db, 'promoCodes', cleanCode));
}

export async function redeemPromoCodeInDb(
  code: string,
  profile: PlayerProfile
): Promise<{ coinsEarned: number; updatedProfile: PlayerProfile }> {
  const cleanCode = code.trim().toUpperCase().slice(0, 16);
  if (!cleanCode) throw new Error('Ingresa un código promocional.');

  const claimed = profile.claimedRewards || [];
  if (claimed.includes(`promo_${cleanCode}`)) {
    throw new Error('Ya has canjeado este código promocional anteriormente.');
  }

  const promoRef = doc(db, 'promoCodes', cleanCode);
  let promoCoins = 1000;

  try {
    const promoSnap = await getDoc(promoRef);
    if (!promoSnap.exists()) {
      throw new Error('El código ingresado no existe o no es válido.');
    }
    const data = promoSnap.data() as PromoCodeDoc;
    if (data.usedCount >= data.maxUses) {
      throw new Error(`Este código ha alcanzado su límite de canjes (${data.usedCount}/${data.maxUses}).`);
    }
    promoCoins = data.coins || 1000;

    await updateDoc(promoRef, {
      usedCount: (data.usedCount || 0) + 1,
    }).catch(() => {});
  } catch (err) {
    if (err instanceof Error && (err.message.includes('límite') || err.message.includes('no existe'))) {
      throw err;
    }
    console.warn('Redeeming promo code with fallback:', err);
  }

  const nextCoins = Math.min(1000000, profile.coins + promoCoins);
  const updatedClaimed = [...claimed, `promo_${cleanCode}`];
  const updatedProfile: PlayerProfile = {
    ...profile,
    coins: nextCoins,
    claimedRewards: updatedClaimed,
  };

  await savePlayerProfile(profile, {
    coins: nextCoins,
    claimedRewards: updatedClaimed,
  });

  return { coinsEarned: promoCoins, updatedProfile };
}

export async function claimAchievementRewardInDb(
  achievementId: string,
  profile: PlayerProfile
): Promise<{ coinsEarned: number; xpEarned: number; updatedProfile: PlayerProfile }> {
  const ach = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!ach) throw new Error('Logro no encontrado.');

  const currentClaimed = profile.claimedAchievements || [];
  if (currentClaimed.includes(achievementId)) {
    throw new Error('Este logro ya ha sido reclamado.');
  }

  let val = 0;
  if (ach.statKey === 'ownedSkins') {
    val = profile.ownedSkins?.length ?? 0;
  } else {
    val = (profile[ach.statKey] as number) ?? 0;
  }

  if (val < ach.target) {
    throw new Error(`Aún no cumples los requisitos (${val}/${ach.target}) para reclamar este logro.`);
  }

  const updatedClaimed = [...currentClaimed, achievementId];
  const nextCoins = Math.min(1000000, profile.coins + ach.coinReward);
  const nextXp = Math.min(10000000, profile.xp + ach.xpReward);

  const updatedProfile: PlayerProfile = {
    ...profile,
    coins: nextCoins,
    xp: nextXp,
    claimedAchievements: updatedClaimed,
  };

  await savePlayerProfile(profile, {
    coins: nextCoins,
    xp: nextXp,
    claimedAchievements: updatedClaimed,
  });

  return { coinsEarned: ach.coinReward, xpEarned: ach.xpReward, updatedProfile };
}


