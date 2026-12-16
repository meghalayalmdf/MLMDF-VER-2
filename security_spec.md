# Security Specification — Meghalaya Linguistic Minority Development Forum (MLMDF)

## Phase 0: Data Invariants & Relationship Mapping

### Master Source of Truth
- **`memberships/{memberId}`**: Keyed strictly by `request.auth.uid` (`memberId == request.auth.uid`). Contains PII (full name, guardian name, email, phone, address, DOB). Accessible ONLY to the owner (`memberId == request.auth.uid`) or verified Secretariat Admin.
- **`mandates/{mandateId}`**: Belongs to a member (`memberId == request.auth.uid`, `userId == request.auth.uid`). Cannot be created unless `/memberships/$(incoming().memberId)` exists (or is created atomically in the same batch via `existsAfter`). Strictly locks `amountInr == 100` and `frequency == 'ANNUAL'`. Terminal state `'cancelled'` cannot be reopened by non-admins.
- **`receipts/{receiptId}`**: Official financial money receipts. Belongs to a member (`memberId == request.auth.uid`, `userId == request.auth.uid`). Cannot exist without an active membership (`existsAfter`). Strictly locks `amountInr == 100` and `status == 'ISSUED'` on create. Immutable to non-admins (no client updates or deletes).
- **`public_verifications/{receiptId}`**: Strictly PII-free public authenticity lookup (masked member name, receipt number, financial year, Rs. 100 amount, status). `allow list: if false;` prevents scraping; single-document `get` allowed only with valid ID. Must match an atomically created `receipts/{receiptId}` via `existsAfter`.
- **`admins/{adminUid}`**: Managed exclusively by the verified bootstrapped administrator (`ankitkumarsaraf@gmail.com` with `email_verified == true`).

## The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)

1. **Identity Spoofing on Membership Create**: Creating `/memberships/victimUid` as `attackerUid` with `userId: 'victimUid'`.
2. **Shadow Field Injection on Membership Create**: Including an extra field `isAdmin: true` or `role: 'superadmin'` alongside valid Membership fields.
3. **Client Timestamp Forgery**: Creating a Membership or Receipt with a backdated `createdAt`/`issuedAt` timestamp instead of `request.time`.
4. **Tampered Membership Fee Amount**: Creating a `MoneyReceipt` or `AutoDeductMandate` with `amountInr: 1` or `amountInr: 0` instead of `100`.
5. **Orphaned Receipt Creation**: Creating a `MoneyReceipt` for a `memberId` that does not exist in `/memberships/{memberId}`.
6. **Unauthorized PII Blanket Read**: Authenticated user B attempting `get` on `/memberships/userA` or `/receipts/receiptOfUserA`.
7. **Unfiltered Collection Scraping**: Regular user attempting `list` on `/memberships`, `/mandates`, `/receipts`, or `/public_verifications` without owning the matched records.
8. **Receipt Tampering / Post-Issue Modification**: Member attempting to `update` or `delete` their own `ISSUED` MoneyReceipt (e.g. changing `amountInr` or `receiptNumber`).
9. **Terminal State Resurrection**: Member attempting to reactivate a `cancelled` AutoDeductMandate back to `active`.
10. **Value Poisoning on Mandate Update**: Member updating an active mandate's `paymentIdentifier` with a 5,000-character string or changing `amountInr` from `100` to `5000`.
11. **Admin Email Spoofing (Unverified Email)**: Request with `request.auth.token.email == 'ankitkumarsaraf@gmail.com'` and `email_verified == false` attempting to list all memberships or void a receipt.
12. **Path Variable ID Poisoning**: Attempting to create `/receipts/<200-char-junk-id-with-symbols$$>` or `/mandates/invalid$id`.
