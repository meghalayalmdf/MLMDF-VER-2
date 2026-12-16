import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { createServer as createViteServer } from 'vite';
import {
  DEFAULT_ORG_PROFILE,
  EXPENDITURE_PAYMENT_MODES,
  EXPENSE_CATEGORIES,
  FUND_CATEGORIES,
  RECEIPT_PAYMENT_MODES,
  type AccountingReceipt,
  type ExpenseCategory,
  type ExpenditurePaymentMode,
  type FinancialYearCounter,
  type FundCategory,
  type FundExpenditure,
  type OrgProfile,
  type ReceiptPaymentMode,
  type SourceChannel,
} from './src/types/accounting';
import {
  formatReceiptNo,
  formatVoucherNo,
  getCounterDocId,
  getIndianFinancialYear,
  isSafeLogoUrl,
  isValidPanNumber,
  normalizeAccountingDateIso,
  normalizeIndianPhone,
} from './src/lib/indianFormat';
import {
  computeLookupHashForVerificationInput,
  computeReceiptLookupHashesForReceipt,
  extractLookupHashFromToken,
  formatLookupViewToken,
} from './src/lib/receiptLookup';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load Firebase project configuration from firebase-applet-config.json
interface FirebaseAppletConfig {
  projectId: string;
  apiKey?: string;
  firestoreDatabaseId?: string;
}

const configPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig: FirebaseAppletConfig = JSON.parse(
  fs.readFileSync(configPath, 'utf-8')
);

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });

const adminDb = firebaseConfig.firestoreDatabaseId
  ? getFirestore(adminApp, firebaseConfig.firestoreDatabaseId)
  : getFirestore(adminApp);

const adminAuth = getAuth(adminApp);

// Ephemeral fallback signing secret if RECEIPT_ACCESS_SECRET is not set in environment
const EPHEMERAL_RECEIPT_SECRET = crypto.randomBytes(32).toString('hex');

function getReceiptSigningSecret(): string {
  return process.env.RECEIPT_ACCESS_SECRET || EPHEMERAL_RECEIPT_SECRET;
}

function signReceiptViewToken(receiptNo: string, ttlSeconds = 86400): string {
  const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const payload = `${receiptNo}|${exp}`;
  const sig = crypto
    .createHmac('sha256', getReceiptSigningSecret())
    .update(payload)
    .digest('hex');
  return Buffer.from(`${exp}.${sig}`).toString('base64url');
}

function verifyReceiptViewToken(receiptNo: string, token: string): boolean {
  try {
    const decoded = Buffer.from(token, 'base64url').toString('utf-8');
    const [expStr, sig] = decoded.split('.');
    if (!expStr || !sig) return false;
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) {
      return false;
    }
    const expectedSig = crypto
      .createHmac('sha256', getReceiptSigningSecret())
      .update(`${receiptNo}|${exp}`)
      .digest('hex');
    const sigBuf = Buffer.from(sig, 'hex');
    const expectedBuf = Buffer.from(expectedSig, 'hex');
    if (sigBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(sigBuf, expectedBuf);
  } catch {
    return false;
  }
}

function isPermissionDeniedError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('7 PERMISSION_DENIED') ||
    msg.includes('Could not load the default credentials')
  );
}

function formatFirestoreError(err: unknown): {
  status: number;
  code?: string;
  message: string;
} {
  if (isPermissionDeniedError(err)) {
    return {
      status: 503,
      code: 'ADMIN_IAM_REQUIRED',
      message:
        'Server-side Firestore access requires granting the Cloud Datastore User (roles/datastore.user) IAM role to the preview service account on your Firebase project.',
    };
  }
  return { status: 500, message: 'An unexpected server error occurred. Please try again.' };
}

async function fetchOrgProfileViaPublicFirestoreRest(): Promise<OrgProfile | null> {
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId) {
    return null;
  }
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    firebaseConfig.projectId
  )}/databases/${encodeURIComponent(dbId)}/documents/settings/orgProfile?key=${encodeURIComponent(
    firebaseConfig.apiKey
  )}`;

  try {
    const resp = await fetch(url);
    if (resp.status === 404) {
      return DEFAULT_ORG_PROFILE;
    }
    if (!resp.ok) {
      return null;
    }
    const json = (await resp.json()) as {
      fields?: Record<string, { stringValue?: string }>;
    };
    const fields = json.fields || {};
    const readStr = (key: keyof OrgProfile): string | undefined =>
      typeof fields[key]?.stringValue === 'string' ? fields[key].stringValue : undefined;

    return {
      ...DEFAULT_ORG_PROFILE,
      organizationName: readStr('organizationName') ?? DEFAULT_ORG_PROFILE.organizationName,
      tagline: readStr('tagline') ?? DEFAULT_ORG_PROFILE.tagline,
      logoUrl: readStr('logoUrl') ?? DEFAULT_ORG_PROFILE.logoUrl,
      registeredAddress: readStr('registeredAddress') ?? DEFAULT_ORG_PROFILE.registeredAddress,
      contactPhone: readStr('contactPhone') ?? DEFAULT_ORG_PROFILE.contactPhone,
      officialEmail: readStr('officialEmail') ?? DEFAULT_ORG_PROFILE.officialEmail,
      organizationPan: readStr('organizationPan') ?? DEFAULT_ORG_PROFILE.organizationPan,
      registration12A: readStr('registration12A') ?? DEFAULT_ORG_PROFILE.registration12A,
      registration80G: readStr('registration80G') ?? DEFAULT_ORG_PROFILE.registration80G,
      registrationFCRA: readStr('registrationFCRA') ?? DEFAULT_ORG_PROFILE.registrationFCRA,
      signatoryName: readStr('signatoryName') ?? DEFAULT_ORG_PROFILE.signatoryName,
      signatoryDesignation:
        readStr('signatoryDesignation') ?? DEFAULT_ORG_PROFILE.signatoryDesignation,
      updatedAt: readStr('updatedAt'),
      updatedBy: readStr('updatedBy'),
    };
  } catch {
    return null;
  }
}

async function fetchOrgProfile(): Promise<OrgProfile> {
  try {
    const snap = await adminDb.collection('settings').doc('orgProfile').get();
    if (!snap.exists) {
      return DEFAULT_ORG_PROFILE;
    }
    const data = snap.data() as Partial<OrgProfile>;
    return {
      ...DEFAULT_ORG_PROFILE,
      ...data,
    };
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const restProfile = await fetchOrgProfileViaPublicFirestoreRest();
      return restProfile ?? DEFAULT_ORG_PROFILE;
    }
    return DEFAULT_ORG_PROFILE;
  }
}

interface IssueReceiptInput {
  dateIso?: string;
  donorName: string;
  phone: string;
  email?: string;
  address?: string;
  panNumber?: string;
  fundCategory: FundCategory;
  amountINR: number;
  currency?: string;
  foreignAmount?: number;
  exchangeRate?: number;
  paymentMode: ReceiptPaymentMode;
  referenceNo: string;
  sourceChannel: SourceChannel;
  remarks?: string;
  createdBy: string;
}

/**
 * Atomic Firestore Transaction:
 * - Reads or creates counters/FY2026-27 (Indian FY: Apr 1 - Mar 31)
 * - Increments lastReceiptNumber atomically
 * - Writes the new document into receipts/ with serial format RCPT/YYYY-YY/0001
 */
async function issueReceiptAtomic(
  input: IssueReceiptInput
): Promise<{ receipt: AccountingReceipt; lookupViewToken: string | null }> {
  const dateIso = normalizeAccountingDateIso(input.dateIso);
  const financialYear = getIndianFinancialYear(dateIso);
  const counterDocId = getCounterDocId(financialYear);
  const counterRef = adminDb.collection('counters').doc(counterDocId);

  const docId = `rcpt_${financialYear.replace('-', '')}_${crypto.randomBytes(6).toString('hex')}`;
  const receiptRef = adminDb.collection('receipts').doc(docId);

  return adminDb.runTransaction(async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const currentLastReceipt = counterSnap.exists
      ? Number(counterSnap.data()?.lastReceiptNumber || 0)
      : 0;
    const currentLastVoucher = counterSnap.exists
      ? Number(counterSnap.data()?.lastVoucherNumber || 0)
      : 0;

    const nextSerial = currentLastReceipt + 1;
    const receiptNo = formatReceiptNo(financialYear, nextSerial);
    const nowIso = new Date().toISOString();

    const currency = (input.currency || 'INR').trim().toUpperCase();
    const exchangeRate = currency === 'INR' ? 1 : Number(input.exchangeRate || 1);
    const amountINR = Math.round(input.amountINR * 100) / 100;

    const receiptData: AccountingReceipt = {
      id: docId,
      receiptNo,
      date: dateIso,
      financialYear,
      donorName: input.donorName.trim(),
      phone: normalizeIndianPhone(input.phone) || input.phone.trim(),
      email: (input.email || '').trim().toLowerCase(),
      address: (input.address || '').trim(),
      panNumber: (input.panNumber || '').trim().toUpperCase(),
      fundCategory: input.fundCategory,
      amountINR,
      currency,
      exchangeRate,
      paymentMode: input.paymentMode,
      referenceNo: input.referenceNo.trim(),
      gatewayPaymentId: '',
      sourceChannel: input.sourceChannel,
      remarks: (input.remarks || '').trim(),
      createdBy: input.createdBy.trim(),
    };

    if (currency !== 'INR' && typeof input.foreignAmount === 'number' && input.foreignAmount > 0) {
      receiptData.foreignAmount = Math.round(input.foreignAmount * 100) / 100;
    }

    const { phoneHash, allHashes } = await computeReceiptLookupHashesForReceipt(receiptData);

    tx.set(
      counterRef,
      {
        financialYear,
        lastReceiptNumber: nextSerial,
        lastVoucherNumber: currentLastVoucher,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    tx.set(receiptRef, receiptData);
    for (const lookupHash of allHashes) {
      tx.set(adminDb.collection('receipt_lookups').doc(lookupHash), receiptData);
    }

    return {
      receipt: receiptData,
      lookupViewToken: phoneHash ? formatLookupViewToken(phoneHash) : null,
    };
  });
}

interface IssueExpenditureInput {
  dateIso?: string;
  payeeName: string;
  category: ExpenseCategory;
  fundCategory: FundCategory;
  amountINR: number;
  paymentMode: ExpenditurePaymentMode;
  billReference: string;
  remarks?: string;
  enteredBy: string;
}

async function issueExpenditureAtomic(input: IssueExpenditureInput): Promise<FundExpenditure> {
  const dateIso = normalizeAccountingDateIso(input.dateIso);
  const financialYear = getIndianFinancialYear(dateIso);
  const counterDocId = getCounterDocId(financialYear);
  const counterRef = adminDb.collection('counters').doc(counterDocId);

  const docId = `vch_${financialYear.replace('-', '')}_${crypto.randomBytes(6).toString('hex')}`;
  const voucherRef = adminDb.collection('expenditures').doc(docId);

  return adminDb.runTransaction(async (tx) => {
    const counterSnap = await tx.get(counterRef);
    const currentLastReceipt = counterSnap.exists
      ? Number(counterSnap.data()?.lastReceiptNumber || 0)
      : 0;
    const currentLastVoucher = counterSnap.exists
      ? Number(counterSnap.data()?.lastVoucherNumber || 0)
      : 0;

    const nextVoucher = currentLastVoucher + 1;
    const voucherNo = formatVoucherNo(financialYear, nextVoucher);
    const nowIso = new Date().toISOString();

    const expenditureData: FundExpenditure = {
      id: docId,
      voucherNo,
      date: dateIso,
      financialYear,
      payeeName: input.payeeName.trim(),
      category: input.category,
      fundCategory: input.fundCategory,
      amountINR: Math.round(input.amountINR * 100) / 100,
      paymentMode: input.paymentMode,
      billReference: input.billReference.trim(),
      remarks: (input.remarks || '').trim(),
      enteredBy: input.enteredBy.trim(),
    };

    tx.set(
      counterRef,
      {
        financialYear,
        lastReceiptNumber: currentLastReceipt,
        lastVoucherNumber: nextVoucher,
        updatedAt: nowIso,
      },
      { merge: true }
    );
    tx.set(voucherRef, expenditureData);

    return expenditureData;
  });
}

// Express Auth Middleware for Admin Routes (/api/admin/*)
const BOOTSTRAPPED_ADMIN_EMAIL = 'ankitkumarsaraf@gmail.com';
const ALL_ADMIN_PERMISSIONS = [
  'view_overview',
  'record_receipts',
  'record_expenditures',
  'view_ledger',
  'manage_settings',
  'manage_admins',
] as const;
const LEGACY_DEFAULT_PERMISSIONS = [
  'view_overview',
  'record_receipts',
  'record_expenditures',
  'view_ledger',
] as const;

type AdminPerm = (typeof ALL_ADMIN_PERMISSIONS)[number];

interface AuthenticatedRequest extends Request {
  adminUser?: {
    uid: string;
    email: string;
    name?: string;
    isSuperAdmin: boolean;
    permissions: AdminPerm[];
  };
}

function normalizePerms(raw: unknown): AdminPerm[] {
  if (!Array.isArray(raw)) return [...LEGACY_DEFAULT_PERMISSIONS];
  const valid = raw.filter(
    (p): p is AdminPerm =>
      typeof p === 'string' && (ALL_ADMIN_PERMISSIONS as readonly string[]).includes(p)
  );
  return valid.length > 0 ? Array.from(new Set(valid)) : [...LEGACY_DEFAULT_PERMISSIONS];
}

async function resolveAdminUserFromToken(idToken: string): Promise<AuthenticatedRequest['adminUser'] | null> {
  const decoded = await adminAuth.verifyIdToken(idToken);
  if (!decoded.uid || !decoded.email || decoded.email_verified !== true) {
    return null;
  }
  const email = decoded.email.toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL) {
    return {
      uid: decoded.uid,
      email,
      name: decoded.name,
      isSuperAdmin: true,
      permissions: [...ALL_ADMIN_PERMISSIONS],
    };
  }

  const grantSnap = await adminDb.collection('admin_emails').doc(email).get();
  if (!grantSnap.exists) {
    return null;
  }
  const permissions = normalizePerms(grantSnap.data()?.permissions);
  return {
    uid: decoded.uid,
    email,
    name: decoded.name,
    isSuperAdmin: permissions.includes('manage_admins'),
    permissions,
  };
}

async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in via Admin Login.' });
    return;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    res.status(401).json({ error: 'Missing authentication token.' });
    return;
  }

  try {
    const adminUser = await resolveAdminUserFromToken(idToken);
    if (!adminUser) {
      res.status(403).json({
        error: 'This email address is not authorized for MLMDF admin access.',
        code: 'ADMIN_NOT_AUTHORIZED',
      });
      return;
    }
    req.adminUser = adminUser;
    next();
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      const formatted = formatFirestoreError(err);
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
      return;
    }
    console.error('Admin ID token verification failed:', err);
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

function hasAdminPerm(req: AuthenticatedRequest, perm: AdminPerm): boolean {
  return Boolean(req.adminUser?.isSuperAdmin || req.adminUser?.permissions.includes(perm));
}

async function tryVerifyOptionalReceiptReader(req: Request): Promise<boolean> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return false;
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return false;
  try {
    const adminUser = await resolveAdminUserFromToken(idToken);
    if (!adminUser) return false;
    return (
      adminUser.isSuperAdmin ||
      adminUser.permissions.includes('view_overview') ||
      adminUser.permissions.includes('view_ledger') ||
      adminUser.permissions.includes('record_receipts')
    );
  } catch (err) {
    if (isPermissionDeniedError(err)) {
      throw err;
    }
    return false;
  }
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
    if (
      err instanceof SyntaxError &&
      'status' in err &&
      (err as { status?: number }).status === 400
    ) {
      if (req.path.startsWith('/api/')) {
        res.status(400).json({ error: 'Invalid JSON request payload.' });
        return;
      }
    }
    next(err);
  });

  // ---------------------------------------------------------------------------
  // 1. Public Health & Organization Profile Routes
  // ---------------------------------------------------------------------------
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, financialYear: getIndianFinancialYear() });
  });

  app.get('/api/org-profile', async (_req: Request, res: Response) => {
    const profile = await fetchOrgProfile();
    res.json({ orgProfile: profile });
  });

  // ---------------------------------------------------------------------------
  // 2. Public Receipt Verification & Secure Receipt Fetch
  // ---------------------------------------------------------------------------
  app.post('/api/verify-receipt', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown>;
      const receiptNo = String(body.receiptNo || '').trim().toUpperCase();
      const contact = String(body.contact || '').trim();

      if (!receiptNo || !contact) {
        res.status(400).json({
          error: 'Both Receipt Number and Registered Mobile Number or Email are required.',
        });
        return;
      }

      const snap = await adminDb
        .collection('receipts')
        .where('receiptNo', '==', receiptNo)
        .limit(1)
        .get();

      if (snap.empty) {
        res.status(404).json({
          error: 'No matching receipt was found for the provided Receipt Number and contact details.',
        });
        return;
      }

      const docSnap = snap.docs[0];
      const receipt = {
        id: docSnap.id,
        ...(docSnap.data() as Omit<AccountingReceipt, 'id'>),
      };

      const normalizedInputPhone = normalizeIndianPhone(contact);
      const normalizedStoredPhone = normalizeIndianPhone(receipt.phone || '');
      const normalizedInputEmail = contact.toLowerCase();
      const normalizedStoredEmail = (receipt.email || '').trim().toLowerCase();

      const phoneMatches =
        normalizedInputPhone.length >= 10 && normalizedInputPhone === normalizedStoredPhone;
      const emailMatches =
        normalizedInputEmail.includes('@') &&
        normalizedStoredEmail.length > 0 &&
        normalizedInputEmail === normalizedStoredEmail;

      if (!phoneMatches && !emailMatches) {
        res.status(404).json({
          error: 'No matching receipt was found for the provided Receipt Number and contact details.',
        });
        return;
      }

      let viewToken = signReceiptViewToken(receipt.receiptNo);
      if (!process.env.RECEIPT_ACCESS_SECRET) {
        const lookupHash = await computeLookupHashForVerificationInput(receipt.receiptNo, contact);
        if (lookupHash) {
          const lookupDoc = await adminDb.collection('receipt_lookups').doc(lookupHash).get();
          if (lookupDoc.exists) {
            viewToken = formatLookupViewToken(lookupHash);
          }
        }
      }
      const orgProfile = await fetchOrgProfile();

      res.json({
        receipt,
        orgProfile,
        viewToken,
      });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Receipt verification error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // Lightweight per-IP rate limiter for public self-service contributions (15 / 15 min)
  const contributeRateMap = new Map<string, number[]>();
  const CONTRIBUTE_WINDOW_MS = 15 * 60 * 1000;
  const CONTRIBUTE_MAX_REQUESTS = 15;

  function isContributeRateLimited(ipKey: string): boolean {
    const now = Date.now();
    if (contributeRateMap.size > 2000) {
      for (const [key, timestamps] of contributeRateMap.entries()) {
        const recent = timestamps.filter((t) => now - t < CONTRIBUTE_WINDOW_MS);
        if (recent.length === 0) contributeRateMap.delete(key);
        else contributeRateMap.set(key, recent);
      }
    }
    const existing = (contributeRateMap.get(ipKey) || []).filter(
      (t) => now - t < CONTRIBUTE_WINDOW_MS
    );
    if (existing.length >= CONTRIBUTE_MAX_REQUESTS) {
      contributeRateMap.set(ipKey, existing);
      return true;
    }
    existing.push(now);
    contributeRateMap.set(ipKey, existing);
    return false;
  }

  app.post('/api/contribute', async (req: Request, res: Response) => {
    try {
      const forwarded = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
      const clientIp = forwarded || req.ip || req.socket.remoteAddress || 'unknown';
      if (isContributeRateLimited(clientIp)) {
        res.status(429).json({
          error: 'Too many contribution submissions from this network. Please try again in a few minutes.',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const donorName = String(body.donorName || '').trim();
      const phone = String(body.phone || '').trim();
      const email = String(body.email || '').trim().toLowerCase();
      const address = String(body.address || '').trim();
      const panNumber = String(body.panNumber || '').trim().toUpperCase();
      const fundCategory = String(body.fundCategory || 'General Fund').trim() as FundCategory;
      const paymentMode = String(body.paymentMode || '').trim() as ReceiptPaymentMode;
      const referenceNo = String(body.referenceNo || '').trim();
      const remarks = String(body.remarks || '').trim();
      const rawChannel = String(body.sourceChannel || 'web').trim();
      const sourceChannel: SourceChannel = rawChannel === 'mobile' ? 'mobile' : 'web';
      const amountINR = Math.round(Number(body.amountINR) * 100) / 100;

      const normalizedPhone = normalizeIndianPhone(phone);
      if (donorName.length < 2 || donorName.length > 140) {
        res.status(400).json({ error: 'Donor name must be between 2 and 140 characters.' });
        return;
      }
      if (normalizedPhone.length < 10 || normalizedPhone.length > 20) {
        res.status(400).json({ error: 'Please enter a valid mobile/contact number (10 to 20 digits).' });
        return;
      }
      if (email.length > 160) {
        res.status(400).json({ error: 'Email address must be 160 characters or fewer.' });
        return;
      }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
        return;
      }
      if (address.length > 360) {
        res.status(400).json({ error: 'Postal address must be 360 characters or fewer.' });
        return;
      }
      if (panNumber && !isValidPanNumber(panNumber)) {
        res.status(400).json({ error: 'Invalid PAN format. Expected format: ABCDE1234F.' });
        return;
      }
      if (!FUND_CATEGORIES.includes(fundCategory)) {
        res.status(400).json({ error: 'Please select a valid fund category.' });
        return;
      }
      const allowedPublicModes: readonly ReceiptPaymentMode[] = [
        'UPI',
        'NEFT/RTGS/IMPS',
        'NetBanking',
        'Card',
      ];
      if (!allowedPublicModes.includes(paymentMode)) {
        res.status(400).json({
          error: 'Online contributions support UPI, NEFT/RTGS/IMPS, NetBanking, or Card.',
        });
        return;
      }
      if (referenceNo.length < 3 || referenceNo.length > 100) {
        res.status(400).json({
          error: 'Please enter a valid payment reference / UPI UTR / transaction ID (3 to 100 characters).',
        });
        return;
      }
      if (remarks.length > 400) {
        res.status(400).json({ error: 'Remarks must be 400 characters or fewer.' });
        return;
      }
      if (!Number.isFinite(amountINR) || amountINR < 1 || amountINR > 100000000) {
        res.status(400).json({ error: 'Contribution amount in INR must be between ₹1 and ₹10,00,00,000.' });
        return;
      }

      const { receipt, lookupViewToken } = await issueReceiptAtomic({
        dateIso: new Date().toISOString(),
        donorName,
        phone,
        email,
        address,
        panNumber,
        fundCategory,
        amountINR,
        currency: 'INR',
        exchangeRate: 1,
        paymentMode,
        referenceNo,
        sourceChannel,
        remarks,
        createdBy: 'self_online',
      });

      const orgProfile = await fetchOrgProfile();
      const viewToken = process.env.RECEIPT_ACCESS_SECRET
        ? signReceiptViewToken(receipt.receiptNo)
        : lookupViewToken || signReceiptViewToken(receipt.receiptNo);

      res.status(201).json({ receipt, orgProfile, viewToken });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Public contribution error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.get('/api/receipt', async (req: Request, res: Response) => {
    try {
      const receiptNo = String(req.query.receiptNo || '').trim().toUpperCase();
      const token = String(req.query.token || '').trim();

      if (!receiptNo) {
        res.status(400).json({ error: 'Receipt number is required.' });
        return;
      }

      const lookupHash = extractLookupHashFromToken(token);
      if (lookupHash) {
        const lookupSnap = await adminDb.collection('receipt_lookups').doc(lookupHash).get();
        if (lookupSnap.exists) {
          const lookupReceipt = {
            id: lookupSnap.id,
            ...(lookupSnap.data() as Omit<AccountingReceipt, 'id'>),
          };
          if (lookupReceipt.receiptNo.toUpperCase() === receiptNo) {
            const orgProfile = await fetchOrgProfile();
            res.json({ receipt: lookupReceipt, orgProfile });
            return;
          }
        }
      }

      const isHmacTokenValid = token && !lookupHash ? verifyReceiptViewToken(receiptNo, token) : false;
      const isReceiptAdminAuthenticated = isHmacTokenValid
        ? false
        : await tryVerifyOptionalReceiptReader(req);

      if (!isHmacTokenValid && !isReceiptAdminAuthenticated) {
        res.status(403).json({
          error:
            'Direct receipt access requires verification. Please verify using your Receipt Number and registered Mobile or Email.',
          code: 'VERIFICATION_REQUIRED',
        });
        return;
      }

      const snap = await adminDb
        .collection('receipts')
        .where('receiptNo', '==', receiptNo)
        .limit(1)
        .get();

      if (snap.empty) {
        res.status(404).json({ error: 'Receipt not found.' });
        return;
      }

      const docSnap = snap.docs[0];
      const receipt = {
        id: docSnap.id,
        ...(docSnap.data() as Omit<AccountingReceipt, 'id'>),
      };
      const orgProfile = await fetchOrgProfile();

      res.json({ receipt, orgProfile });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Get receipt error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // ---------------------------------------------------------------------------
  // 3. Protected Admin Accounting & Receipting Routes (/api/admin/*)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/overview', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const canReadReceipts =
        hasAdminPerm(req, 'view_overview') ||
        hasAdminPerm(req, 'view_ledger') ||
        hasAdminPerm(req, 'record_receipts');
      const canReadExpenditures =
        hasAdminPerm(req, 'view_overview') ||
        hasAdminPerm(req, 'view_ledger') ||
        hasAdminPerm(req, 'record_expenditures');

      const [receiptsSnap, expendituresSnap, countersSnap, orgProfile] = await Promise.all([
        canReadReceipts
          ? adminDb.collection('receipts').orderBy('date', 'desc').get()
          : Promise.resolve(null),
        canReadExpenditures
          ? adminDb.collection('expenditures').orderBy('date', 'desc').get()
          : Promise.resolve(null),
        adminDb.collection('counters').get(),
        fetchOrgProfile(),
      ]);

      const receipts: AccountingReceipt[] = receiptsSnap
        ? receiptsSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<AccountingReceipt, 'id'>) }))
            .filter((r) => typeof r.receiptNo === 'string' && r.receiptNo.startsWith('RCPT/'))
        : [];

      const expenditures: FundExpenditure[] = expendituresSnap
        ? expendituresSnap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<FundExpenditure, 'id'>) }))
            .filter((e) => typeof e.voucherNo === 'string' && e.voucherNo.startsWith('VCH/'))
        : [];

      const counters: FinancialYearCounter[] = countersSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<FinancialYearCounter, 'id'>) }))
        .filter((c) => c.id.startsWith('FY'));

      res.json({
        receipts,
        expenditures,
        counters,
        orgProfile,
        currentFinancialYear: getIndianFinancialYear(),
      });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Admin overview load error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.get('/api/admin/voucher', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      const canReadExpenditures =
        hasAdminPerm(req, 'view_overview') ||
        hasAdminPerm(req, 'view_ledger') ||
        hasAdminPerm(req, 'record_expenditures');

      if (!canReadExpenditures) {
        res.status(403).json({
          error: 'Your assigned admin role does not include permission to view expense vouchers.',
        });
        return;
      }

      const voucherNo = String(req.query.voucherNo || '').trim().toUpperCase();
      if (!voucherNo) {
        res.status(400).json({ error: 'Voucher number is required.' });
        return;
      }

      const snap = await adminDb
        .collection('expenditures')
        .where('voucherNo', '==', voucherNo)
        .limit(1)
        .get();

      if (snap.empty) {
        res.status(404).json({ error: 'Expense voucher not found.' });
        return;
      }

      const docSnap = snap.docs[0];
      const voucher: FundExpenditure = {
        id: docSnap.id,
        ...(docSnap.data() as Omit<FundExpenditure, 'id'>),
      };
      const orgProfile = await fetchOrgProfile();

      res.json({ voucher, orgProfile });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Get voucher error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.post('/api/admin/manual-receipt', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!hasAdminPerm(req, 'record_receipts')) {
        res.status(403).json({
          error: 'Your assigned admin role does not include permission to record payments or generate receipts.',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const donorName = String(body.donorName || '').trim();
      const phone = String(body.phone || '').trim();
      const email = String(body.email || '').trim();
      const address = String(body.address || '').trim();
      const panNumber = String(body.panNumber || '').trim().toUpperCase();
      const fundCategory = String(body.fundCategory || '').trim() as FundCategory;
      const paymentMode = String(body.paymentMode || '').trim() as ReceiptPaymentMode;
      const referenceNo = String(body.referenceNo || '').trim();
      const remarks = String(body.remarks || '').trim();
      const dateIso = body.date ? String(body.date).trim() : new Date().toISOString();

      const isForeignCurrency = Boolean(body.isForeignCurrency);
      const currency = isForeignCurrency
        ? String(body.currency || 'USD').trim().toUpperCase()
        : 'INR';

      let amountINR = Number(body.amountINR);
      let foreignAmount: number | undefined;
      let exchangeRate = 1;

      if (isForeignCurrency && currency !== 'INR') {
        foreignAmount = Number(body.foreignAmount);
        exchangeRate = Number(body.exchangeRate);
        if (!Number.isFinite(foreignAmount) || foreignAmount <= 0) {
          res.status(400).json({ error: 'Please enter a valid foreign currency amount.' });
          return;
        }
        if (!Number.isFinite(exchangeRate) || exchangeRate <= 0 || exchangeRate > 10000) {
          res.status(400).json({ error: 'Please enter a valid bank INR conversion rate.' });
          return;
        }
        amountINR = Math.round(foreignAmount * exchangeRate * 100) / 100;
      }

      const normalizedPhone = normalizeIndianPhone(phone);
      if (donorName.length < 2 || donorName.length > 140) {
        res.status(400).json({ error: 'Donor name must be between 2 and 140 characters.' });
        return;
      }
      if (normalizedPhone.length < 10 || normalizedPhone.length > 20) {
        res.status(400).json({ error: 'Please enter a valid mobile/contact number (10 to 20 digits).' });
        return;
      }
      if (email.length > 160) {
        res.status(400).json({ error: 'Email address must be 160 characters or fewer.' });
        return;
      }
      if (address.length > 360) {
        res.status(400).json({ error: 'Postal address must be 360 characters or fewer.' });
        return;
      }
      if (referenceNo.length > 100) {
        res.status(400).json({ error: 'Reference / UTR number must be 100 characters or fewer.' });
        return;
      }
      if (remarks.length > 400) {
        res.status(400).json({ error: 'Remarks must be 400 characters or fewer.' });
        return;
      }
      if (panNumber && !isValidPanNumber(panNumber)) {
        res.status(400).json({ error: 'Invalid PAN format. Expected format: ABCDE1234F.' });
        return;
      }
      if (!FUND_CATEGORIES.includes(fundCategory)) {
        res.status(400).json({ error: 'Please select a valid fund category.' });
        return;
      }
      if (!RECEIPT_PAYMENT_MODES.includes(paymentMode)) {
        res.status(400).json({ error: 'Please select a valid payment mode.' });
        return;
      }
      if (!Number.isFinite(amountINR) || amountINR <= 0 || amountINR > 100000000) {
        res.status(400).json({ error: 'Payment amount in INR must be between ₹1 and ₹10,00,00,000.' });
        return;
      }

      const { receipt, lookupViewToken } = await issueReceiptAtomic({
        dateIso,
        donorName,
        phone,
        email,
        address,
        panNumber,
        fundCategory,
        amountINR,
        currency,
        foreignAmount,
        exchangeRate,
        paymentMode,
        referenceNo: referenceNo || (paymentMode === 'Cash' ? 'CASH-DESK' : 'MANUAL-ENTRY'),
        sourceChannel: 'manual_desk',
        remarks,
        createdBy: req.adminUser!.email,
      });

      const viewToken = process.env.RECEIPT_ACCESS_SECRET
        ? signReceiptViewToken(receipt.receiptNo)
        : lookupViewToken || signReceiptViewToken(receipt.receiptNo);
      res.status(201).json({ receipt, viewToken });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Manual receipt creation error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.post('/api/admin/expenditures', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!hasAdminPerm(req, 'record_expenditures')) {
        res.status(403).json({
          error: 'Your assigned admin role does not include permission to record expenditures.',
        });
        return;
      }

      const body = req.body as Record<string, unknown>;
      const dateIso = body.date ? String(body.date).trim() : new Date().toISOString();
      const payeeName = String(body.payeeName || '').trim();
      const category = String(body.category || '').trim() as ExpenseCategory;
      const fundCategory = String(body.fundCategory || '').trim() as FundCategory;
      const amountINR = Number(body.amountINR);
      const paymentMode = String(body.paymentMode || '').trim() as ExpenditurePaymentMode;
      const billReference = String(body.billReference || '').trim();
      const remarks = String(body.remarks || '').trim();

      if (payeeName.length < 2 || payeeName.length > 140) {
        res.status(400).json({ error: 'Payee / Vendor name must be between 2 and 140 characters.' });
        return;
      }
      if (billReference.length > 100) {
        res.status(400).json({ error: 'Bill / invoice reference must be 100 characters or fewer.' });
        return;
      }
      if (remarks.length > 400) {
        res.status(400).json({ error: 'Remarks must be 400 characters or fewer.' });
        return;
      }
      if (!EXPENSE_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Please select a valid expense category.' });
        return;
      }
      if (!FUND_CATEGORIES.includes(fundCategory)) {
        res.status(400).json({ error: 'Please select a valid fund category.' });
        return;
      }
      if (!Number.isFinite(amountINR) || amountINR <= 0 || amountINR > 100000000) {
        res.status(400).json({ error: 'Expenditure amount in INR must be between ₹1 and ₹10,00,00,000.' });
        return;
      }
      if (!EXPENDITURE_PAYMENT_MODES.includes(paymentMode)) {
        res.status(400).json({ error: 'Please select a valid payment mode.' });
        return;
      }

      const expenditure = await issueExpenditureAtomic({
        dateIso,
        payeeName,
        category,
        fundCategory,
        amountINR,
        paymentMode,
        billReference: billReference || 'NO-BILL-REF',
        remarks,
        enteredBy: req.adminUser!.email,
      });

      res.status(201).json({ expenditure });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Expenditure creation error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  app.put('/api/admin/org-profile', requireAdminAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!hasAdminPerm(req, 'manage_settings')) {
        res.status(403).json({
          error: 'Your assigned admin role does not include permission to update organization settings.',
        });
        return;
      }

      const body = req.body as Partial<OrgProfile>;
      const organizationName = String(body.organizationName || '').trim();
      const tagline = String(body.tagline || '').trim();
      const logoUrl = String(body.logoUrl || '').trim();
      const registeredAddress = String(body.registeredAddress || '').trim();
      const contactPhone = String(body.contactPhone || '').trim();
      const officialEmail = String(body.officialEmail || '').trim();
      const organizationPan = String(body.organizationPan || '').trim().toUpperCase();
      const registration12A = String(body.registration12A || '').trim();
      const registration80G = String(body.registration80G || '').trim();
      const registrationFCRA = String(body.registrationFCRA || '').trim();
      const signatoryName = String(body.signatoryName || '').trim();
      const signatoryDesignation = String(body.signatoryDesignation || '').trim();

      if (organizationName.length < 2 || organizationName.length > 180) {
        res.status(400).json({ error: 'Organization Name is required (2–180 characters).' });
        return;
      }
      if (tagline.length > 220) {
        res.status(400).json({ error: 'Tagline must be 220 characters or fewer.' });
        return;
      }
      if (logoUrl.length > 500) {
        res.status(400).json({ error: 'Logo URL must be 500 characters or fewer.' });
        return;
      }
      if (registeredAddress.length < 5 || registeredAddress.length > 360) {
        res.status(400).json({ error: 'Registered Address is required (5–360 characters).' });
        return;
      }
      if (contactPhone.length > 30) {
        res.status(400).json({ error: 'Contact Phone must be 30 characters or fewer.' });
        return;
      }
      if (officialEmail.length > 160) {
        res.status(400).json({ error: 'Official Email must be 160 characters or fewer.' });
        return;
      }
      if (organizationPan.length > 20) {
        res.status(400).json({ error: 'Organization PAN must be 20 characters or fewer.' });
        return;
      }
      if (
        registration12A.length > 80 ||
        registration80G.length > 80 ||
        registrationFCRA.length > 80
      ) {
        res.status(400).json({ error: 'Registration numbers must be 80 characters or fewer.' });
        return;
      }
      if (
        signatoryName.length < 2 ||
        signatoryName.length > 120 ||
        signatoryDesignation.length < 2 ||
        signatoryDesignation.length > 120
      ) {
        res.status(400).json({
          error: 'Authorized Signatory Name and Designation are required (2–120 characters).',
        });
        return;
      }
      if (!isSafeLogoUrl(logoUrl)) {
        res.status(400).json({
          error: 'Logo URL must be a valid https:// URL or relative /assets/... path.',
        });
        return;
      }

      const updatedProfile: OrgProfile = {
        organizationName,
        tagline,
        logoUrl,
        registeredAddress,
        contactPhone,
        officialEmail,
        organizationPan,
        registration12A,
        registration80G,
        registrationFCRA,
        signatoryName,
        signatoryDesignation,
        updatedAt: new Date().toISOString(),
        updatedBy: req.adminUser!.email,
      };

      await adminDb.collection('settings').doc('orgProfile').set(updatedProfile, { merge: true });

      res.json({ orgProfile: updatedProfile });
    } catch (err) {
      const formatted = formatFirestoreError(err);
      if (formatted.code !== 'ADMIN_IAM_REQUIRED') {
        console.error('Update org profile error:', err);
      }
      res.status(formatted.status).json({ error: formatted.message, code: formatted.code });
    }
  });

  // ---------------------------------------------------------------------------
  // 4. API 404 Guard & Vite Middleware (Dev) or Static Assets + SPA Fallback (Prod)
  // ---------------------------------------------------------------------------
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const PORT = 3000;
  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
