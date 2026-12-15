# CuboStrike Security Specification (Phase 0 TDD)

## Data Invariants
1. **No PII in Public Profiles**: `/players/{playerId}` contains zero email/phone/address fields. Only the owner (`request.auth.uid == playerId`) may create/update their profile, with verified email required.
2. **Bounded Progression & Economy**: `mmr` is bounded (`0 <= mmr <= 10000`), `coins` is bounded (`>= 0`, `<= 1000000`), `ownedSkins` is bounded (`<= 120`), `claimedRewards` is bounded (`<= 30`).
3. **Immutable Ownership & Timestamps**: `uid` and `createdAt` are immutable after creation; `createdAt == request.time` on create, `updatedAt == request.time` on update.
4. **Clan Master Gate**: Clan messages (`/clans/{clanId}/messages/{messageId}`) require the author to be an active member (`exists(/databases/$(database)/documents/clans/$(clanId)/members/$(request.auth.uid))`).
5. **Clan Leadership & Membership Integrity**: Only authenticated verified users can create a clan (`leaderId == request.auth.uid`), and only the clan leader can update clan metadata or kick/promote members, while any signed-in verified user can join/leave as their own `memberId == request.auth.uid` (and atomically update `memberCount`/`totalMmr` via allowed action).
6. **Match History Ownership**: `/matches/{matchId}` can only be created or listed by `playerId == request.auth.uid` with server timestamp enforcement.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Shadow Field Injection on Player Create**: `{ uid, username: "Hacker", ..., isAdmin: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Identity Spoofing on Player Create**: Creating `/players/victimUid` with `request.auth.uid == attackerUid` -> Blocked by `playerId == request.auth.uid && incoming().uid == request.auth.uid`.
3. **Unverified Email Write**: Writing with `request.auth.token.email_verified == false` -> Blocked by `isVerifiedUser()`.
4. **Negative Coins / Infinite Coins Exploit**: Updating `coins: 999999999` -> Blocked by `coins >= 0 && coins <= 1000000`.
5. **Giant String Resource Poisoning**: `username` with 2000 characters or invalid `playerId` -> Blocked by `isValidId(playerId)` and `username.size() <= 24`.
6. **Array Overflow DoW**: `ownedSkins` array with 500 items -> Blocked by `ownedSkins.size() <= 120`.
7. **Timestamp Spoofing**: `createdAt` set to past/future client timestamp -> Blocked by `createdAt == request.time`.
8. **Immutable Field Mutation**: Updating `uid` or `createdAt` on `/players/{playerId}` -> Blocked by `incoming().uid == existing().uid && incoming().createdAt == existing().createdAt`.
9. **Non-Member Clan Chat Injection**: Posting to `/clans/{clanId}/messages/{msgId}` without membership doc -> Blocked by `isClanMember(clanId)`.
10. **Clan Role Escalation**: Joining a clan with `role: "leader"` when not the clan's `leaderId` -> Blocked by `role == 'member'` check on self-join.
11. **Clan Takeover Update**: Non-leader modifying `leaderId` or `name` of `/clans/{clanId}` -> Blocked by `existing().leaderId == request.auth.uid`.
12. **Cross-User Match History Scraping**: `list` query on `/matches` without `where('playerId', '==', uid)` -> Blocked by `allow list: if isSignedIn() && resource.data.playerId == request.auth.uid`.
