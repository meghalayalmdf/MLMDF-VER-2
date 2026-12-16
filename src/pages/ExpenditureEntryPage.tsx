import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, ExternalLink, Eye, Hash, PlusCircle, X } from 'lucide-react';
import {
  EXPENDITURE_PAYMENT_MODES,
  EXPENSE_CATEGORIES,
  FUND_CATEGORIES,
  type ExpenseCategory,
  type ExpenditurePaymentMode,
  type FundCategory,
  type FundExpenditure,
} from '../types/accounting';
import { useAdminAccounting } from '../context/AdminAccountingContext';
import { useOrgProfile } from '../context/OrgProfileContext';
import { createExpenditureApi } from '../lib/apiClient';
import { formatUserFriendlyError } from '../lib/firebase';
import {
  formatFinancialYearPeriod,
  formatINR,
  formatVoucherNo,
  getIndianFinancialYear,
  getTodayInputDate,
  normalizeAccountingDateIso,
  numberToIndianWords,
} from '../lib/indianFormat';
import { ExpenseVoucherDocument } from '../components/ExpenseVoucherDocument';

export function ExpenditureEntryPage() {
  const { user, expenditures, counters, appendExpenditure, hasPermission } = useAdminAccounting();
  const { orgProfile } = useOrgProfile();

  const [date, setDate] = useState(getTodayInputDate());
  const [payeeName, setPayeeName] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('Program & Welfare');
  const [fundCategory, setFundCategory] = useState<FundCategory>('General Fund');
  const [amountInput, setAmountInput] = useState('');
  const [paymentMode, setPaymentMode] = useState<ExpenditurePaymentMode>('Bank Transfer (NEFT/RTGS)');
  const [billReference, setBillReference] = useState('');
  const [remarks, setRemarks] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdVoucher, setCreatedVoucher] = useState<FundExpenditure | null>(null);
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

  const nextVoucherPreview = useMemo(() => {
    const counter = counters.find((c) => c.financialYear === selectedFY);
    const maxFromVouchers = expenditures
      .filter((e) => e.financialYear === selectedFY)
      .reduce((max, e) => {
        const match = e.voucherNo.match(/\/(\d+)$/);
        const num = match ? Number(match[1]) : 0;
        return Math.max(max, num);
      }, 0);
    const lastSerial = Math.max(counter?.lastVoucherNumber || 0, maxFromVouchers);
    return formatVoucherNo(selectedFY, lastSerial + 1);
  }, [counters, expenditures, selectedFY]);

  const parsedAmount = Number(amountInput);
  const isValidAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= 100000000;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setCreatedVoucher(null);

    const trimmedPayee = payeeName.trim();
    if (trimmedPayee.length < 2 || trimmedPayee.length > 140) {
      setError('Payee / Vendor name must be between 2 and 140 characters.');
      return;
    }
    if (!isValidAmount) {
      setError('Please enter a valid expenditure amount in INR (between ₹1 and ₹10,00,00,000).');
      return;
    }

    const parsedDate = date ? new Date(`${date}T12:00:00+05:30`) : new Date();
    if (Number.isNaN(parsedDate.getTime())) {
      setError('Please select a valid expenditure date.');
      return;
    }

    setSubmitting(true);
    try {
      const isoDate = parsedDate.toISOString();
      const { expenditure } = await createExpenditureApi({
        date: isoDate,
        payeeName: trimmedPayee,
        category,
        fundCategory,
        amountINR: Math.round(parsedAmount * 100) / 100,
        paymentMode,
        billReference: billReference.trim(),
        remarks: remarks.trim(),
      });

      appendExpenditure(expenditure);
      setCreatedVoucher(expenditure);

      // Reset form fields for quick next entry
      setPayeeName('');
      setAmountInput('');
      setBillReference('');
      setRemarks('');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to record expenditure voucher.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      {createdVoucher && (
        <div
          role="status"
          className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-800 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-sm font-semibold text-emerald-950">
                Voucher <span className="font-mono">{createdVoucher.voucherNo}</span> Recorded
              </div>
              <p className="text-xs text-emerald-900">
                Paid {formatINR(createdVoucher.amountINR)} to {createdVoucher.payeeName} (
                {createdVoucher.category} · {createdVoucher.fundCategory}).
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <Link
              to={`/voucher/${encodeURIComponent(createdVoucher.voucherNo)}`}
              state={{ voucher: createdVoucher, orgProfile }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#9A3412] text-white text-xs font-semibold hover:bg-[#9A3412]/90 whitespace-nowrap shrink-0"
            >
              <span>View / Print Voucher</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </Link>
            {hasPermission('view_ledger') && (
              <Link
                to="/accounts/ledger"
                className="text-xs font-semibold text-emerald-900 underline whitespace-nowrap shrink-0"
              >
                View in Ledger
              </Link>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="border-b border-[#E7E2D8] pb-4 flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
              Record Outgoing Expenditure
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              Voucher serial numbers run per Financial Year (01 April – 31 March) and reset
              automatically to <span className="font-mono">0001</span> each new year before posting
              to the unified Daybook.
            </p>
          </div>
          <div className="rounded-xl border border-[#9A3412]/25 bg-[#FEF7F2] px-3.5 py-2.5 shrink-0">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#9A3412]">
              <Hash className="w-3 h-3" />
              <span>Next Auto Voucher No.</span>
            </div>
            <div className="font-mono text-sm font-bold text-[#9A3412] mt-0.5 tabular-nums">
              {nextVoucherPreview}
            </div>
            <div className="text-[11px] text-[#57534E] mt-0.5 tabular-nums">
              FY {selectedFY} · {formatFinancialYearPeriod(selectedFY)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="exp-date" className="block text-sm font-medium text-[#1C1917]">
              Expenditure Date <span className="text-red-700">*</span>
            </label>
            <input
              id="exp-date"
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

          <div className="space-y-1.5">
            <label htmlFor="exp-amount" className="block text-sm font-medium text-[#1C1917]">
              Amount Paid (INR) <span className="text-red-700">*</span>
            </label>
            <input
              id="exp-amount"
              type="number"
              step="any"
              min="1"
              max="100000000"
              required
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              placeholder="e.g. 12500"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-base font-semibold tabular-nums text-[#1C1917]"
            />
            {isValidAmount && (
              <p className="text-xs italic text-[#57534E]">{numberToIndianWords(parsedAmount)}</p>
            )}
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="exp-payee" className="block text-sm font-medium text-[#1C1917]">
              Payee / Vendor Name <span className="text-red-700">*</span>
            </label>
            <input
              id="exp-payee"
              type="text"
              required
              maxLength={140}
              value={payeeName}
              onChange={(e) => setPayeeName(e.target.value)}
              placeholder="Vendor, supplier, team member, or beneficiary name"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-category" className="block text-sm font-medium text-[#1C1917]">
              Expense Category <span className="text-red-700">*</span>
            </label>
            <select
              id="exp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-fund" className="block text-sm font-medium text-[#1C1917]">
              Source Fund Account <span className="text-red-700">*</span>
            </label>
            <select
              id="exp-fund"
              value={fundCategory}
              onChange={(e) => setFundCategory(e.target.value as FundCategory)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            >
              {FUND_CATEGORIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-mode" className="block text-sm font-medium text-[#1C1917]">
              Payment Mode <span className="text-red-700">*</span>
            </label>
            <select
              id="exp-mode"
              value={paymentMode}
              onChange={(e) => setPaymentMode(e.target.value as ExpenditurePaymentMode)}
              className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            >
              {EXPENDITURE_PAYMENT_MODES.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-bill" className="block text-sm font-medium text-[#1C1917]">
              Vendor Invoice / Bill Number
            </label>
            <input
              id="exp-bill"
              type="text"
              maxLength={100}
              value={billReference}
              onChange={(e) => setBillReference(e.target.value)}
              placeholder="e.g. INV-2026-089"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm text-[#1C1917]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="exp-remarks" className="block text-sm font-medium text-[#1C1917]">
              Remarks / Narration <span className="text-xs text-[#78716C]">(Optional)</span>
            </label>
            <textarea
              id="exp-remarks"
              rows={2}
              maxLength={400}
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="Brief description of purpose, program, or approval reference"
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
            className="sm:w-auto py-3 px-5 rounded-xl border border-[#9A3412] text-[#9A3412] bg-white hover:bg-[#FEF7F2] font-semibold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Voucher</span>
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-3 px-6 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>
              {submitting ? 'Generating Sequential Voucher...' : 'Record Expenditure Voucher'}
            </span>
          </button>
        </div>
      </form>

      {showPreview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Draft Expense Voucher Preview"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPreview(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px] overflow-y-auto p-4 sm:p-6 flex items-start justify-center"
        >
          <div className="w-full max-w-4xl my-6 space-y-4">
            <div className="bg-white border border-[#E7E2D8] rounded-xl px-4 py-3 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#1C1917]">
                  Draft Expense Voucher Preview ({nextVoucherPreview})
                </div>
                <div className="text-xs text-[#57534E]">
                  Preview only — click &ldquo;Record Expenditure Voucher&rdquo; to save and post to
                  the ledger.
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
            <ExpenseVoucherDocument
              isSpecimen
              orgProfile={orgProfile}
              voucher={{
                id: 'draft_voucher_preview',
                voucherNo: nextVoucherPreview,
                date: normalizeAccountingDateIso(date),
                financialYear: selectedFY,
                payeeName: payeeName.trim() || 'Sample Payee / Vendor Name',
                category,
                fundCategory,
                amountINR: isValidAmount ? Math.round(parsedAmount * 100) / 100 : 12500,
                paymentMode,
                billReference: billReference.trim() || 'NO-BILL-REF',
                remarks: remarks.trim(),
                enteredBy: user.email || orgProfile.officialEmail || 'accounts@mlmdf.org',
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
