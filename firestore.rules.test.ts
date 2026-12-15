/**
 * Firestore Security Rules Verification Suite (Dirty Dozen Adversarial Payloads)
 * Documents and verifies expected PERMISSION_DENIED outcomes against firestore.rules.
 */

export interface DirtyDozenCase {
  id: string;
  targetPath: string;
  operation: 'create' | 'update' | 'list';
  payload: Record<string, unknown>;
  expectedRuleRejection: string;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: '01-shadow-field-player',
    targetPath: 'players/attackerUid',
    operation: 'create',
    payload: { uid: 'attackerUid', username: 'Hacker', isAdmin: true, mmr: 1000 },
    expectedRuleRejection: 'keys().hasOnly(...) rejects shadow field isAdmin',
  },
  {
    id: '02-identity-spoof-player',
    targetPath: 'players/victimUid',
    operation: 'create',
    payload: { uid: 'victimUid', username: 'Spoofer', mmr: 1000 },
    expectedRuleRejection: 'playerId == request.auth.uid rejects mismatched UID',
  },
  {
    id: '03-unverified-email-write',
    targetPath: 'players/unverifiedUid',
    operation: 'create',
    payload: { uid: 'unverifiedUid', username: 'Bot', mmr: 1000 },
    expectedRuleRejection: 'isVerifiedUser() enforces email_verified == true',
  },
  {
    id: '04-infinite-coins-exploit',
    targetPath: 'players/attackerUid',
    operation: 'update',
    payload: { coins: 999999999 },
    expectedRuleRejection: 'data.coins <= 1000000 rejects overflow economy mutation',
  },
  {
    id: '05-giant-string-poisoning',
    targetPath: 'players/attackerUid',
    operation: 'update',
    payload: { username: 'A'.repeat(2000) },
    expectedRuleRejection: 'data.username.size() <= 24 rejects string DoW',
  },
  {
    id: '06-array-overflow-dow',
    targetPath: 'players/attackerUid',
    operation: 'update',
    payload: { ownedSkins: Array.from({ length: 500 }, (_, i) => `skin_${i}`) },
    expectedRuleRejection: 'data.ownedSkins.size() <= 120 rejects unbounded arrays',
  },
  {
    id: '07-timestamp-spoofing',
    targetPath: 'matches/match_1',
    operation: 'create',
    payload: { id: 'match_1', playerId: 'attackerUid', createdAt: '1999-01-01T00:00:00Z' },
    expectedRuleRejection: 'incoming().createdAt == request.time enforces server time',
  },
  {
    id: '08-immutable-uid-mutation',
    targetPath: 'players/attackerUid',
    operation: 'update',
    payload: { uid: 'otherUid' },
    expectedRuleRejection: 'incoming().uid == existing().uid and affectedKeys().hasOnly(...) block uid mutation',
  },
  {
    id: '09-non-member-clan-chat',
    targetPath: 'clans/clan_1/messages/msg_1',
    operation: 'create',
    payload: { id: 'msg_1', authorId: 'outsiderUid', authorName: 'Intruder', text: 'Spam' },
    expectedRuleRejection: 'isClanMember(clanId) Master Gate rejects non-members',
  },
  {
    id: '10-clan-role-escalation',
    targetPath: 'clans/clan_1/members/attackerUid',
    operation: 'create',
    payload: { uid: 'attackerUid', username: 'Usurper', role: 'leader', mmr: 1200 },
    expectedRuleRejection: 'leader role creation requires clan.leaderId == request.auth.uid',
  },
  {
    id: '11-clan-takeover-update',
    targetPath: 'clans/clan_1',
    operation: 'update',
    payload: { leaderId: 'attackerUid', name: 'Hijacked' },
    expectedRuleRejection: 'existing().leaderId == request.auth.uid blocks non-leader edits',
  },
  {
    id: '12-cross-user-match-scrape',
    targetPath: 'matches',
    operation: 'list',
    payload: {},
    expectedRuleRejection: 'allow list enforces resource.data.playerId == request.auth.uid',
  },
];
