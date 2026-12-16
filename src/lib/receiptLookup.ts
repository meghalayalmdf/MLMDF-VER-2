import type { AccountingReceipt } from '../types/accounting';
import { normalizeIndianPhone } from './indianFormat';

export const LOOKUP_TOKEN_PREFIX = 'lk_';
const LOOKUP_HASH_REGEX = /^[a-f0-9]{64}$/;

export function isValidLookupHash(value: string): boolean {
  return LOOKUP_HASH_REGEX.test(value);
}

export function formatLookupViewToken(lookupHash: string): string {
  return `${LOOKUP_TOKEN_PREFIX}${lookupHash}`;
}

export function extractLookupHashFromToken(token?: string | null): string | null {
  if (!token || !token.startsWith(LOOKUP_TOKEN_PREFIX)) return null;
  const hash = token.slice(LOOKUP_TOKEN_PREFIX.length).trim().toLowerCase();
  return isValidLookupHash(hash) ? hash : null;
}

async function sha256Hex(message: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) {
    throw new Error('Secure cryptographic hashing is unavailable in this browser context.');
  }
  const encoded = new TextEncoder().encode(message);
  const digest = await subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export async function computeReceiptLookupHash(
  receiptNo: string,
  contactType: 'phone' | 'email',
  normalizedContact: string
): Promise<string> {
  const canonicalReceiptNo = receiptNo.trim().toUpperCase();
  const canonicalContact = normalizedContact.trim().toLowerCase();
  return sha256Hex(`mlmdf-rcpt-v1|${canonicalReceiptNo}|${contactType}|${canonicalContact}`);
}

export async function computeReceiptLookupHashesForReceipt(
  receipt: Pick<AccountingReceipt, 'receiptNo' | 'phone' | 'email'>
): Promise<{ phoneHash: string | null; emailHash: string | null; allHashes: string[] }> {
  const normalizedPhone = normalizeIndianPhone(receipt.phone || '');
  const normalizedEmail = (receipt.email || '').trim().toLowerCase();

  const phoneHash =
    normalizedPhone.length >= 10
      ? await computeReceiptLookupHash(receipt.receiptNo, 'phone', normalizedPhone)
      : null;

  const emailHash =
    normalizedEmail.includes('@') && normalizedEmail.length >= 5
      ? await computeReceiptLookupHash(receipt.receiptNo, 'email', normalizedEmail)
      : null;

  const allHashes = Array.from(new Set([phoneHash, emailHash].filter(Boolean) as string[]));
  return { phoneHash, emailHash, allHashes };
}

export async function computeLookupHashForVerificationInput(
  receiptNo: string,
  contact: string
): Promise<string | null> {
  const trimmedContact = contact.trim();
  if (!receiptNo.trim() || !trimmedContact) return null;

  if (trimmedContact.includes('@')) {
    return computeReceiptLookupHash(receiptNo, 'email', trimmedContact.toLowerCase());
  }

  const normalizedPhone = normalizeIndianPhone(trimmedContact);
  if (normalizedPhone.length >= 10) {
    return computeReceiptLookupHash(receiptNo, 'phone', normalizedPhone);
  }

  return null;
}
