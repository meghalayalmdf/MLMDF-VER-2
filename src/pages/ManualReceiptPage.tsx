import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ExternalLink,
  Eye,
  Globe2,
  Hash,
  IndianRupee,
  Receipt,
  X,
} from 'lucide-react';
import { MoneyReceiptDocument } from '../components/MoneyReceiptDocument';
import {
  FUND_CATEGORIES,
  MANUAL_RECEIPT_PAYMENT_MODES,
  SUPPORTED_FOREIGN_CURRENCIES,
  type FundCategory,
  type ReceiptPaymentMode,
} from '../types/accounting';
import { useAdminAccounting } from '../context/AdminAccountingContext';
import { useOrgProfile } from '../context/OrgProfileContext';
import { createManualReceiptApi } from '../lib/apiClient';
import { formatUserFriendlyError } from '../lib/firebase';
import {
  formatFinancialYearPeriod,
  formatIndianDate,
  formatINR,
  formatReceiptNo,
  getIndianFinancialYear,
  getTodayInputDate,
  isValidPanNumber,
  normalizeAccountingDateIso,
  normalizeIndianPhone,
  numberToIndianWords,
} from '../lib/indianFormat';

const QUICK_AMOUNTS = [500, 1000, 2500, 5000, 10000] as const;

const REFERENCE_PLACEHOLDERS: Record<ReceiptPaymentMode, string> = {
  Cash: 'Optional cash register / slip ref',
  UPI: 'UPI Transaction ID / 12-digit UTR',
  'NEFT/RTGS/IMPS': 'Bank UTR / Reference Number',
  Cheque: 'Cheque No. & Drawee Bank',
  Card: 'POS Auth / RRN Reference',
  NetBanking: 'Bank Transfer Reference ID',
};

export function ManualReceiptPage() {
  const { receipts, counters, appendReceipt, hasPermission } = useAdminAccounting();
  const { orgProfile } = useOrgProfile();
  const navigate = useNavigate();

  const [date, setDate] = useState(getTodayInputDate());
  const [donorName, setDonorName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [panNumber, setPanNumber] = useState('');
  const [fundCategory, setFundCategory] = useState<FundCategory>('General Fund');
  const [paymentMode, setPaymentMode] = useState<ReceiptPaymentMode>('Cash');
  const [referenceNo, setReferenceNo] = useState('');
  const [remarks, setRemarks] = useState('');

  // Foreign currency entry toggle
  const [isForeignCurrency, setIsForeignCurrency] = useState(false);
  const [currency, setCurrency] = useState('USD');
  const [foreignAmount, setForeignAmount] = useState('');
  const [exchangeRate, setExchangeRate] = useState('');
  const [amountINRInput, setAmountINRInput] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showPreview, setShowPreview] = useState(false);

  const selectedFY = useMemo(() => {
    return getIndianFinancialYear(normalizeAccountingDateIso(date));
  }, [date]);

  useEffect(() => {
    if (!showPreview) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowPreview(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [showPreview]);

  const nextReceiptPreview = useMemo(() => {
    const counter = counters.find((c) => c.financialYear === selectedFY);
    const maxFromReceipts = receipts
      .filter((r) => r.financialYear === selectedFY)
      .reduce((max, r) => {
        const match = r.receiptNo.match(/\/(\d+)$/);
        const num = match ? Number(match[1]) : 0;
        return Math.max(max, num);
      }, 0);
    const lastSerial = Math.max(counter?.lastReceiptNumber || 0, maxFromReceipts);
    return formatReceiptNo(selectedFY, lastSerial + 1);
  }, [counters, receipts, selectedFY]);

  const recentReceipts = useMemo(() => receipts.slice(0, 6), [receipts]);

  const computedINR = isForeignCurrency
    ? Math.round((Number(foreignAmount) || 0) * (Number(exchangeRate) || 0) * 100) / 100
    : Math.round((Number(amountINRInput) || 0) * 100) / 100;

  const handleToggleForeign = (enabled: boolean) => {
    setIsForeignCurrency(enabled);
    if (enabled && fundCategory === 'General Fund') {
      setFundCategory('Foreign Contribution (FCRA)');
      setPaymentMode('NEFT/RTGS/IMPS');
    } else if (!enabled && fundCategory === 'Foreign Contribution (FCRA)') {
      setFundCategory('General Fund');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = donorName.trim();
    const normalizedPhone = normalizeIndianPhone(phone);

    if (trimmedName.length < 2 || trimmedName.length > 140) {
      setError('Donor / payer full name must be between 2 and 140 characters.');
      return;
    }
    if (normalizedPhone.length < 10 || normalizedPhone.length > 20) {
      setError('Please enter a valid contact/mobile number (10 to 20 digits).');
      return;
    }
    if (panNumber.trim() && !isValidPanNumber(panNumber)) {
      setError('Invalid PAN format. Expected 10 characters like ABCDE1234F.');
      return;
    }
    if (isForeignCurrency) {
      const fxRate = Number(exchangeRate);
      if (!Number.isFinite(fxRate) || fxRate <= 0 || fxRate > 10000) {
        setError('Please enter a valid bank INR conversion rate (greater than 0 and up to 10,000).');
        return;
      }
    }
    if (!Number.isFinite(computedINR) || computedINR <= 0 || computedINR > 100000000) {
      setError(
        isForeignCurrency
          ? 'Enter a valid foreign amount and conversion rate totaling up to ₹10,00,00,000.'
          : 'Please enter a valid payment amount in INR (between ₹1 and ₹10,00,00,000).'
      );
      return;
    }

    const parsedDate = date ? new Date(`${date}T12:00:00+05:30`) : null;
    if (parsedDate && Number.isNaN(parsedDate.getTime())) {
      setError('Please select a valid receipt date.');
      return;
    }

    setSubmitting(true);
    try {
      const isoDate = parsedDate ? parsedDate.toISOString() : undefined;
      const result = await createManualReceiptApi({
        date: isoDate,
        donorName: trimmedName,
        phone: phone.trim(),
        email: email.trim(),
        address: address.trim(),
        panNumber: panNumber.trim().toUpperCase(),
        fundCategory,
        paymentMode,
        referenceNo: referenceNo.trim(),
        remarks: remarks.trim(),
        isForeignCurrency,
        currency: isForeignCurrency ? currency : 'INR',
        foreignAmount: isForeignCurrency ? Number(foreignAmount) : undefined,
        exchangeRate: isForeignCurrency ? Number(exchangeRate) : 1,
        amountINR: computedINR,
      });

      appendReceipt(result.receipt);
      const tokenQuery = result.viewToken
        ? `?token=${encodeURIComponent(result.viewToken)}`
        : '';
      navigate(
        `/receipt/${encodeURIComponent(result.receipt.receiptNo)}${tokenQuery}`,
        {
          state: {
            receipt: result.receipt,
            orgProfile,
          },
        }
      );
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to generate money receipt.'));
      setSubmitting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Admin Payment Entry Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="border-b border-[#E7E2D8] pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
              Record Payment &amp; Auto-Generate Money Receipt
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              Enter any payment received via Cash, UPI, Bank Transfer (NEFT/RTGS/IMPS), Cheque,
              Card, or Foreign Remittance. Serial numbers run per Financial Year (01 April – 31
              March) and reset automatically to <span className="font-mono">0001</span> each new
              year.
            </p>
          </div>
          <div className="rounded-xl border border-[#14532D]/25 bg-[#F0F7F2] px-3.5 py-2.5 shrink-0">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#14532D]">
              <Hash className="w-3 h-3" />
              <span>Next Auto Serial No.</span>
            </div>
            <div className="font-mono text-sm font-bold text-[#14532D] mt-0.5 tabular-nums">
              {nextReceiptPreview}
            </div>
            <div className="text-[11px] text-[#57534E] mt-0.5 tabular-nums">
              FY {selectedFY} · {formatFinancialYearPeriod(selectedFY)}
            </div>
          </div>
        </div>

        {/* Foreign Currency Toggle */}
        <div className="rounded-xl border border-[#E7E2D8] bg-[#FBF9F5] p-4 flex items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <Globe2 className="w-5 h-5 text-[#14532D] mt-0.5 shrink-0" />
            <div>
              <div className="text-sm font-semibold text-[#1C1917]">
                Foreign Currency Payment Entry
              </div>
              <p className="text-xs text-[#57534E]">
                Enable for USD, EUR, GBP, or other remittances to enter the foreign amount and
                bank INR conversion rate.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              checked={isForeignCurrency}
              onChange={(e) => handleToggleForeign(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-11 h-6 bg-[#D6D3D1] rounded-full peer peer-checked:bg-[#14532D] after:content-[''] after:absolute after:top-0.5 after:left-[2px] after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5" />
          </label>
        </div>

        {/* Amount & Currency Section */}
        {isForeignCurrency ? (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#14532D]/25 bg-[#F0F7F2] p-4">
            <div className="space-y-1.5">
              <label htmlFor="manual-currency" className="block text-xs font-semibold text-[#1C1917]">
                Currency <span className="text-red-700">*</span>
              </label>
              <select
                id="manual-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              >
                {SUPPORTED_FOREIGN_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="manual-foreign-amt" className="block text-xs font-semibold text-[#1C1917]">
                Foreign Amount ({currency}) <span className="text-red-700">*</span>
              </label>
              <input
                id="manual-foreign-amt"
                type="number"
                step="any"
                min="0.01"
                max="100000000"
                required
                value={foreignAmount}
                onChange={(e) => setForeignAmount(e.target.value)}
                placeholder="e.g. 500"
                className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm tabular-nums font-semibold"
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="manual-fx-rate" className="block text-xs font-semibold text-[#1C1917]">
                Bank Rate (INR / {currency}) <span className="text-red-700">*</span>
              </label>
              <input
                id="manual-fx-rate"
                type="number"
                step="any"
                min="0.01"
                max="10000"
                required
                value={exchangeRate}
                onChange={(e) => setExchangeRate(e.target.value)}
                placeholder="e.g. 84.50"
                className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm tabular-nums font-semibold"
              />
            </div>
            <div className="sm:col-span-3 pt-2 border-t border-[#14532D]/15 flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-xs font-semibold text-[#14532D]">
                Auto-Calculated INR Equivalent:
              </span>
              <span className="text-lg font-bold tabular-nums text-[#14532D]">
                {formatINR(computedINR)}
              </span>
              {computedINR > 0 && (
                <p className="w-full text-xs italic text-[#44403C]">
                  {numberToIndianWords(computedINR)}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label htmlFor="manual-amount-inr" className="block text-sm font-semibold text-[#1C1917]">
              Payment Amount Received (INR) <span className="text-red-700">*</span>
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {QUICK_AMOUNTS.map((amt) => {
                const isSelected = Number(amountINRInput) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setAmountINRInput(String(amt))}
                    className={`py-2 px-2 rounded-lg border text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#14532D] border-[#14532D] text-white'
                        : 'bg-[#FBF9F5] border-[#D6D3D1] text-[#1C1917] hover:border-[#14532D]'
                    }`}
                  >
                    ₹{amt.toLocaleString('en-IN')}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#57534E]">
                    <IndianRupee className="w-4 h-4" />
                  </span>
                  <input
                    id="manual-amount-inr"
                    type="number"
                    step="any"
                    min="1"
                    max="100000000"
                    required
                    value={amountINRInput}
                    onChange={(e) => setAmountINRInput(e.target.value)}
                    placeholder="Enter exact amount received"
                    className="w-full pl-10 pr-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-base font-semibold tabular-nums text-[#1C1917]"
                  />
                </div>
                {computedINR > 0 && (
                  <p className="text-xs italic text-[#57534E]">{numberToIndianWords(computedINR)}</p>
                )}
              </div>

              <div className="space-y-1">
                <input
                  id="manual-date"
                  type="date"
                  required
                  aria-label="Receipt date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm tabular-nums text-[#1C1917]"
                />
                <p className="text-[11px] text-[#78716C] tabular-nums">
                  FY <span className="font-mono">{selectedFY}</span> ({formatFinancialYearPeriod(selectedFY)})
                </p>
              </div>
            </div>
          </div>
        )}

        {isForeignCurrency && (
          <div className="space-y-1.5 max-w-xs">
            <label htmlFor="manual-date-fx" className="block text-sm font-medium text-[#1C1917]">
              Receipt Date <span className="text-red-700">*</span>
            </label>
            <input
              id="manual-date-fx"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm tabular-nums text-[#1C1917]"
            />
            <p className="text-[11px] text-[#78716C] tabular-nums">
              FY <span className="font-mono">{selectedFY}</span> ({formatFinancialYearPeriod(selectedFY)})
            </p>
          </div>
        )}

        {/* Fund Category, Payment Mode & Reference */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="manual-fund" className="block text-sm font-medium text-[#1C1917]">
              Fund / Purpose <span className="text-red-700">*</span>
            </label>
            <select
              id="manual-fund"
              value={fundCategory}
              onChange={(e) => setFundCategory(e.target.value as FundCategory)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            >
              {FUND_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-mode" className="block text-sm font-medium text-[#1C1917]">
              Payment Mode Received <span className="text-red-700">*</span>
            </label>
            <select
              id="manual-mode"
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as ReceiptPaymentMode)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            >
              {MANUAL_RECEIPT_PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-ref" className="block text-sm font-medium text-[#1C1917]">
              Transaction / UTR / Cheque Ref
            </label>
            <input
              id="manual-ref"
              type="text"
              maxLength={100}
              value={referenceNo}
              onChange={(e) => setReferenceNo(e.target.value)}
              placeholder={REFERENCE_PLACEHOLDERS[paymentMode]}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm text-[#1C1917]"
            />
          </div>
        </div>

        {/* Donor / Payer Details */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E7E2D8]">
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="manual-donor-name" className="block text-sm font-medium text-[#1C1917]">
              Received From (Donor / Payer Full Name) <span className="text-red-700">*</span>
            </label>
            <input
              id="manual-donor-name"
              type="text"
              required
              maxLength={140}
              value={donorName}
              onChange={(e) => setDonorName(e.target.value)}
              placeholder="Full name or organization as it should appear on the money receipt"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-phone" className="block text-sm font-medium text-[#1C1917]">
              Mobile / Phone Number <span className="text-red-700">*</span>
            </label>
            <input
              id="manual-phone"
              type="tel"
              required
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10-digit mobile number"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm tabular-nums text-[#1C1917]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-email" className="block text-sm font-medium text-[#1C1917]">
              Email Address <span className="text-xs text-[#78716C]">(Optional)</span>
            </label>
            <input
              id="manual-email"
              type="email"
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Optional email address"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="manual-address" className="block text-sm font-medium text-[#1C1917]">
              Postal Address <span className="text-xs text-[#78716C]">(Optional)</span>
            </label>
            <input
              id="manual-address"
              type="text"
              maxLength={360}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Street, City, State, PIN"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-pan" className="block text-sm font-medium text-[#1C1917]">
              PAN Number <span className="text-xs text-[#78716C]">(Optional — for 80G)</span>
            </label>
            <input
              id="manual-pan"
              type="text"
              maxLength={10}
              value={panNumber}
              onChange={(e) => setPanNumber(e.target.value.toUpperCase())}
              placeholder="ABCDE1234F"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm uppercase text-[#1C1917]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="manual-remarks" className="block text-sm font-medium text-[#1C1917]">
              Remarks / Narration <span className="text-xs text-[#78716C]">(Optional)</span>
            </label>
            <input
              id="manual-remarks"
              type="text"
              maxLength={360}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Bank branch, cheque date, or purpose details"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => setShowPreview(true)}
            className="sm:w-auto py-3.5 px-5 rounded-xl border border-[#14532D] text-[#14532D] bg-white hover:bg-[#F0F7F2] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-4 h-4 shrink-0" />
            <span>Preview Receipt</span>
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-3.5 px-6 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white font-semibold text-sm sm:text-base flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Receipt className="w-4 h-4 shrink-0" />
            <span>
              {submitting
                ? 'Generating Sequential Money Receipt...'
                : `Record Payment & Auto-Generate Receipt (${nextReceiptPreview})`}
            </span>
          </button>
        </div>
      </form>

      {showPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Draft Money Receipt Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPreview(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
        >
          <div className="w-full max-w-4xl my-6 space-y-4">
            <div className="bg-white border border-[#E7E2D8] rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#1C1917]">
                  Draft Money Receipt Preview ({nextReceiptPreview})
                </div>
                <div className="text-xs text-[#57534E]">
                  Preview only — submit the form to issue and save this money receipt.
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowPreview(false)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6D3D1] text-xs font-semibold text-[#1C1917] hover:bg-[#F5F1E8] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
                <span>Close</span>
              </button>
            </div>
            <MoneyReceiptDocument
              isSpecimen
              orgProfile={orgProfile}
              receipt={{
                id: 'draft_receipt_preview',
                receiptNo: nextReceiptPreview,
                date: normalizeAccountingDateIso(date),
                financialYear: selectedFY,
                donorName: donorName.trim() || 'Sample Donor Name',
                phone: phone.trim() || '9862000000',
                email: email.trim(),
                address: address.trim(),
                panNumber: panNumber.trim().toUpperCase(),
                fundCategory,
                amountINR: computedINR > 0 ? computedINR : 1000,
                currency: isForeignCurrency ? currency : 'INR',
                foreignAmount:
                  isForeignCurrency && Number(foreignAmount) > 0
                    ? Number(foreignAmount)
                    : undefined,
                exchangeRate:
                  isForeignCurrency && Number(exchangeRate) > 0 ? Number(exchangeRate) : 1,
                paymentMode,
                referenceNo:
                  referenceNo.trim() || (paymentMode === 'Cash' ? 'CASH-DESK' : 'PENDING-REF'),
                gatewayPaymentId: '',
                sourceChannel: 'manual_desk',
                remarks: remarks.trim(),
                createdBy: orgProfile.officialEmail || 'accounts@mlmdf.org',
              }}
            />
          </div>
        </div>
      )}

      {/* Right Column: Recent Serial Money Receipts */}
      <aside className="lg:col-span-4 bg-white border border-[#E7E2D8] rounded-2xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-[#E7E2D8] pb-3">
          <div>
            <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
              Recent Money Receipts
            </h3>
            <p className="text-[11px] text-[#78716C]">
              Continuous serial sequence for FY {selectedFY}
            </p>
          </div>
          {hasPermission('view_ledger') && (
            <Link
              to="/accounts/ledger"
              className="text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap"
            >
              View All
            </Link>
          )}
        </div>

        {recentReceipts.length === 0 ? (
          <p className="text-xs text-[#78716C] py-6 text-center">
            No money receipts issued yet. The first recorded payment will automatically receive{' '}
            <span className="font-mono font-semibold text-[#1C1917]">{nextReceiptPreview}</span>.
          </p>
        ) : (
          <ul className="divide-y divide-[#F1ECE2]">
            {recentReceipts.map((r) => (
              <li key={r.id} className="py-3 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      to={`/receipt/${encodeURIComponent(r.receiptNo)}`}
                      className="inline-flex items-center gap-1 font-mono text-xs font-bold text-[#14532D] hover:underline"
                    >
                      <span>{r.receiptNo}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </Link>
                    <div className="text-sm font-medium text-[#1C1917] truncate mt-0.5">
                      {r.donorName}
                    </div>
                    <div className="text-[11px] text-[#78716C]">
                      {formatIndianDate(r.date)} · {r.paymentMode}
                    </div>
                  </div>
                  <div className="text-right font-semibold text-sm tabular-nums text-[#14532D] shrink-0">
                    {formatINR(r.amountINR, false)}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </aside>
    </div>
  );
}
