# Security Specification: Pokémon Grand Master Journey

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document in `/users/{userId}` and its subcollections (`saves`, `vault`, `analytics`, `notifications`) can ONLY be read, listed, created, updated, or deleted by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Owner Field Integrity**: Every subcollection document MUST have `ownerId == request.auth.uid` on create and MUST keep `ownerId` immutable on update.
3. **Path ID Hardening**: All path variables (`userId`, `saveId`, `assetId`, `eventId`, `notifId`) must match `^[a-zA-Z0-9_-]+$` and be <= 128 characters.
4. **Zero Shadow Fields**: All writes enforce `keys().hasAll(...)` and `keys().hasOnly(...)` on create, and `diff(existing()).affectedKeys().hasOnly(...)` on update.
5. **Server Temporal Integrity**: `createdAt == request.time` on create and immutable on update; `updatedAt == request.time` on create and update.
6. **Client-Side E2E Encryption**: Save payloads (`encryptedPayload`) and Vault files (`encryptedContent`) are encrypted client-side with AES-GCM-256 before transmission, bounded <= 450,000 bytes.

## 2. The "Dirty Dozen" Attack Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read/Write**: `request.auth == null` reading `/users/alice/saves/slot1`.
2. **Unverified Email Spoof**: `request.auth.token.email_verified == false` writing `/users/alice/saves/slot1`.
3. **Cross-Tenant Read**: `uid: "bob"` reading `/users/alice/saves/slot1`.
4. **Cross-Tenant List**: `uid: "bob"` listing `/users/alice/vault`.
5. **Identity Spoofing on Create**: `uid: "alice"` creating `/users/alice/saves/slot1` with `{ ownerId: "bob", ... }`.
6. **Shadow Ghost Field Injection**: `uid: "alice"` creating `/users/alice` with `{ isAdmin: true, ... }`.
7. **Immutable Owner Mutation**: `uid: "alice"` updating `/users/alice/saves/slot1` to set `ownerId: "bob"`.
8. **Timestamp Forgery on Create**: `uid: "alice"` creating `/users/alice/analytics/ev1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
9. **ID Poisoning Attack**: `uid: "alice"` writing `/users/alice/saves/${"a".repeat(200)}`.
10. **Denial-of-Wallet Oversized Payload**: `uid: "alice"` creating `/users/alice/saves/slot1` with `encryptedPayload` > 450,000 characters.
11. **Invalid Enum Injection**: `uid: "alice"` creating `/users/alice` with `archetype: "hacker_admin"`.
12. **Analytics Tampering**: `uid: "alice"` attempting to `update` an immutable `/users/alice/analytics/ev1` telemetry record.
