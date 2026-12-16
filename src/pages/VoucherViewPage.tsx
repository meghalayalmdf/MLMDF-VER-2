import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AlertCircle, ArrowLeft, Download, Lock, Printer } from 'lucide-react';
import type { FundExpenditure, OrgProfile } from '../types/accounting';
import { useOrgProfile } from '../context/OrgProfileContext';
import { ApiError, fetchVoucherByNumberApi } from '../lib/apiClient';
import { auth, formatUserFriendlyError } from '../lib/firebase';
import { ExpenseVoucherDocument } from '../components/ExpenseVoucherDocument';

interface VoucherLocationState {
  voucher?: FundExpenditure;
  orgProfile?: OrgProfile;
}

function safeDecodeVoucherNo(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  try {
    return decodeURIComponent(trimmed).trim().toUpperCase();
  } catch {
    return trimmed.toUpperCase();
  }
}

export function VoucherViewPage() {
  const params = useParams();
  const location = useLocation();
  const { orgProfile: contextOrgProfile } = useOrgProfile();

  const state = (location.state as VoucherLocationState | null) || null;
  const rawSplat = params['*'] || params.voucherNo || '';
  const decodedVoucherNo = safeDecodeVoucherNo(rawSplat);

  const [authUser, setAuthUser] = useState<User | null>(auth.currentUser);
  const [authReady, setAuthReady] = useState<boolean>(Boolean(auth.currentUser));

  const [voucher, setVoucher] = useState<FundExpenditure | null>(
    state?.voucher && state.voucher.voucherNo.toUpperCase() === decodedVoucherNo
      ? state.voucher
      : null
  );
  const [fetchedOrgProfile, setFetchedOrgProfile] = useState<OrgProfile | null>(
    state?.orgProfile || null
  );
  const [loading, setLoading] = useState<boolean>(!voucher);
  const [error, setError] = useState<string | null>(null);
  const [authRequired, setAuthRequired] = useState(false);

  const orgProfile = fetchedOrgProfile || contextOrgProfile;

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      setAuthUser(currentUser);
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const loadedVoucherNoRef = useRef<string | null>(
    voucher ? voucher.voucherNo.toUpperCase() : null
  );

  useEffect(() => {
    const stateVoucher =
      state?.voucher && state.voucher.voucherNo.toUpperCase() === decodedVoucherNo
        ? state.voucher
        : null;

    if (stateVoucher) {
      loadedVoucherNoRef.current = stateVoucher.voucherNo.toUpperCase();
      setVoucher(stateVoucher);
      if (state?.orgProfile) {
        setFetchedOrgProfile(state.orgProfile);
      }
      setError(null);
      setAuthRequired(false);
      setLoading(false);
      return;
    }

    if (loadedVoucherNoRef.current && loadedVoucherNoRef.current === decodedVoucherNo) {
      setLoading(false);
      return;
    }

    if (!decodedVoucherNo) {
      loadedVoucherNoRef.current = null;
      setVoucher(null);
      setError('Invalid expense voucher URL.');
      setLoading(false);
      return;
    }

    loadedVoucherNoRef.current = null;
    setVoucher(null);
    setFetchedOrgProfile(null);

    if (!authReady) {
      setLoading(true);
      return;
    }

    if (!authUser) {
      setAuthRequired(true);
      setError('Please sign in via Admin Login to view or print recorded expense vouchers.');
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setError(null);
    setAuthRequired(false);

    fetchVoucherByNumberApi(decodedVoucherNo)
      .then((res) => {
        if (!active) return;
        loadedVoucherNoRef.current = res.voucher.voucherNo.toUpperCase();
        setVoucher(res.voucher);
        setFetchedOrgProfile(res.orgProfile);
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setAuthRequired(true);
        }
        setError(formatUserFriendlyError(err, 'Unable to load this expense voucher.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [decodedVoucherNo, state, authReady, authUser]);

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
    if (!voucher) return;
    const safeVoucherNo = voucher.voucherNo.replace(/[^A-Za-z0-9-]/g, '-');
    const safePayee = voucher.payeeName
      .trim()
      .replace(/[^A-Za-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    const pdfFileName = safePayee
      ? `MLMDF-Voucher-${safeVoucherNo}-${safePayee}`
      : `MLMDF-Voucher-${safeVoucherNo}`;

    previousTitleRef.current = document.title;
    document.title = pdfFileName;

    let restored = false;
    const restoreTitle = () => {
      if (restored) return;
      restored = true;
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
    };

    window.addEventListener('afterprint', restoreTitle, { once: true });
    window.print();
    window.setTimeout(restoreTitle, 1500);
  }, [voucher]);

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57534E]">
        Loading official expense voucher {decodedVoucherNo}...
      </div>
    );
  }

  if (error || !voucher) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="bg-white border border-[#E7E2D8] rounded-2xl p-8 text-center space-y-4">
          {authRequired ? (
            <Lock className="w-8 h-8 text-[#9A3412] mx-auto" />
          ) : (
            <AlertCircle className="w-8 h-8 text-red-700 mx-auto" />
          )}
          <h1 className="font-serif text-xl font-semibold text-[#1C1917]">
            {authRequired ? 'Admin Sign-In Required' : 'Expense Voucher Not Found'}
          </h1>
          <p className="text-sm text-[#57534E]">
            {error || 'We could not find an expense voucher matching that number.'}
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            {authRequired ? (
              <Link
                to="/admin-login"
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-semibold"
              >
                Go to Admin Login
              </Link>
            ) : (
              <Link
                to="/accounts/ledger"
                className="px-4 py-2 rounded-lg bg-[#14532D] text-white text-sm font-semibold"
              >
                Back to Ledger
              </Link>
            )}
            <Link
              to="/preview?tab=voucher"
              className="px-4 py-2 rounded-lg border border-[#D6D3D1] text-sm font-medium text-[#1C1917] hover:bg-[#F5F1E8]"
            >
              View Specimen Voucher
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 print:max-w-none print:p-0 print:m-0">
      {/* Action Bar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/accounts/ledger"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] hover:text-[#14532D]"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Ledger &amp; Daybook</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-sm font-medium text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print Voucher</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadAsPdf}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#9A3412] hover:bg-[#9A3412]/90 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Download as PDF</span>
          </button>
        </div>
      </div>

      <ExpenseVoucherDocument voucher={voucher} orgProfile={orgProfile} />
    </div>
  );
}
