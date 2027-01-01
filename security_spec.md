# Firestore Security Specification (ElectroCalc BD)

## 1. Data Invariants
1. **PII Isolation**: `support_tickets` documents contain optional reporter `contactEmail`, `contactPhone`, and `socialLink`. No anonymous or non-admin authenticated user may ever `get` or `list` any ticket.
2. **Strict Admin Gate**: Only an authenticated user whose UID exists in `/admins/{uid}` OR whose verified email (`request.auth.token.email_verified == true`) matches `info.shorif0000@gmail.com` or `fawmailzksi@gmail.com` is granted admin read/update/delete access.
3. **Immutable Ticket Origin**: On create, every ticket must start with `status == 'open'`, `adminNote == ''`, `createdAt == request.time`, and `updatedAt == request.time`. On admin update, `ticketCode`, `category`, `title`, `description`, `contactEmail`, `contactPhone`, `socialLink`, and `createdAt` remain immutable; only `status`, `adminNote`, and `updatedAt` (strictly `request.time`) may change.
4. **Scheme & Volumetric Safety**: Every string field is bounded by `maxLength` matching `firebase-blueprint.json`. `socialLink` must be empty or match `^https?://.+` (blocking `javascript:` / `data:` payloads). Document IDs must match `^[a-zA-Z0-9_\-]+$` with length `<= 128`.
5. **No Self-Assigned Admin Roles**: `/admins/{adminUid}` denies all client `create`, `update`, `delete`, and `list` operations.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Shadow Field Injection on Create**: Valid ticket plus ghost field `isAdmin: true` -> rejected by `keys().hasOnly(...)`.
2. **Unverified Admin Email Spoof**: Auth token has `email: "info.shorif0000@gmail.com"` with `email_verified: false` -> rejected by `email_verified == true`.
3. **Non-Admin PII Read**: Regular signed-in user attempts `get` on `/support_tickets/tkt_1` -> rejected by `isAdmin()`.
4. **Public List Scraping**: Anonymous or regular user attempts `list` on `/support_tickets` -> rejected by `isAdmin()`.
5. **State Shortcutting on Create**: Visitor creates a ticket with `status: "resolved"` -> rejected by `incoming().status == 'open'`.
6. **Admin Note Forgery on Create**: Visitor creates a ticket with `adminNote: "Approved"` -> rejected by `incoming().adminNote == ''`.
7. **Client Timestamp Forgery**: Visitor supplies past/future `createdAt` instead of `request.time` -> rejected by `incoming().createdAt == request.time`.
8. **XSS URI Injection**: Visitor submits `socialLink: "javascript:alert(1)"` -> rejected by `socialLink.matches('^$|^https?://.+')`.
9. **Resource Exhaustion / Oversized Description**: Visitor submits a 5000-char description -> rejected by `description.size() <= 2000`.
10. **ID Poisoning**: Visitor writes to `/support_tickets/` with a 200-char or invalid-character doc ID -> rejected by `isValidId(ticketId)`.
11. **Admin Tampering with Immutable Fields**: Admin update attempts to mutate `description` or `createdAt` -> rejected by `affectedKeys().hasOnly(['status', 'adminNote', 'updatedAt'])`.
12. **Self-Assigned Admin Escalation**: Non-admin attempts `create` on `/admins/{theirUid}` -> rejected by `allow create: if false`.
