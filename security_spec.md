# Security Specification — Ditib Burscheid Firestore Rules

## 1. Data Invariants
1. Default-deny catch-all at top of ruleset blocks all unmapped paths.
2. Public collections (`publicConfig`, `announcements`, `events`) contain **zero personal PII** (no member phone numbers, home addresses, birthdates, or tax IDs). They are publicly readable, writable strictly by verified admins/board members.
3. Private association collections (`members`, `memberPhotos`, `memberPayments`, `transactions`, `receipts`, `privateConfig`, `syncLogs`, `admins`) strictly forbid unauthenticated or non-admin reads (`get` and `list`) and writes.
4. Root bootstrapped admin/Entwickler accounts are `ngelektronik@gmail.com` and `ngelektronik@googlemail.com`, strictly requiring `request.auth.token.email_verified == true`.
5. Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(docId)`.
6. Every write enforces strict schema validation (`isValid[Entity]`), `hasAll`/`hasOnly` key allowlists, string `.size()` ceilings, enum checks, and numeric bounds.
7. `createdBy` must equal `request.auth.uid` on create and remain immutable on update.
8. `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
9. Updates partition allowed mutable fields via `affectedKeys().hasOnly(...)`.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Member List Read**: `list /members` without auth -> DENIED.
2. **Unauthenticated Cash Register Write**: `create /transactions/t1` without auth -> DENIED.
3. **Spoofed Unverified Admin Email**: `email: "ngelektronik@gmail.com"`, `email_verified: false` reading `/members/m1` -> DENIED.
4. **Shadow Field Injection on Member**: `create /members/m1` with extra `isAdmin: true` -> DENIED (`hasOnly` rejection).
5. **Identity Spoofing on Transaction**: `create /transactions/t1` with `createdBy: "other_uid"` -> DENIED.
6. **Negative Cash Amount**: `create /transactions/t1` with `amount: -50` -> DENIED.
7. **Invalid Category Enum**: `create /transactions/t1` with `category: "crypto_transfer"` -> DENIED.
8. **ID Poisoning**: `create /members/<150-char string with slashes>` -> DENIED (`isValidId`).
9. **Client-Spoofed Timestamp**: `create /announcements/a1` with `createdAt: 2020-01-01T00:00:00Z` -> DENIED (`request.time`).
10. **Non-Admin Tax Config Read**: authenticated random verified user reading `/privateConfig/tax` -> DENIED.
11. **Oversized Receipt Blob**: `create /receipts/r1` with `imageDataUrl` > 450,000 chars -> DENIED.
12. **Mutating Immutable `createdBy`**: `update /announcements/a1` changing `createdBy` -> DENIED.
