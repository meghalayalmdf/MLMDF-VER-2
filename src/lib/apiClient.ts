import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  setDoc,
  where,
} from 'firebase/firestore';
import { auth, db, formatUserFriendlyError } from './firebase';
import {
  DEFAULT_ORG_PROFILE,
  type AccountingReceipt,
  type AdminPermission,
  type ExpenseCategory,
  type ExpenditurePaymentMode,
  type FinancialYearCounter,
  type FundCategory,
  type FundExpenditure,
  type OrgProfile,
  type ReceiptPaymentMode,
} from '../types/accounting';
import {
  detectClientSourceChannel,
  formatReceiptNo,
  formatVoucherNo,
  getCounterDocId,
  getIndianFinancialYear,
  isSafeLogoUrl,
  isValidPanNumber,
  normalizeAccountingDateIso,
  normalizeIndianPhone,
} from './indianFormat';
import {
  computeLookupHashForVerificationInput,
  computeReceiptLookupHashesForReceipt,
  extractLookupHashFromToken,
  formatLookupViewToken,
} from './receiptLookup';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new ApiError('Please sign in via Admin Login to access accounting features.', 401);
  }
  const token = await user.getIdToken();
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function requestJson<T>(
  url: string,
  options: RequestInit = {},
  requireAuth = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (requireAuth) {
    Object.assign(headers, await getAuthHeaders());
  } else if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Optional auth for public endpoints
    }
  }

  const response = await fetch(url, {
    ...options,
    headers,
  });

  const text = await response.text();
  let parsed: Record<string, unknown> = {};
  let isValidJson = true;
  if (text) {
    try {
      const json = JSON.parse(text) as unknown;
      if (json && typeof json === 'object' && !Array.isArray(json)) {
        parsed = json as Record<string, unknown>;
      } else {
        isValidJson = false;
      }
    } catch {
      isValidJson = false;
      parsed = { error: text };
    }
  }

  if (!response.ok) {
    const message =
      isValidJson && typeof parsed.error === 'string'
        ? parsed.error
        : `Request failed with status ${response.status}`;
    const code = typeof parsed.code === 'string' ? parsed.code : undefined;
    throw new ApiError(message, response.status, code);
  }

  if (text && !isValidJson) {
    throw new ApiError('Server returned a non-JSON response.', 502, 'NON_JSON_RESPONSE');
  }

  return parsed as T;
}

function generateClientId(prefix: string): string {
  const bytes = new Uint8Array(6);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${hex}`;
}

/**
 * Loads settings/orgProfile directly via the client Firebase SDK (allowed publicly by firestore.rules)
 * so initial page load never depends on preview IAM grants.
 */
export async function fetchOrgProfileApi(): Promise<OrgProfile> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'orgProfile'));
    if (!snap.exists()) {
      return DEFAULT_ORG_PROFILE;
    }
    return {
      ...DEFAULT_ORG_PROFILE,
      ...(snap.data() as Partial<OrgProfile>),
    };
  } catch {
    try {
      const data = await requestJson<{ orgProfile?: Partial<OrgProfile> }>('/api/org-profile');
      if (data && data.orgProfile && typeof data.orgProfile === 'object') {
        return {
          ...DEFAULT_ORG_PROFILE,
          ...data.orgProfile,
        };
      }
    } catch {
      // Fall back cleanly to default organization profile
    }
    return DEFAULT_ORG_PROFILE;
  }
}

function isClientSdkFallbackEligible(err: unknown): boolean {
  return (
    err instanceof ApiError &&
    (err.code === 'ADMIN_IAM_REQUIRED' ||
      err.code === 'NON_JSON_RESPONSE' ||
      err.status === 502 ||
      err.status === 503)
  );
}

export async function verifyReceiptLookupApi(
  receiptNo: string,
  contact: string
): Promise<{
  receipt: AccountingReceipt;
  orgProfile: OrgProfile;
  viewToken: string;
}> {
  try {
    return await requestJson('/api/verify-receipt', {
      method: 'POST',
      body: JSON.stringify({ receiptNo, contact }),
    });
  } catch (err) {
    if (isClientSdkFallbackEligible(err)) {
      const normalizedNo = receiptNo.trim().toUpperCase();
      const lookupHash = await computeLookupHashForVerificationInput(normalizedNo, contact);
      if (!lookupHash) {
        throw new ApiError(
          'No matching receipt was found for the provided Receipt Number and contact details.',
          404
        );
      }

      const snap = await getDoc(doc(db, 'receipt_lookups', lookupHash));
      if (!snap.exists()) {
        throw new ApiError(
          'No matching receipt was found for the provided Receipt Number and contact details.',
          404
        );
      }

      const receiptData = {
        id: snap.id,
        ...(snap.data() as Omit<AccountingReceipt, 'id'>),
      };
      if (receiptData.receiptNo.toUpperCase() !== normalizedNo) {
        throw new ApiError(
          'No matching receipt was found for the provided Receipt Number and contact details.',
          404
        );
      }

      const orgProfile = await fetchOrgProfileApi();
      return {
        receipt: receiptData,
        orgProfile,
        viewToken: formatLookupViewToken(lookupHash),
      };
    }
    throw err;
  }
}

export interface PublicContributionPayload {
  donorName: string;
  phone: string;
  email: string;
  address: string;
  panNumber: string;
  fundCategory: FundCategory;
  paymentMode: 'UPI' | 'NEFT/RTGS/IMPS' | 'NetBanking' | 'Card';
  referenceNo: string;
  amountINR: number;
  remarks: string;
}

export async function createPublicContributionApi(
  payload: PublicContributionPayload
): Promise<{
  receipt: AccountingReceipt;
  orgProfile: OrgProfile;
  viewToken: string;
}> {
  const sourceChannel = detectClientSourceChannel();

  try {
    return await requestJson('/api/contribute', {
      method: 'POST',
      body: JSON.stringify({ ...payload, sourceChannel }),
    });
  } catch (err) {
    if (isClientSdkFallbackEligible(err)) {
      const donorName = payload.donorName.trim();
      const normalizedPhone = normalizeIndianPhone(payload.phone);
      const email = payload.email.trim().toLowerCase();
      const address = payload.address.trim();
      const panNumber = payload.panNumber.trim().toUpperCase();
      const referenceNo = payload.referenceNo.trim();
      const remarks = payload.remarks.trim();
      const amountINR = Math.round(Number(payload.amountINR) * 100) / 100;

      if (donorName.length < 2 || donorName.length > 140) {
        throw new ApiError('Donor name must be between 2 and 140 characters.', 400);
      }
      if (normalizedPhone.length < 10 || normalizedPhone.length > 20) {
        throw new ApiError('Please enter a valid mobile/contact number (10 to 20 digits).', 400);
      }
      if (email && (email.length > 160 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
        throw new ApiError('Please enter a valid email address or leave it blank.', 400);
      }
      if (panNumber && !isValidPanNumber(panNumber)) {
        throw new ApiError('Invalid PAN format. Expected format: ABCDE1234F.', 400);
      }
      if (referenceNo.length < 3 || referenceNo.length > 100) {
        throw new ApiError(
          'Please enter a valid payment reference / UPI UTR / transaction ID (3 to 100 characters).',
          400
        );
      }
      if (!Number.isFinite(amountINR) || amountINR < 1 || amountINR > 100000000) {
        throw new ApiError(
          'Contribution amount in INR must be between ₹1 and ₹10,00,00,000.',
          400
        );
      }

      const dateIso = normalizeAccountingDateIso();
      const financialYear = getIndianFinancialYear(dateIso);
      const counterDocId = getCounterDocId(financialYear);
      const counterRef = doc(db, 'counters', counterDocId);
      const docId = generateClientId(`rcpt_${financialYear.replace('-', '')}`);
      const receiptRef = doc(db, 'receipts', docId);

      try {
        const [{ receipt, viewToken }, orgProfile] = await Promise.all([
          runTransaction(db, async (tx) => {
            const counterSnap = await tx.get(counterRef);
            const currentLastReceipt = counterSnap.exists()
              ? Number(counterSnap.data()?.lastReceiptNumber || 0)
              : 0;
            const currentLastVoucher = counterSnap.exists()
              ? Number(counterSnap.data()?.lastVoucherNumber || 0)
              : 0;

            const nextSerial = currentLastReceipt + 1;
            const receiptNo = formatReceiptNo(financialYear, nextSerial);
            const nowIso = new Date().toISOString();

            const newReceipt: AccountingReceipt = {
              id: docId,
              receiptNo,
              date: dateIso,
              financialYear,
              donorName,
              phone: normalizedPhone,
              email: email.slice(0, 160),
              address: address.slice(0, 360),
              panNumber,
              fundCategory: payload.fundCategory,
              amountINR,
              currency: 'INR',
              exchangeRate: 1,
              paymentMode: payload.paymentMode,
              referenceNo: referenceNo.slice(0, 100),
              gatewayPaymentId: '',
              sourceChannel,
              remarks: remarks.slice(0, 400),
              createdBy: 'self_online',
            };

            const { phoneHash, allHashes } = await computeReceiptLookupHashesForReceipt(newReceipt);

            tx.set(counterRef, {
              financialYear,
              lastReceiptNumber: nextSerial,
              lastVoucherNumber: currentLastVoucher,
              updatedAt: nowIso,
            });
            tx.set(receiptRef, newReceipt);
            for (const lookupHash of allHashes) {
              tx.set(doc(db, 'receipt_lookups', lookupHash), newReceipt);
            }

            return {
              receipt: newReceipt,
              viewToken: phoneHash ? formatLookupViewToken(phoneHash) : '',
            };
          }),
          fetchOrgProfileApi(),
        ]);

        return { receipt, orgProfile, viewToken };
      } catch (firestoreErr) {
        throw new ApiError(
          formatUserFriendlyError(
            firestoreErr,
            'Unable to process your contribution and generate the money receipt.'
          ),
          500
        );
      }
    }
    throw err;
  }
}

export async function fetchReceiptByNumberApi(
  receiptNo: string,
  token?: string | null
): Promise<{
  receipt: AccountingReceipt;
  orgProfile: OrgProfile;
}> {
  try {
    const params = new URLSearchParams({ receiptNo });
    if (token) params.set('token', token);
    return await requestJson(`/api/receipt?${params.toString()}`);
  } catch (err) {
    if (isClientSdkFallbackEligible(err)) {
      const normalizedNo = receiptNo.trim().toUpperCase();
      const lookupHash = extractLookupHashFromToken(token);

      if (lookupHash) {
        const lookupSnap = await getDoc(doc(db, 'receipt_lookups', lookupHash));
        if (lookupSnap.exists()) {
          const receiptData = {
            id: lookupSnap.id,
            ...(lookupSnap.data() as Omit<AccountingReceipt, 'id'>),
          };
          if (receiptData.receiptNo.toUpperCase() === normalizedNo) {
            const orgProfile = await fetchOrgProfileApi();
            return {
              receipt: receiptData,
              orgProfile,
            };
          }
        }
      }

      if (auth.currentUser) {
        try {
          const q = query(
            collection(db, 'receipts'),
            where('receiptNo', '==', normalizedNo),
            limit(1)
          );
          const snap = await getDocs(q);
          if (snap.empty) {
            throw new ApiError('Receipt not found.', 404);
          }
          const d = snap.docs[0];
          const orgProfile = await fetchOrgProfileApi();
          return {
            receipt: { id: d.id, ...(d.data() as Omit<AccountingReceipt, 'id'>) },
            orgProfile,
          };
        } catch (firestoreErr) {
          if (firestoreErr instanceof ApiError) throw firestoreErr;
          const msg = firestoreErr instanceof Error ? firestoreErr.message : String(firestoreErr);
          if (
            msg.includes('permission-denied') ||
            msg.includes('PERMISSION_DENIED') ||
            msg.includes('Missing or insufficient permissions')
          ) {
            // Signed-in user does not have admin receipt-read rights; prompt donor verification
            throw new ApiError(
              'Direct receipt access requires verification. Please verify using your Receipt Number and registered Mobile or Email.',
              403,
              'VERIFICATION_REQUIRED'
            );
          }
          throw new ApiError(
            formatUserFriendlyError(firestoreErr, 'Unable to load this donation receipt.'),
            500
          );
        }
      }

      throw new ApiError(
        'Direct receipt access requires verification. Please verify using your Receipt Number and registered Mobile or Email.',
        403,
        'VERIFICATION_REQUIRED'
      );
    }
    throw err;
  }
}

export async function fetchVoucherByNumberApi(voucherNo: string): Promise<{
  voucher: FundExpenditure;
  orgProfile: OrgProfile;
}> {
  const normalizedNo = voucherNo.trim().toUpperCase();
  try {
    const params = new URLSearchParams({ voucherNo: normalizedNo });
    return await requestJson(`/api/admin/voucher?${params.toString()}`, {}, true);
  } catch (err) {
    if (isClientSdkFallbackEligible(err) && auth.currentUser) {
      try {
        const q = query(
          collection(db, 'expenditures'),
          where('voucherNo', '==', normalizedNo),
          limit(1)
        );
        const snap = await getDocs(q);
        if (snap.empty) {
          throw new ApiError('Expense voucher not found.', 404);
        }
        const d = snap.docs[0];
        const orgProfile = await fetchOrgProfileApi();
        return {
          voucher: { id: d.id, ...(d.data() as Omit<FundExpenditure, 'id'>) },
          orgProfile,
        };
      } catch (firestoreErr) {
        if (firestoreErr instanceof ApiError) throw firestoreErr;
        const msg = firestoreErr instanceof Error ? firestoreErr.message : String(firestoreErr);
        if (
          msg.includes('permission-denied') ||
          msg.includes('PERMISSION_DENIED') ||
          msg.includes('Missing or insufficient permissions')
        ) {
          throw new ApiError(
            'Your assigned admin account does not have permission to view expense vouchers.',
            403
          );
        }
        throw new ApiError(
          formatUserFriendlyError(firestoreErr, 'Unable to load this expense voucher.'),
          500
        );
      }
    }
    throw err;
  }
}

export interface AdminOverviewResponse {
  receipts: AccountingReceipt[];
  expenditures: FundExpenditure[];
  counters: FinancialYearCounter[];
  orgProfile: OrgProfile;
  currentFinancialYear: string;
}

export async function fetchAdminOverviewApi(
  permissions?: readonly AdminPermission[]
): Promise<AdminOverviewResponse> {
  try {
    return await requestJson<AdminOverviewResponse>('/api/admin/overview', {}, true);
  } catch (err) {
    // Seamless authenticated client SDK fallback governed by firestore.rules if server route is unavailable
    if (isClientSdkFallbackEligible(err) && auth.currentUser) {
      const canReadReceipts =
        !permissions ||
        permissions.includes('view_overview') ||
        permissions.includes('view_ledger') ||
        permissions.includes('record_receipts');
      const canReadExpenditures =
        !permissions ||
        permissions.includes('view_overview') ||
        permissions.includes('view_ledger') ||
        permissions.includes('record_expenditures');

      const [receiptsSnap, expendituresSnap, countersSnap, orgProfile] = await Promise.all([
        canReadReceipts
          ? getDocs(query(collection(db, 'receipts'), orderBy('date', 'desc')))
          : Promise.resolve(null),
        canReadExpenditures
          ? getDocs(query(collection(db, 'expenditures'), orderBy('date', 'desc')))
          : Promise.resolve(null),
        getDocs(collection(db, 'counters')),
        fetchOrgProfileApi(),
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

      return {
        receipts,
        expenditures,
        counters,
        orgProfile,
        currentFinancialYear: getIndianFinancialYear(),
      };
    }
    throw err;
  }
}

export interface ManualReceiptPayload {
  date?: string;
  donorName: string;
  phone: string;
  email: string;
  address: string;
  panNumber: string;
  fundCategory: FundCategory;
  paymentMode: ReceiptPaymentMode;
  referenceNo: string;
  remarks: string;
  isForeignCurrency: boolean;
  currency: string;
  foreignAmount?: number;
  exchangeRate?: number;
  amountINR: number;
}

export async function createManualReceiptApi(payload: ManualReceiptPayload): Promise<{
  receipt: AccountingReceipt;
  viewToken: string;
}> {
  try {
    return await requestJson(
      '/api/admin/manual-receipt',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
  } catch (err) {
    if (isClientSdkFallbackEligible(err) && auth.currentUser?.email) {
      const donorName = payload.donorName.trim();
      const normalizedPhone = normalizeIndianPhone(payload.phone);
      const email = payload.email.trim().toLowerCase();
      const address = payload.address.trim();
      const panNumber = payload.panNumber.trim().toUpperCase();
      const referenceNo =
        payload.referenceNo.trim() ||
        (payload.paymentMode === 'Cash' ? 'CASH-DESK' : 'MANUAL-ENTRY');
      const remarks = payload.remarks.trim();
      const currency = payload.isForeignCurrency
        ? (payload.currency || 'USD').trim().toUpperCase()
        : 'INR';
      const exchangeRate = currency === 'INR' ? 1 : Number(payload.exchangeRate || 0);
      const amountINR = Math.round(Number(payload.amountINR) * 100) / 100;

      if (donorName.length < 2 || donorName.length > 140) {
        throw new ApiError('Donor name must be between 2 and 140 characters.', 400);
      }
      if (normalizedPhone.length < 10 || normalizedPhone.length > 20) {
        throw new ApiError('Please enter a valid mobile/contact number (10 to 20 digits).', 400);
      }
      if (panNumber && !isValidPanNumber(panNumber)) {
        throw new ApiError('Invalid PAN format. Expected format: ABCDE1234F.', 400);
      }
      if (!Number.isFinite(amountINR) || amountINR <= 0 || amountINR > 100000000) {
        throw new ApiError('Payment amount in INR must be between ₹1 and ₹10,00,00,000.', 400);
      }
      if (currency !== 'INR' && (!Number.isFinite(exchangeRate) || exchangeRate <= 0 || exchangeRate > 10000)) {
        throw new ApiError('Please enter a valid bank INR conversion rate (up to 10,000).', 400);
      }

      const dateIso = normalizeAccountingDateIso(payload.date);
      const financialYear = getIndianFinancialYear(dateIso);
      const counterDocId = getCounterDocId(financialYear);
      const counterRef = doc(db, 'counters', counterDocId);
      const docId = generateClientId(`rcpt_${financialYear.replace('-', '')}`);
      const receiptRef = doc(db, 'receipts', docId);
      const adminEmail = auth.currentUser.email.toLowerCase();

      try {
        const { receipt, viewToken } = await runTransaction(db, async (tx) => {
          const counterSnap = await tx.get(counterRef);
          const currentLastReceipt = counterSnap.exists()
            ? Number(counterSnap.data()?.lastReceiptNumber || 0)
            : 0;
          const currentLastVoucher = counterSnap.exists()
            ? Number(counterSnap.data()?.lastVoucherNumber || 0)
            : 0;

          const nextSerial = currentLastReceipt + 1;
          const receiptNo = formatReceiptNo(financialYear, nextSerial);
          const nowIso = new Date().toISOString();

          const newReceipt: AccountingReceipt = {
            id: docId,
            receiptNo,
            date: dateIso,
            financialYear,
            donorName,
            phone: normalizedPhone,
            email: email.slice(0, 160),
            address: address.slice(0, 360),
            panNumber,
            fundCategory: payload.fundCategory,
            amountINR,
            currency,
            exchangeRate,
            paymentMode: payload.paymentMode,
            referenceNo: referenceNo.slice(0, 100),
            gatewayPaymentId: '',
            sourceChannel: 'manual_desk',
            remarks: remarks.slice(0, 400),
            createdBy: adminEmail,
          };

          if (
            currency !== 'INR' &&
            typeof payload.foreignAmount === 'number' &&
            payload.foreignAmount > 0
          ) {
            newReceipt.foreignAmount = Math.round(payload.foreignAmount * 100) / 100;
          }

          const { phoneHash, allHashes } = await computeReceiptLookupHashesForReceipt(newReceipt);

          tx.set(counterRef, {
            financialYear,
            lastReceiptNumber: nextSerial,
            lastVoucherNumber: currentLastVoucher,
            updatedAt: nowIso,
          });
          tx.set(receiptRef, newReceipt);
          for (const lookupHash of allHashes) {
            tx.set(doc(db, 'receipt_lookups', lookupHash), newReceipt);
          }

          return {
            receipt: newReceipt,
            viewToken: phoneHash ? formatLookupViewToken(phoneHash) : '',
          };
        });

        return { receipt, viewToken };
      } catch (firestoreErr) {
        throw new ApiError(
          formatUserFriendlyError(firestoreErr, 'Unable to generate money receipt.'),
          500
        );
      }
    }
    throw err;
  }
}

export interface CreateExpenditurePayload {
  date: string;
  payeeName: string;
  category: ExpenseCategory;
  fundCategory: FundCategory;
  amountINR: number;
  paymentMode: ExpenditurePaymentMode;
  billReference: string;
  remarks: string;
}

export async function createExpenditureApi(payload: CreateExpenditurePayload): Promise<{
  expenditure: FundExpenditure;
}> {
  try {
    return await requestJson(
      '/api/admin/expenditures',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    );
  } catch (err) {
    if (isClientSdkFallbackEligible(err) && auth.currentUser?.email) {
      const payeeName = payload.payeeName.trim();
      const amountINR = Math.round(Number(payload.amountINR) * 100) / 100;
      if (payeeName.length < 2 || payeeName.length > 140) {
        throw new ApiError('Payee / Vendor name must be between 2 and 140 characters.', 400);
      }
      if (!Number.isFinite(amountINR) || amountINR <= 0 || amountINR > 100000000) {
        throw new ApiError('Expenditure amount in INR must be between ₹1 and ₹10,00,00,000.', 400);
      }

      const dateIso = normalizeAccountingDateIso(payload.date);
      const financialYear = getIndianFinancialYear(dateIso);
      const counterDocId = getCounterDocId(financialYear);
      const counterRef = doc(db, 'counters', counterDocId);
      const docId = generateClientId(`vch_${financialYear.replace('-', '')}`);
      const voucherRef = doc(db, 'expenditures', docId);
      const adminEmail = auth.currentUser.email.toLowerCase();

      try {
        const expenditure = await runTransaction(db, async (tx) => {
          const counterSnap = await tx.get(counterRef);
          const currentLastReceipt = counterSnap.exists()
            ? Number(counterSnap.data()?.lastReceiptNumber || 0)
            : 0;
          const currentLastVoucher = counterSnap.exists()
            ? Number(counterSnap.data()?.lastVoucherNumber || 0)
            : 0;

          const nextVoucher = currentLastVoucher + 1;
          const voucherNo = formatVoucherNo(financialYear, nextVoucher);
          const nowIso = new Date().toISOString();

          const newVoucher: FundExpenditure = {
            id: docId,
            voucherNo,
            date: dateIso,
            financialYear,
            payeeName,
            category: payload.category,
            fundCategory: payload.fundCategory,
            amountINR,
            paymentMode: payload.paymentMode,
            billReference: (payload.billReference.trim() || 'NO-BILL-REF').slice(0, 100),
            remarks: payload.remarks.trim().slice(0, 400),
            enteredBy: adminEmail,
          };

          tx.set(counterRef, {
            financialYear,
            lastReceiptNumber: currentLastReceipt,
            lastVoucherNumber: nextVoucher,
            updatedAt: nowIso,
          });
          tx.set(voucherRef, newVoucher);

          return newVoucher;
        });

        return { expenditure };
      } catch (firestoreErr) {
        throw new ApiError(
          formatUserFriendlyError(firestoreErr, 'Unable to record expenditure voucher.'),
          500
        );
      }
    }
    throw err;
  }
}

export async function updateOrgProfileApi(profile: OrgProfile): Promise<{
  orgProfile: OrgProfile;
}> {
  try {
    return await requestJson(
      '/api/admin/org-profile',
      {
        method: 'PUT',
        body: JSON.stringify(profile),
      },
      true
    );
  } catch (err) {
    if (isClientSdkFallbackEligible(err) && auth.currentUser?.email) {
      const organizationName = profile.organizationName.trim();
      const registeredAddress = profile.registeredAddress.trim();
      const signatoryName = profile.signatoryName.trim();
      const signatoryDesignation = profile.signatoryDesignation.trim();
      const logoUrl = (profile.logoUrl || '').trim();

      if (organizationName.length < 2 || organizationName.length > 180) {
        throw new ApiError('Organization Name is required (2–180 characters).', 400);
      }
      if (registeredAddress.length < 5 || registeredAddress.length > 360) {
        throw new ApiError('Registered Address is required (5–360 characters).', 400);
      }
      if (
        signatoryName.length < 2 ||
        signatoryName.length > 120 ||
        signatoryDesignation.length < 2 ||
        signatoryDesignation.length > 120
      ) {
        throw new ApiError(
          'Authorized Signatory Name and Designation are required (2–120 characters).',
          400
        );
      }
      if (!isSafeLogoUrl(logoUrl) || logoUrl.length > 500) {
        throw new ApiError(
          'Logo URL must be a valid https:// URL or relative /assets/... path (500 characters or fewer).',
          400
        );
      }

      const updatedProfile: OrgProfile = {
        organizationName,
        tagline: (profile.tagline || '').trim().slice(0, 220),
        logoUrl,
        registeredAddress,
        contactPhone: (profile.contactPhone || '').trim().slice(0, 30),
        officialEmail: (profile.officialEmail || '').trim().slice(0, 160),
        organizationPan: (profile.organizationPan || '').trim().toUpperCase().slice(0, 20),
        registration12A: (profile.registration12A || '').trim().slice(0, 80),
        registration80G: (profile.registration80G || '').trim().slice(0, 80),
        registrationFCRA: (profile.registrationFCRA || '').trim().slice(0, 80),
        signatoryName,
        signatoryDesignation,
        updatedAt: new Date().toISOString(),
        updatedBy: auth.currentUser.email.toLowerCase(),
      };
      try {
        await setDoc(doc(db, 'settings', 'orgProfile'), updatedProfile, { merge: true });
        return { orgProfile: updatedProfile };
      } catch (firestoreErr) {
        throw new ApiError(
          formatUserFriendlyError(firestoreErr, 'Unable to save organization profile.'),
          500
        );
      }
    }
    throw err;
  }
}
