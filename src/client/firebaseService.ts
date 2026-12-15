import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, type User } from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  collection,
  query,
  orderBy,
  limit,
  where,
  getDocs,
  onSnapshot,
  writeBatch,
  addDoc,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { SKINS, type WeaponId } from '../shared/gameData';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();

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
  ak47: 'ak47_default',
  m4a1: 'm4a1_default',
  awp: 'awp_default',
  deagle: 'deagle_default',
  usp: 'usp_default',
  glock: 'glock_default',
  mp5: 'mp5_default',
  p90: 'p90_default',
  knife: 'knife_default',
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
    equippedSkins: { ...DEFAULT_EQUIPPED },
    ownedSkins: [...DEFAULT_OWNED],
    claimedRewards: [],
    dailyMissions: { kills: 0, headshots: 0, wins: 0, plantsOrDefuses: 0, claimed: [] },
  };
}

export function subscribeAuth(cb: (user: User | null) => void): Unsubscribe {
  return onAuthStateChanged(auth, cb);
}

export async function loginWithGoogle(): Promise<User> {
  const res = await signInWithPopup(auth, googleProvider);
  return res.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
}

export async function getOrCreatePlayerProfile(user: User): Promise<PlayerProfile> {
  const path = `players/${user.uid}`;
  const ref = doc(db, 'players', user.uid);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as PlayerProfile;
    }
    const cleanName = (user.displayName || 'Operador')
      .replace(/[^a-zA-Z0-9 _\-]/g, '')
      .trim()
      .slice(0, 18) || 'Operador';

    const newProfile = {
      uid: user.uid,
      username: cleanName.length >= 2 ? cleanName : 'Operador',
      mmr: 1000,
      xp: 0,
      coins: 900,
      wins: 0,
      losses: 0,
      kills: 0,
      deaths: 0,
      headshots: 0,
      plants: 0,
      defuses: 0,
      equippedSkins: { ...DEFAULT_EQUIPPED },
      ownedSkins: [...DEFAULT_OWNED],
      claimedRewards: [],
      dailyMissions: { kills: 0, headshots: 0, wins: 0, plantsOrDefuses: 0, claimed: [] },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, newProfile);
    return { ...newProfile, dailyMissions: { ...newProfile.dailyMissions } };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function savePlayerProfile(profile: PlayerProfile, patch: Partial<PlayerProfile>): Promise<void> {
  if (!auth.currentUser) return;
  const path = `players/${auth.currentUser.uid}`;
  const ref = doc(db, 'players', auth.currentUser.uid);
  try {
    const safePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.username !== undefined) safePatch.username = patch.username.slice(0, 24);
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
    if (patch.equippedSkins !== undefined) safePatch.equippedSkins = patch.equippedSkins;
    if (patch.ownedSkins !== undefined) safePatch.ownedSkins = patch.ownedSkins.slice(0, 120);
    if (patch.claimedRewards !== undefined) safePatch.claimedRewards = patch.claimedRewards.slice(0, 30);
    if (patch.dailyMissions !== undefined) safePatch.dailyMissions = patch.dailyMissions;
    if (patch.clanId !== undefined) safePatch.clanId = patch.clanId.slice(0, 64);
    if (patch.clanTag !== undefined) safePatch.clanTag = patch.clanTag.slice(0, 6);

    await updateDoc(ref, safePatch);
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
    await savePlayerProfile(profile, nextProfile);
    const matchId = `m_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const matchPath = `matches/${matchId}`;
    try {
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
      handleFirestoreError(err, OperationType.CREATE, matchPath);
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
  input: { name: string; tag: string; description: string; color: string; emblem: string }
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
  } else {
    batch.update(doc(db, 'clans', clan.id), {
      memberCount: Math.max(1, clan.memberCount - 1),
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
