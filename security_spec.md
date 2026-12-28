# Security Specification — Delta Center POS (Multi-Tenant Firestore)

## 1. Data Invariants
1. **Default Deny:** All paths not explicitly matched deny read and write.
2. **Verified Identity:** Every write and private read requires `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Privileges:** Only verified bootstrapped email `edie.pwo@gmail.com` or an existing `/admins/{uid}` doc satisfies `isSuperAdmin()`. Users cannot create or update `role: 'super_admin'`.
4. **Store Tenant Isolation (Master Gate):** Operational collections (`intakes`, `stocks`, `purchaseOrders`, `transactions`) under `/stores/{storeId}` require BOTH `stores/{storeId}.status == 'Aktif'` AND active membership in `/stores/{storeId}/members/{request.auth.uid}` (`status == 'Aktif'`).
5. **Atomic Store Onboarding:** Creating `/stores/{storeId}` requires `ownerUid == request.auth.uid` and an atomic `admin_toko` membership doc at `/stores/{storeId}/members/{request.auth.uid}`. Initial store status is enforced by `settings/platform.requireApproval` (defaults to `'Menunggu'` if unset).
6. **Verified Employee Invites:** Public users cannot arbitrarily join another store. Joining `/stores/{storeId}/members/{uid}` as `pengguna` requires an active `memberInvites/{inviteId}` doc matching `request.auth.token.email` and `storeId`, atomically transitioned from `'Diundang'` to `'Dipakai'`.
7. **PII Isolation:** `users/{uid}`, `stores/{storeId}/members/{uid}`, and `memberInvites/{inviteId}` never allow blanket `isSignedIn()` reads or lists.
8. **Strict Schema & Size Bounds:** Every create enforces `keys().hasAll(...)` and `keys().hasOnly(...)`; every update wraps `isValid[Entity](incoming())` and enforces `affectedKeys().hasOnly(...)`; every string/list has `.size()` bounds; IDs match `^[a-zA-Z0-9_\-]+$`.
9. **Server Timestamps & Immutability:** `createdAt`/`joinedAt`/`ownerUid`/`storeId`/`uid` are immutable; `createdAt`/`updatedAt` strictly equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Self-Promote to Super Admin (`users/{uid}` create):** `{ uid: "u1", email: "attacker@gmail.com", displayName: "Eve", whatsapp: "08123", role: "super_admin", status: "Aktif", storeId: "platform", storeName: "Pusat", createdAt: NOW, updatedAt: NOW }` → `PERMISSION_DENIED`.
2. **Self-Approve Store (`stores/{storeId}` create while `requireApproval == true`):** `{ name: "Fake Store", ownerUid: "u1", status: "Aktif", phone: "0812", tagline: "x", address: "x", defaultWarranty: "30 Hari", receiptFooter: "x", createdAt: NOW, updatedAt: NOW }` → `PERMISSION_DENIED`.
3. **Cross-Store Read (`stores/{otherStoreId}/transactions/{txId}` get):** Authenticated as member of `storeA` reading `storeB` → `PERMISSION_DENIED`.
4. **Cross-Store List (`stores/{otherStoreId}/intakes` list):** Authenticated as member of `storeA` listing `storeB` → `PERMISSION_DENIED`.
5. **Blocked Employee Write (`stores/{storeId}/stocks/{stockId}` create):** Member doc has `status: "Diblokir"` → `PERMISSION_DENIED`.
6. **Shadow Field Injection (`stores/{storeId}` update):** Adding ghost field `isVerified: true` → `PERMISSION_DENIED`.
7. **Spoofed Email Invite Claim (`memberInvites/{id}` update):** `email` in invite is `"real@gmail.com"` while caller email is `"evil@gmail.com"` → `PERMISSION_DENIED`.
8. **Unverified Admin Email (`stores/{storeId}` list):** `email: "edie.pwo@gmail.com"`, `email_verified: false` → `PERMISSION_DENIED`.
9. **Employee Self-Elevation (`stores/{storeId}/members/{uid}` update):** `pengguna` updating own `role` to `"admin_toko"` → `PERMISSION_DENIED`.
10. **ID Poisoning (`stores/{1500-char-id}` create):** Doc ID fails `isValidId()` regex/size guard → `PERMISSION_DENIED`.
11. **Value Poisoning (`stores/{storeId}/transactions/{txId}` update):** Setting `total: "999999999"` (string instead of number) → `PERMISSION_DENIED`.
12. **Client Timestamp Forgery (`stores/{storeId}/intakes/{id}` create):** Passing `updatedAt` in the past instead of `request.time` → `PERMISSION_DENIED`.
