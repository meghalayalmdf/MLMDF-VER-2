import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Download,
  Printer,
  SearchCheck,
} from 'lucide-react';
import type {
  AccountingReceipt,
  AdminAccessProfile,
  OrgProfile,
} from '../types/accounting';
import { useOrgProfile } from '../context/OrgProfileContext';
import { resolveAdminAccessForUser } from '../lib/adminAccess';
import { ApiError, fetchReceiptByNumberApi } from '../lib/apiClient';
import { auth, formatUserFriendlyError } from '../lib/firebase';
import { MoneyReceiptDocument } from '../components/MoneyReceiptDocument';

function safeDecodeReceiptNo(raw: string): string {
  try {
    return decodeURIComponent(raw).trim().toUpperCase();
  } catch {
    return raw.trim().toUpperCase();
  }
}

interface ReceiptLocationState {
  receipt?: AccountingReceipt;
  orgProfile?: OrgProfile;
  justIssued?: boolean;
}

function getAdminReturnDestination(adminProfile: AdminAccessProfile | null): {
  to: string;
  label: string;
  errorBackLabel: string;
} {
  if (!adminProfile?.authorized) {
    return {
      to: '/',
      label: 'Back to MLMDF Website',
      errorBackLabel: 'Return to MLMDF Website',
    };
  }
  const hasPerm = (p: AdminAccessProfile['permissions'][number]) =>
    adminProfile.isPrimarySuperAdmin || adminProfile.permissions.includes(p);

  if (hasPerm('record_receipts')) {
    return {
      to: '/accounts/new-receipt',
      label: 'Record Another Payment',
      errorBackLabel: 'Back to Admin Portal',
    };
  }
  if (hasPerm('view_ledger')) {
    return {
      to: '/accounts/ledger',
      label: 'Back to Ledger & Daybook',
      errorBackLabel: 'Back to Ledger & Daybook',
    };
  }
  if (hasPerm('view_overview')) {
    return {
      to: '/accounts',
      label: 'Back to Admin Overview',
      errorBackLabel: 'Back to Admin Overview',
    };
  }
  return {
    to: '/accounts',
    label: 'Back to Admin Portal',
    errorBackLabel: 'Back to Admin Portal',
  };
}

export function ReceiptViewPage() {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const { orgProfile: contextOrgProfile } = useOrgProfile();

  const state = (location.state as ReceiptLocationState | null) || null;
  const rawSplat = params['*'] || params.receiptNo || '';
  const decodedReceiptNo = safeDecodeReceiptNo(rawSplat);
  const viewToken = searchParams.get('token');

  const [authUser, setAuthUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(Boolean(auth.currentUser));
  const [adminProfile, setAdminProfile] = useState<AdminAccessProfile | null>(null);

  const [receipt, setReceipt] = useState<AccountingReceipt | null>(
    state?.receipt && state.receipt.receiptNo.toUpperCase() === decodedReceiptNo
      ? state.receipt
      : null
  );
  const [fetchedOrgProfile, setFetchedOrgProfile] = useState<OrgProfile | null>(
    state?.orgProfile || null
  );
  const [loading, setLoading] = useState<boolean>(!receipt);
  const [error, setError] = useState<string | null>(null);
  const [needsVerification, setNeedsVerification] = useState(false);

  const orgProfile = fetchedOrgProfile || contextOrgProfile;

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      setAuthUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setAdminProfile(null);
        return;
      }
      resolveAdminAccessForUser(currentUser)
        .then((profile) => {
          if (active) setAdminProfile(profile);
        })
        .catch(() => {
          if (active) setAdminProfile(null);
        });
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loadedReceiptNoRef = useRef<string | null>(
    receipt ? receipt.receiptNo.toUpperCase() : null
  );

  useEffect(() => {
    const stateReceipt =
      state?.receipt && state.receipt.receiptNo.toUpperCase() === decodedReceiptNo
        ? state.receipt
        : null;

    if (stateReceipt) {
      loadedReceiptNoRef.current = stateReceipt.receiptNo.toUpperCase();
      setReceipt(stateReceipt);
      if (state?.orgProfile) {
        setFetchedOrgProfile(state.orgProfile);
      }
      setError(null);
      setNeedsVerification(false);
      setLoading(false);
      return;
    }

    if (loadedReceiptNoRef.current && loadedReceiptNoRef.current === decodedReceiptNo) {
      setLoading(false);
      return;
    }

    if (!decodedReceiptNo) {
      loadedReceiptNoRef.current = null;
      setReceipt(null);
      setError('Invalid receipt URL.');
      setLoading(false);
      return;
    }

    // Clear stale receipt immediately when navigating to a different receipt number
    loadedReceiptNoRef.current = null;
    setReceipt(null);
    setFetchedOrgProfile(null);

    // Wait for Firebase Auth hydration before fetching when no verification token is in the URL
    if (!viewToken && !authReady) {
      setLoading(true);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setNeedsVerification(false);

    fetchReceiptByNumberApi(decodedReceiptNo, viewToken)
      .then((res) => {
        if (!active) return;
        loadedReceiptNoRef.current = res.receipt.receiptNo.toUpperCase();
        setReceipt(res.receipt);
        setFetchedOrgProfile(res.orgProfile);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.code === 'VERIFICATION_REQUIRED') {
          setNeedsVerification(true);
        }
        setError(formatUserFriendlyError(err, 'Unable to load this donation receipt.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [decodedReceiptNo, viewToken, state, authReady, authUser?.uid]);

  const returnDest = useMemo(() => getAdminReturnDestination(adminProfile), [adminProfile]);

  const previousTitleRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
    };
  }, []);

  const handleDownloadAsPdf = useCallback(() => {
    if (!receipt) return;

    const safeReceiptNo = receipt.receiptNo.replace(/[^A-Za-z0-9-]/g, '-');
    const safeDonorName = receipt.donorName
      .trim()
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 40);
    const pdfTitle = safeDonorName
      ? `Receipt_${safeReceiptNo}_${safeDonorName}`
      : `Receipt_${safeReceiptNo}`;

    if (previousTitleRef.current === null) {
      previousTitleRef.current = document.title;
    }

    let restored = false;
    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
      window.removeEventListener('afterprint', restoreTitle);
    };

    document.title = pdfTitle;
    window.addEventListener('afterprint', restoreTitle, { once: true });
    window.print();
    window.setTimeout(restoreTitle, 1500);
  }, [receipt]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57534E]">
        Loading official donation receipt...
      </div>
    );
  }

  if (error || !receipt) {
    return (
      <div className="max-w-lg mx-auto px-4 py-12">
        <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-200 text-amber-800 flex items-center justify-center mx-auto">
            {needsVerification ? (
              <SearchCheck className="w-6 h-6" />
            ) : (
              <AlertCircle className="w-6 h-6" />
            )}
          </div>
          <h1 className="font-serif text-2xl font-semibold text-[#1C1917]">
            {needsVerification ? 'Donor Verification Required' : 'Receipt Unavailable'}
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            {error || 'We could not retrieve this receipt.'}
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/verify${decodedReceiptNo ? `?receiptNo=${encodeURIComponent(decodedReceiptNo)}` : ''}`}
              className="px-5 py-2.5 rounded-lg bg-[#14532D] text-white text-sm font-medium hover:bg-[#14532D]/90 whitespace-nowrap"
            >
              Verify Receipt
            </Link>
            <Link
              to={returnDest.to}
              className="px-5 py-2.5 rounded-lg border border-[#D6D3D1] text-[#1C1917] text-sm font-medium hover:bg-[#F5F1E8] whitespace-nowrap"
            >
              {returnDest.errorBackLabel}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6 print:max-w-none print:p-0 print:m-0 print:space-y-0">
      {/* Action Bar (Hidden in Print) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Link
          to={returnDest.to}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#44403C] hover:text-[#14532D] whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{returnDest.label}</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-sm font-medium text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
          >
            <Printer className="w-4 h-4" />
            <span>Print Receipt</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadAsPdf}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#14532D] text-white hover:bg-[#14532D]/90 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>Download as PDF</span>
          </button>
        </div>
      </div>

      {state?.justIssued && (
        <div className="no-print flex items-start gap-3 rounded-xl border border-[#14532D]/25 bg-[#14532D]/5 px-4 py-3.5 text-sm text-[#14532D]">
          <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Contribution recorded &amp; Official Money Receipt {receipt.receiptNo} generated.
            </p>
            <p className="text-xs text-[#44403C]">
              Use <strong className="font-semibold text-[#1C1917]">Print Receipt</strong> or{' '}
              <strong className="font-semibold text-[#1C1917]">Download as PDF</strong> to save your
              copy. You can reprint anytime on the Verify Receipt page using your receipt number and
              registered mobile number or email.
            </p>
          </div>
        </div>
      )}

      {/* Formal A4 Printable Indian Money Receipt */}
      <MoneyReceiptDocument receipt={receipt} orgProfile={orgProfile} />
    </div>
  );
}
