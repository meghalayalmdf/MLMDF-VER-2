import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  FileText,
  HeartHandshake,
  Loader2,
  SearchCheck,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useOrgProfile } from '../context/OrgProfileContext';
import { createPublicContributionApi } from '../lib/apiClient';
import {
  formatFinancialYearPeriod,
  formatINR,
  getIndianFinancialYear,
  isValidPanNumber,
  normalizeIndianPhone,
  numberToIndianWords,
} from '../lib/indianFormat';
import {
  DEFAULT_ORG_PROFILE,
  PUBLIC_CONTRIBUTION_PAYMENT_MODES,
  type AccountingReceipt,
  type PublicContributionPaymentMode,
} from '../types/accounting';
import { MoneyReceiptDocument } from '../components/MoneyReceiptDocument';

const QUICK_AMOUNTS = [500, 1000, 2500, 5000, 10000, 25000] as const;

const MODE_REFERENCE_META: Record<
  PublicContributionPaymentMode,
  { label: string; placeholder: string; hint: string }
> = {
  UPI: {
    label: 'UPI Transaction ID / UTR Number',
    placeholder: 'e.g. 428910567234 or UPI/REF/2026',
    hint: 'Enter the 12-digit UPI UTR or transaction reference from your UPI app.',
  },
  'NEFT/RTGS/IMPS': {
    label: 'Bank UTR / IMPS Reference Number',
    placeholder: 'e.g. SBINH26105482910',
    hint: 'Enter the NEFT, RTGS, or IMPS bank transfer UTR number.',
  },
  NetBanking: {
    label: 'NetBanking Reference / Transaction ID',
    placeholder: 'e.g. NB-2026-849201',
    hint: 'Enter the online banking transaction reference number.',
  },
  Card: {
    label: 'Card Authorization / Payment Reference',
    placeholder: 'e.g. AUTH-739204 / TXN-98412',
    hint: 'Enter the card payment reference or authorization code.',
  },
};

export function PublicContributePage() {
  const { orgProfile: rawOrgProfile } = useOrgProfile();
  const orgProfile = rawOrgProfile ?? DEFAULT_ORG_PROFILE;
  const navigate = useNavigate();

  const currentFY = useMemo(() => getIndianFinancialYear(), []);
  const currentFYPeriod = useMemo(() => formatFinancialYearPeriod(currentFY), [currentFY]);

  const [amountInput, setAmountInput] = useState('1000');
  const [paymentMode, setPaymentMode] = useState<PublicContributionPaymentMode>('UPI');
  const [referenceNo, setReferenceNo] = useState('');
  const [donorName, setDonorName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [address, setAddress] = useState('');
  const [remarks, setRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showDraftPreview, setShowDraftPreview] = useState(false);

  useEffect(() => {
    if (!showDraftPreview) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowDraftPreview(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showDraftPreview]);

  const parsedAmount = useMemo(() => {
    const val = Number(amountInput);
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
  }, [amountInput]);

  const referenceMeta = MODE_REFERENCE_META[paymentMode];

  const draftPreviewReceipt = useMemo<AccountingReceipt>(() => {
    return {
      id: 'draft_public_contribution',
      receiptNo: `RCPT/${currentFY}/XXXX`,
      date: new Date().toISOString(),
      financialYear: currentFY,
      donorName: donorName.trim() || 'Contributor Name',
      phone: normalizeIndianPhone(phone) || phone.trim() || '+91 98630 00000',
      email: email.trim().toLowerCase(),
      address: address.trim(),
      panNumber: panNumber.trim().toUpperCase(),
      fundCategory: 'General Fund',
      amountINR: parsedAmount > 0 ? parsedAmount : 1000,
      currency: 'INR',
      exchangeRate: 1,
      paymentMode,
      referenceNo: referenceNo.trim() || 'PENDING-UTR-REF',
      gatewayPaymentId: '',
      sourceChannel: 'web',
      remarks: remarks.trim() || 'Online public contribution',
      createdBy: 'self_online',
    };
  }, [
    currentFY,
    donorName,
    phone,
    email,
    address,
    panNumber,
    parsedAmount,
    paymentMode,
    referenceNo,
    remarks,
  ]);

  const statutoryEntries = [
    orgProfile.organizationPan ? { label: 'PAN', value: orgProfile.organizationPan } : null,
    orgProfile.registration12A ? { label: '12A Reg.', value: orgProfile.registration12A } : null,
    orgProfile.registration80G ? { label: '80G Reg.', value: orgProfile.registration80G } : null,
    orgProfile.registrationFCRA ? { label: 'FCRA Reg.', value: orgProfile.registrationFCRA } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = donorName.trim();
    const normalizedPhone = normalizeIndianPhone(phone);
    const trimmedEmail = email.trim().toLowerCase();
    const trimmedPan = panNumber.trim().toUpperCase();
    const trimmedRef = referenceNo.trim();

    if (!Number.isFinite(parsedAmount) || parsedAmount < 1 || parsedAmount > 100000000) {
      setError('Please enter a contribution amount between ₹1 and ₹10,00,00,000.');
      return;
    }
    if (trimmedName.length < 2 || trimmedName.length > 140) {
      setError('Please enter your full name or organization name (2 to 140 characters).');
      return;
    }
    if (normalizedPhone.length < 10 || normalizedPhone.length > 20) {
      setError('Please enter a valid 10-digit mobile number (used to verify and reprint your receipt).');
      return;
    }
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setError('Please enter a valid email address or leave the email field blank.');
      return;
    }
    if (trimmedPan && !isValidPanNumber(trimmedPan)) {
      setError('Invalid PAN format. Expected 10-character PAN (e.g. ABCDE1234F).');
      return;
    }
    if (trimmedRef.length < 3 || trimmedRef.length > 100) {
      setError('Please enter the payment reference / UPI UTR / transaction ID (at least 3 characters).');
      return;
    }

    setSubmitting(true);
    try {
      const result = await createPublicContributionApi({
        donorName: trimmedName,
        phone: normalizedPhone,
        email: trimmedEmail,
        address: address.trim(),
        panNumber: trimmedPan,
        fundCategory: 'General Fund',
        paymentMode,
        referenceNo: trimmedRef,
        amountINR: parsedAmount,
        remarks: remarks.trim(),
      });

      const receiptPath = `/receipt/${encodeURIComponent(result.receipt.receiptNo)}${
        result.viewToken ? `?token=${encodeURIComponent(result.viewToken)}` : ''
      }`;

      navigate(receiptPath, {
        state: {
          receipt: result.receipt,
          orgProfile: result.orgProfile,
          justIssued: true,
        },
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your contribution right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#FBF9F5] text-[#1C1917] py-10 sm:py-14">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        {/* Page Header */}
        <div className="max-w-3xl space-y-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#14532D]">
            Public Contribution &amp; Instant Money Receipt
          </p>
          <h1 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight text-[#1C1917] leading-tight">
            Make a Voluntary Contribution
          </h1>
          <p className="text-sm sm:text-base text-[#57534E] leading-relaxed">
            Support community welfare, mother-tongue education, and emergency relief initiatives
            across Meghalaya. Every submitted contribution is recorded immediately in our{' '}
            <span className="font-semibold text-[#1C1917]">FY {currentFY}</span> ledger with an
            auto-generated, printable A4 Money Receipt.
          </p>
        </div>

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left: Contribution Form */}
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-xl p-6 sm:p-8 shadow-sm space-y-7"
          >
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#991B1B]/5 border border-[#991B1B]/25 text-sm text-[#991B1B]"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Step 1: Contribution Amount */}
            <fieldset className="space-y-4">
              <div className="flex items-baseline justify-between gap-2 border-b border-[#E7E2D8] pb-2">
                <legend className="font-serif text-lg font-semibold text-[#1C1917]">
                  1. Contribution Amount (INR)
                </legend>
                <span className="text-xs font-mono text-[#57534E]">FY {currentFY}</span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {QUICK_AMOUNTS.map((amt) => {
                  const isSelected = parsedAmount === amt;
                  return (
                    <button
                      key={amt}
                      type="button"
                      onClick={() => setAmountInput(String(amt))}
                      className={`py-2.5 px-2 rounded-lg text-xs sm:text-sm font-mono font-semibold border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#14532D] text-white border-[#14532D]'
                          : 'bg-[#FBF9F5] text-[#1C1917] border-[#D6D3D1] hover:border-[#14532D]/50 hover:bg-[#F5F1E8]'
                      }`}
                    >
                      ₹{amt.toLocaleString('en-IN')}
                    </button>
                  );
                })}
              </div>

              <div>
                <label
                  htmlFor="contrib-amount"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                >
                  Custom Amount in Indian Rupees (₹) *
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono font-semibold text-[#57534E]">
                    ₹
                  </span>
                  <input
                    id="contrib-amount"
                    type="number"
                    required
                    min="1"
                    max="100000000"
                    step="any"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder="Enter amount in INR"
                    className="w-full pl-8 pr-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] font-mono text-base font-semibold text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>
                {parsedAmount > 0 && (
                  <p className="mt-2 text-xs text-[#14532D] bg-[#14532D]/5 border border-[#14532D]/15 rounded-md px-3 py-2">
                    <span className="font-mono font-semibold">{formatINR(parsedAmount)}</span>
                    <span className="mx-1.5 text-[#78716C]">·</span>
                    <span>{numberToIndianWords(parsedAmount)}</span>
                  </p>
                )}
              </div>
            </fieldset>

            {/* Step 2: Payment Mode & Reference */}
            <fieldset className="space-y-4">
              <div className="border-b border-[#E7E2D8] pb-2">
                <legend className="font-serif text-lg font-semibold text-[#1C1917]">
                  2. Payment Mode &amp; Reference
                </legend>
              </div>

              <div>
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5">
                  Payment Mode *
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {PUBLIC_CONTRIBUTION_PAYMENT_MODES.map((mode) => {
                    const active = paymentMode === mode;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setPaymentMode(mode)}
                        className={`px-3 py-2.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#14532D] text-white border-[#14532D]'
                            : 'bg-[#FBF9F5] text-[#1C1917] border-[#D6D3D1] hover:border-[#14532D]/50 hover:bg-[#F5F1E8]'
                        }`}
                      >
                        {mode}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="contrib-ref"
                  className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                >
                  {referenceMeta.label} *
                </label>
                <input
                  id="contrib-ref"
                  type="text"
                  required
                  minLength={3}
                  maxLength={100}
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder={referenceMeta.placeholder}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] font-mono text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                />
                <p className="mt-1 text-xs text-[#78716C]">{referenceMeta.hint}</p>
              </div>
            </fieldset>

            {/* Step 3: Contributor Particulars */}
            <fieldset className="space-y-4">
              <div className="border-b border-[#E7E2D8] pb-2">
                <legend className="font-serif text-lg font-semibold text-[#1C1917]">
                  3. Contributor Details (For Official Money Receipt)
                </legend>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="contrib-name"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                  >
                    Full Name / Organization Name *
                  </label>
                  <input
                    id="contrib-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={140}
                    value={donorName}
                    onChange={(e) => setDonorName(e.target.value)}
                    placeholder="e.g. Smt. Nandini Deb / M/s Shillong Traders"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contrib-phone"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                  >
                    Mobile Number *
                  </label>
                  <input
                    id="contrib-phone"
                    type="tel"
                    required
                    maxLength={20}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="10-digit mobile number"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] font-mono text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contrib-email"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                  >
                    Email Address (Optional)
                  </label>
                  <input
                    id="contrib-email"
                    type="email"
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contrib-pan"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                  >
                    PAN Number (Optional, for 80G)
                  </label>
                  <input
                    id="contrib-pan"
                    type="text"
                    maxLength={10}
                    value={panNumber}
                    onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
                    placeholder="ABCDE1234F"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] font-mono text-sm uppercase text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div>
                  <label
                    htmlFor="contrib-address"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                  >
                    Postal Address (Optional)
                  </label>
                  <input
                    id="contrib-address"
                    type="text"
                    maxLength={360}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Locality, City / District, PIN"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="contrib-remarks"
                    className="block text-xs font-semibold uppercase tracking-wider text-[#57534E] mb-1.5"
                  >
                    Purpose / Remarks (Optional)
                  </label>
                  <input
                    id="contrib-remarks"
                    type="text"
                    maxLength={400}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="e.g. Towards scholarship support or community relief"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D] focus:bg-white"
                  />
                </div>
              </div>
            </fieldset>

            {/* Submit Actions */}
            <div className="pt-3 border-t border-[#E7E2D8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowDraftPreview(true)}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-[#1C1917] text-sm font-semibold transition-colors cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#14532D]" />
                <span>Preview Draft Receipt</span>
              </button>

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Generating Official Receipt...</span>
                  </>
                ) : (
                  <>
                    <HeartHandshake className="w-4 h-4" />
                    <span>Submit &amp; Generate Money Receipt</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right: Institutional Guide & Assurance */}
          <aside className="lg:col-span-5 space-y-6">
            {/* Step-by-Step Guide */}
            <div className="bg-white border border-[#E7E2D8] rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2 text-[#14532D]">
                <ShieldCheck className="w-5 h-5 shrink-0" />
                <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Automatic Official Money Receipt
                </h2>
              </div>

              <ol className="space-y-3.5 text-sm text-[#44403C]">
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#14532D] pt-0.5 shrink-0">
                    01.
                  </span>
                  <span>
                    Select your contribution amount and complete your transfer via UPI,
                    NEFT/RTGS/IMPS, NetBanking, or Card.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#14532D] pt-0.5 shrink-0">
                    02.
                  </span>
                  <span>
                    Enter your UTR / transaction reference and contributor particulars so your
                    payment reconciles accurately in the society daybook.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="font-mono text-xs font-semibold text-[#14532D] pt-0.5 shrink-0">
                    03.
                  </span>
                  <span>
                    Receive an instant, sequentially numbered A4 Money Receipt with{' '}
                    <strong className="font-semibold text-[#1C1917]">Print</strong> and{' '}
                    <strong className="font-semibold text-[#1C1917]">Download as PDF</strong>{' '}
                    options, verifiable anytime using your receipt number and mobile/email.
                  </span>
                </li>
              </ol>
            </div>

            {/* Active Financial Year Serial Standard */}
            <div className="bg-[#F5F1E8] border border-[#E7E2D8] rounded-xl p-6 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#14532D]">
                Annual Financial Year Serial Policy
              </p>
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-serif text-lg font-semibold text-[#1C1917]">
                  FY {currentFY}
                </span>
                <span className="font-mono text-xs font-medium text-[#44403C] tabular-nums">
                  {currentFYPeriod}
                </span>
              </div>
              <p className="text-xs text-[#57534E] leading-relaxed">
                All public online contributions and office desk receipts share one unified annual
                register (<span className="font-mono text-[#1C1917]">RCPT/{currentFY}/0001+</span>)
                that resets automatically on 01 April each year.
              </p>
            </div>

            {/* Registered Society Information */}
            <div className="bg-white border border-[#E7E2D8] rounded-xl p-6 space-y-4">
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-widest text-[#78716C]">
                  Beneficiary Registered Society
                </p>
                <h3 className="font-serif text-base font-semibold text-[#1C1917]">
                  {orgProfile.organizationName}
                </h3>
                {orgProfile.tagline && (
                  <p className="text-xs text-[#57534E]">{orgProfile.tagline}</p>
                )}
              </div>

              <p className="text-xs text-[#44403C] leading-relaxed border-t border-[#E7E2D8] pt-3">
                {orgProfile.registeredAddress}
              </p>

              {(orgProfile.contactPhone || orgProfile.officialEmail) && (
                <div className="text-xs text-[#44403C] space-y-1">
                  {orgProfile.contactPhone && (
                    <p>
                      <span className="text-[#78716C]">Helpline:</span>{' '}
                      <span className="font-mono">{orgProfile.contactPhone}</span>
                    </p>
                  )}
                  {orgProfile.officialEmail && (
                    <p>
                      <span className="text-[#78716C]">Official Email:</span>{' '}
                      <span>{orgProfile.officialEmail}</span>
                    </p>
                  )}
                </div>
              )}

              {statutoryEntries.length > 0 && (
                <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#E7E2D8]">
                  {statutoryEntries.map((item) => (
                    <div
                      key={item.label}
                      className="bg-[#FBF9F5] border border-[#E7E2D8] rounded-lg px-3 py-2"
                    >
                      <p className="text-[10px] uppercase tracking-wider text-[#78716C]">
                        {item.label}
                      </p>
                      <p className="font-mono text-xs font-semibold text-[#1C1917] break-all">
                        {item.value}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t border-[#E7E2D8] flex flex-col gap-2 text-xs">
                <Link
                  to="/verify"
                  className="inline-flex items-center gap-1.5 font-semibold text-[#14532D] hover:underline"
                >
                  <SearchCheck className="w-3.5 h-3.5" />
                  <span>Already contributed? Verify &amp; reprint an existing receipt</span>
                </Link>
                <Link
                  to="/preview"
                  className="inline-flex items-center gap-1.5 font-medium text-[#57534E] hover:text-[#14532D]"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Inspect sample Money Receipt &amp; Expense Voucher formats</span>
                </Link>
              </div>
            </div>

            {/* Privacy Assurance */}
            <div className="flex items-start gap-2.5 text-xs text-[#57534E] px-1">
              <CheckCircle2 className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
              <p>
                Your contact details are never publicly listed. Only you (using your exact receipt
                number and registered mobile/email) and authorized society treasurers can access
                your receipt.
              </p>
            </div>
          </aside>
        </div>
      </div>

      {/* Draft Money Receipt Preview Modal */}
      {showDraftPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Draft Money Receipt Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowDraftPreview(false);
          }}
          className="fixed inset-0 z-50 bg-[#1C1917]/60 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-[#FBF9F5] border border-[#E7E2D8] rounded-xl max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 z-10 flex items-center justify-between gap-4 px-5 py-3.5 bg-[#FBF9F5] border-b border-[#E7E2D8]">
              <div>
                <h2 className="font-serif text-base font-semibold text-[#1C1917]">
                  Draft Money Receipt Preview
                </h2>
                <p className="text-xs text-[#57534E]">
                  Final sequential serial number (RCPT/{currentFY}/XXXX) is assigned automatically on
                  submission.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDraftPreview(false)}
                className="p-2 rounded-lg text-[#57534E] hover:bg-[#F1ECE2] hover:text-[#1C1917] transition-colors cursor-pointer"
                aria-label="Close preview"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <MoneyReceiptDocument
                receipt={draftPreviewReceipt}
                orgProfile={orgProfile}
                isSpecimen
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
