import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ExternalLink,
  Layers,
  Scale,
} from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  FUND_CATEGORIES,
  RECEIPT_PAYMENT_MODES,
  type AccountingReceipt,
  type AdminPermission,
  type FundExpenditure,
} from '../types/accounting';
import {
  formatIndianDate,
  formatINR,
  getIndianDateKey,
  getIndianFinancialYear,
  getIndianYearMonth,
  getSafeTimestamp,
} from '../lib/indianFormat';

export { getIndianYearMonth };
export const getIndianDayKey = getIndianDateKey;

export function formatYearMonthLabel(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return yearMonth;
  return new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 15)));
}

function getMonthBoundsLabel(yearMonth: string): string {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!year || !month) return '';
  const start = new Date(Date.UTC(year, month - 1, 1));
  const end = new Date(Date.UTC(year, month, 0));
  const fmt = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}

export interface MonthlySummaryData {
  yearMonth: string;
  monthLabel: string;
  monthBounds: string;
  financialYear: string;
  monthReceipts: AccountingReceipt[];
  monthExpenditures: FundExpenditure[];
  totalReceipts: number;
  totalExpenditures: number;
  netBalance: number;
  avgReceipt: number;
  fundRows: {
    fund: string;
    receiptCount: number;
    receiptTotal: number;
    expenditureCount: number;
    expenditureTotal: number;
    net: number;
  }[];
  paymentModeRows: {
    mode: string;
    count: number;
    total: number;
    sharePct: number;
  }[];
  expenseCategoryRows: {
    category: string;
    count: number;
    total: number;
    sharePct: number;
  }[];
  dailyRows: {
    dayKey: string;
    displayDate: string;
    receiptCount: number;
    receiptTotal: number;
    expenditureCount: number;
    expenditureTotal: number;
    net: number;
  }[];
}

export function computeMonthlySummary(
  receipts: AccountingReceipt[],
  expenditures: FundExpenditure[],
  selectedYearMonth: string
): MonthlySummaryData {
  const monthReceipts = receipts.filter((r) => getIndianYearMonth(r.date) === selectedYearMonth);
  const monthExpenditures = expenditures.filter(
    (e) => getIndianYearMonth(e.date) === selectedYearMonth
  );

  const totalReceipts =
    Math.round(monthReceipts.reduce((sum, r) => sum + (Number(r.amountINR) || 0), 0) * 100) / 100;
  const totalExpenditures =
    Math.round(monthExpenditures.reduce((sum, e) => sum + (Number(e.amountINR) || 0), 0) * 100) /
    100;
  const netBalance = Math.round((totalReceipts - totalExpenditures) * 100) / 100;
  const avgReceipt =
    monthReceipts.length > 0 ? Math.round((totalReceipts / monthReceipts.length) * 100) / 100 : 0;

  const fundRows = FUND_CATEGORIES.map((fund) => {
    const fReceipts = monthReceipts.filter((r) => r.fundCategory === fund);
    const fExps = monthExpenditures.filter((e) => e.fundCategory === fund);
    const receiptTotal =
      Math.round(fReceipts.reduce((sum, r) => sum + (Number(r.amountINR) || 0), 0) * 100) / 100;
    const expenditureTotal =
      Math.round(fExps.reduce((sum, e) => sum + (Number(e.amountINR) || 0), 0) * 100) / 100;
    return {
      fund,
      receiptCount: fReceipts.length,
      receiptTotal,
      expenditureCount: fExps.length,
      expenditureTotal,
      net: Math.round((receiptTotal - expenditureTotal) * 100) / 100,
    };
  });

  const paymentModeRows = RECEIPT_PAYMENT_MODES.map((mode) => {
    const matching = monthReceipts.filter((r) => r.paymentMode === mode);
    const total =
      Math.round(matching.reduce((sum, r) => sum + (Number(r.amountINR) || 0), 0) * 100) / 100;
    return {
      mode,
      count: matching.length,
      total,
      sharePct: totalReceipts > 0 ? Math.round((total / totalReceipts) * 100) : 0,
    };
  });

  const expenseCategoryRows = EXPENSE_CATEGORIES.map((category) => {
    const matching = monthExpenditures.filter((e) => e.category === category);
    const total =
      Math.round(matching.reduce((sum, e) => sum + (Number(e.amountINR) || 0), 0) * 100) / 100;
    return {
      category,
      count: matching.length,
      total,
      sharePct: totalExpenditures > 0 ? Math.round((total / totalExpenditures) * 100) : 0,
    };
  }).filter((row) => row.count > 0);

  const dayMap = new Map<
    string,
    {
      dayKey: string;
      sampleIso: string;
      receiptCount: number;
      receiptTotal: number;
      expenditureCount: number;
      expenditureTotal: number;
    }
  >();

  for (const r of monthReceipts) {
    const key = getIndianDayKey(r.date);
    if (!key) continue;
    const existing = dayMap.get(key) || {
      dayKey: key,
      sampleIso: r.date,
      receiptCount: 0,
      receiptTotal: 0,
      expenditureCount: 0,
      expenditureTotal: 0,
    };
    existing.receiptCount += 1;
    existing.receiptTotal =
      Math.round((existing.receiptTotal + (Number(r.amountINR) || 0)) * 100) / 100;
    dayMap.set(key, existing);
  }

  for (const e of monthExpenditures) {
    const key = getIndianDayKey(e.date);
    if (!key) continue;
    const existing = dayMap.get(key) || {
      dayKey: key,
      sampleIso: e.date,
      receiptCount: 0,
      receiptTotal: 0,
      expenditureCount: 0,
      expenditureTotal: 0,
    };
    existing.expenditureCount += 1;
    existing.expenditureTotal =
      Math.round((existing.expenditureTotal + (Number(e.amountINR) || 0)) * 100) / 100;
    dayMap.set(key, existing);
  }

  const dailyRows = Array.from(dayMap.values())
    .sort((a, b) => b.dayKey.localeCompare(a.dayKey))
    .map((row) => ({
      dayKey: row.dayKey,
      displayDate: formatIndianDate(row.sampleIso),
      receiptCount: row.receiptCount,
      receiptTotal: row.receiptTotal,
      expenditureCount: row.expenditureCount,
      expenditureTotal: row.expenditureTotal,
      net: Math.round((row.receiptTotal - row.expenditureTotal) * 100) / 100,
    }));

  const [yStr, mStr] = selectedYearMonth.split('-');
  const refDate = new Date(
    Date.UTC(Number(yStr) || new Date().getUTCFullYear(), (Number(mStr) || 1) - 1, 15, 6, 30, 0)
  );

  return {
    yearMonth: selectedYearMonth,
    monthLabel: formatYearMonthLabel(selectedYearMonth),
    monthBounds: getMonthBoundsLabel(selectedYearMonth),
    financialYear: getIndianFinancialYear(refDate),
    monthReceipts,
    monthExpenditures,
    totalReceipts,
    totalExpenditures,
    netBalance,
    avgReceipt,
    fundRows,
    paymentModeRows,
    expenseCategoryRows,
    dailyRows,
  };
}

interface MonthlySummaryViewProps {
  summary: MonthlySummaryData;
  currentYearMonth: string;
  availableMonths: string[];
  onSelectMonth: (yearMonth: string) => void;
  hasPermission: (permission: AdminPermission) => boolean;
  loading: boolean;
}

export function MonthlySummaryView({
  summary,
  currentYearMonth,
  availableMonths,
  onSelectMonth,
  hasPermission,
  loading,
}: MonthlySummaryViewProps) {
  const isCurrentMonth = summary.yearMonth === currentYearMonth;
  const totalTxCount = summary.monthReceipts.length + summary.monthExpenditures.length;

  const recentMonthEntries = useMemo(() => {
    const combined = [
      ...summary.monthReceipts.map((r) => ({
        id: `rcpt_${r.id}`,
        type: 'Receipt' as const,
        date: r.date,
        docNo: r.receiptNo,
        party: r.donorName,
        detail: `${r.fundCategory} · ${r.paymentMode}`,
        amountINR: Number(r.amountINR) || 0,
      })),
      ...summary.monthExpenditures.map((e) => ({
        id: `vch_${e.id}`,
        type: 'Expenditure' as const,
        date: e.date,
        docNo: e.voucherNo,
        party: e.payeeName,
        detail: `${e.category} · ${e.fundCategory}`,
        amountINR: Number(e.amountINR) || 0,
      })),
    ];
    return combined.sort((a, b) => getSafeTimestamp(b.date) - getSafeTimestamp(a.date));
  }, [summary.monthReceipts, summary.monthExpenditures]);

  if (loading && totalTxCount === 0) {
    return (
      <div className="bg-white border border-[#E7E2D8] rounded-xl py-14 text-center text-sm text-[#57534E]">
        Aggregating monthly receipts and expenditures from Firestore...
      </div>
    );
  }

  const netStatusLabel =
    summary.netBalance > 0
      ? 'Net Surplus'
      : summary.netBalance < 0
        ? 'Net Deficit'
        : 'Balanced';

  return (
    <div className="space-y-6">
      {/* Period Selector & Context Strip */}
      <section className="bg-white border border-[#E7E2D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
            <span className="font-semibold text-[#14532D]">
              {isCurrentMonth ? 'Current Month Summary' : 'Selected Month Summary'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{summary.monthBounds}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">FY {summary.financialYear}</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#1C1917]">
            {summary.monthLabel} — Receipts &amp; Expenditures
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label htmlFor="monthly-summary-picker" className="sr-only">
            Select month
          </label>
          <select
            id="monthly-summary-picker"
            value={summary.yearMonth}
            onChange={(e) => onSelectMonth(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm font-medium text-[#1C1917]"
          >
            {availableMonths.map((ym) => (
              <option key={ym} value={ym}>
                {formatYearMonthLabel(ym)}
                {ym === currentYearMonth ? ' (Current Month)' : ''}
              </option>
            ))}
          </select>

          {!isCurrentMonth && (
            <button
              type="button"
              onClick={() => onSelectMonth(currentYearMonth)}
              className="px-3 py-2 rounded-lg border border-[#14532D]/35 bg-white hover:bg-[#14532D]/5 text-xs font-semibold text-[#14532D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset to Current Month
            </button>
          )}
        </div>
      </section>

      {/* 4-Column Monthly Financial KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Total Receipts</span>
            <ArrowDownLeft className="w-4 h-4 text-[#14532D]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#14532D]">
            {formatINR(summary.totalReceipts)}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums">
            {summary.monthReceipts.length}{' '}
            {summary.monthReceipts.length === 1 ? 'receipt' : 'receipts'}
            {summary.monthReceipts.length > 0 && ` · Avg ${formatINR(summary.avgReceipt, false)}`}
          </div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Total Expenditures</span>
            <ArrowUpRight className="w-4 h-4 text-[#9A3412]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#9A3412]">
            {formatINR(summary.totalExpenditures)}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums">
            {summary.monthExpenditures.length}{' '}
            {summary.monthExpenditures.length === 1 ? 'voucher' : 'vouchers'} recorded
          </div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Net Monthly Position</span>
            <Scale className="w-4 h-4 text-[#1C1917]" />
          </div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              summary.netBalance > 0
                ? 'text-[#14532D]'
                : summary.netBalance < 0
                  ? 'text-red-700'
                  : 'text-[#1C1917]'
            }`}
          >
            {summary.netBalance > 0 ? '+' : ''}
            {formatINR(summary.netBalance)}
          </div>
          <div className="text-xs text-[#78716C]">
            {netStatusLabel}
            {summary.totalReceipts > 0 && (
              <span className="tabular-nums">
                {' '}
                · {Math.round((summary.totalExpenditures / summary.totalReceipts) * 100)}% utilized
              </span>
            )}
          </div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Monthly Entries</span>
            <Calendar className="w-4 h-4 text-[#57534E]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#1C1917]">{totalTxCount}</div>
          <div className="text-xs text-[#78716C] tabular-nums">
            Across {summary.dailyRows.length}{' '}
            {summary.dailyRows.length === 1 ? 'active day' : 'active days'}
          </div>
        </div>
      </section>

      {totalTxCount === 0 ? (
        <section className="bg-white border border-[#E7E2D8] rounded-xl p-8 sm:p-10 text-center space-y-4">
          <div className="space-y-1.5">
            <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
              No Ledger Entries Recorded in {summary.monthLabel}
            </h3>
            <p className="text-sm text-[#57534E] max-w-md mx-auto">
              Once receipts or expenditure vouchers are dated in {summary.monthLabel}, their
              fund-wise totals, payment mode shares, and daily aggregates will appear here
              automatically.
            </p>
          </div>
          {(hasPermission('record_receipts') || hasPermission('record_expenditures')) && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              {hasPermission('record_receipts') && (
                <Link
                  to="/accounts/new-receipt"
                  className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Record Payment &amp; Issue Receipt
                </Link>
              )}
              {hasPermission('record_expenditures') && (
                <Link
                  to="/accounts/new-expenditure"
                  className="px-4 py-2 rounded-lg border border-[#14532D] text-[#14532D] bg-white hover:bg-[#14532D]/5 text-xs font-semibold whitespace-nowrap"
                >
                  Record Expenditure Voucher
                </Link>
              )}
            </div>
          )}
        </section>
      ) : (
        <>
          {/* Fund-Wise & Channel/Category Breakdown */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Fund-Wise Table */}
            <div className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                    Fund-Wise Monthly Aggregation
                  </h3>
                  <p className="text-xs text-[#78716C]">
                    Inflows, outflows, and net movement per fund account for {summary.monthLabel}
                  </p>
                </div>
                <Layers className="w-4 h-4 text-[#57534E] shrink-0" />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E7E2D8] text-left text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                      <th className="py-2.5 pr-3">Fund Account</th>
                      <th className="py-2.5 px-3 text-right">Receipts</th>
                      <th className="py-2.5 px-3 text-right">Expenditures</th>
                      <th className="py-2.5 pl-3 text-right">Net Movement</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1ECE2]">
                    {summary.fundRows.map((row) => (
                      <tr key={row.fund} className="hover:bg-[#FBF9F5]">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-[#1C1917]">{row.fund}</div>
                          <div className="text-[11px] text-[#78716C] tabular-nums">
                            {row.receiptCount} receipts · {row.expenditureCount} vouchers
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#14532D] whitespace-nowrap">
                          {row.receiptTotal > 0 ? formatINR(row.receiptTotal) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#9A3412] whitespace-nowrap">
                          {row.expenditureTotal > 0 ? formatINR(row.expenditureTotal) : '—'}
                        </td>
                        <td
                          className={`py-3 pl-3 text-right tabular-nums font-semibold whitespace-nowrap ${
                            row.net > 0
                              ? 'text-[#14532D]'
                              : row.net < 0
                                ? 'text-red-700'
                                : 'text-[#57534E]'
                          }`}
                        >
                          {row.net > 0 ? '+' : ''}
                          {formatINR(row.net)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#E7E2D8] bg-[#FBF9F5] font-semibold">
                      <td className="py-3 pr-3 text-[#1C1917]">Monthly Total</td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#14532D] whitespace-nowrap">
                        {formatINR(summary.totalReceipts)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#9A3412] whitespace-nowrap">
                        {formatINR(summary.totalExpenditures)}
                      </td>
                      <td
                        className={`py-3 pl-3 text-right tabular-nums whitespace-nowrap ${
                          summary.netBalance >= 0 ? 'text-[#1C1917]' : 'text-red-700'
                        }`}
                      >
                        {summary.netBalance > 0 ? '+' : ''}
                        {formatINR(summary.netBalance)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>

            {/* Right Column: Payment Modes & Expense Categories */}
            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Receipts by Payment Mode
                </h3>
                {summary.monthReceipts.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    No receipts recorded in {summary.monthLabel}.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {summary.paymentModeRows
                      .filter((m) => m.count > 0)
                      .map((item) => (
                        <div key={item.mode} className="space-y-1">
                          <div className="flex items-center justify-between text-sm">
                            <span className="font-medium text-[#1C1917]">{item.mode}</span>
                            <span className="font-semibold tabular-nums text-[#14532D]">
                              {formatINR(item.total)}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-[#F1ECE2] overflow-hidden">
                            <div
                              className="h-full bg-[#14532D] rounded-full"
                              style={{ width: `${Math.max(item.sharePct, 4)}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-[#78716C] tabular-nums">
                            <span>
                              {item.count} {item.count === 1 ? 'receipt' : 'receipts'}
                            </span>
                            <span>{item.sharePct}% of monthly receipts</span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Expenditures by Category
                </h3>
                {summary.expenseCategoryRows.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    No expenditure vouchers recorded in {summary.monthLabel}.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {summary.expenseCategoryRows.map((item) => (
                      <div key={item.category} className="space-y-1">
                        <div className="flex items-center justify-between text-sm">
                          <span className="font-medium text-[#1C1917]">{item.category}</span>
                          <span className="font-semibold tabular-nums text-[#9A3412]">
                            {formatINR(item.total)}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[#F1ECE2] overflow-hidden">
                          <div
                            className="h-full bg-[#9A3412] rounded-full"
                            style={{ width: `${Math.max(item.sharePct, 4)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#78716C] tabular-nums">
                          <span>
                            {item.count} {item.count === 1 ? 'voucher' : 'vouchers'}
                          </span>
                          <span>{item.sharePct}% of monthly spending</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Daily Rollup Table */}
          <section className="bg-white border border-[#E7E2D8] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Daily Summary — {summary.monthLabel}
                </h3>
                <p className="text-xs text-[#78716C]">
                  Day-by-day totals aggregated across receipts and expenditure vouchers
                </p>
              </div>
              <span className="text-xs text-[#78716C] tabular-nums">
                {summary.dailyRows.length}{' '}
                {summary.dailyRows.length === 1 ? 'active day' : 'active days'}
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F5F1E8] border-b border-[#E7E2D8]">
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-3 text-right">Receipts</th>
                    <th className="py-3 px-3 text-right">Total Receipts (₹)</th>
                    <th className="py-3 px-3 text-right">Vouchers</th>
                    <th className="py-3 px-3 text-right">Total Expenditures (₹)</th>
                    <th className="py-3 px-5 text-right">Daily Net (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE2]">
                  {summary.dailyRows.map((day) => (
                    <tr key={day.dayKey} className="hover:bg-[#FBF9F5]">
                      <td className="py-3 px-5 font-medium text-[#1C1917] tabular-nums whitespace-nowrap">
                        {day.displayDate}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-[#57534E] tabular-nums">
                        {day.receiptCount}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-[#14532D] tabular-nums whitespace-nowrap">
                        {day.receiptTotal > 0 ? formatINR(day.receiptTotal) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-[#57534E] tabular-nums">
                        {day.expenditureCount}
                      </td>
                      <td className="py-3 px-3 text-right font-medium text-[#9A3412] tabular-nums whitespace-nowrap">
                        {day.expenditureTotal > 0 ? formatINR(day.expenditureTotal) : '—'}
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-semibold tabular-nums whitespace-nowrap ${
                          day.net > 0
                            ? 'text-[#14532D]'
                            : day.net < 0
                              ? 'text-red-700'
                              : 'text-[#57534E]'
                        }`}
                      >
                        {day.net > 0 ? '+' : ''}
                        {formatINR(day.net)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Itemized Transactions for Selected Month */}
          <section className="bg-white border border-[#E7E2D8] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                Entries Included in {summary.monthLabel}
              </h3>
              <span className="text-xs text-[#78716C] tabular-nums">
                {recentMonthEntries.length} total entries
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F5F1E8] border-b border-[#E7E2D8]">
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                    <th className="py-3 px-5">Date</th>
                    <th className="py-3 px-3">Ref No.</th>
                    <th className="py-3 px-3">Type</th>
                    <th className="py-3 px-3">Donor / Payee</th>
                    <th className="py-3 px-5 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE2]">
                  {recentMonthEntries.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FBF9F5]">
                      <td className="py-3 px-5 text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                        {formatIndianDate(item.date)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold whitespace-nowrap">
                        {item.type === 'Receipt' ? (
                          <Link
                            to={`/receipt/${encodeURIComponent(item.docNo)}`}
                            className="inline-flex items-center gap-1 text-[#14532D] hover:underline"
                          >
                            <span>{item.docNo}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          <Link
                            to={`/voucher/${encodeURIComponent(item.docNo)}`}
                            className="inline-flex items-center gap-1 text-[#9A3412] hover:underline"
                          >
                            <span>{item.docNo}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs font-medium text-[#57534E] whitespace-nowrap">
                        {item.type}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#1C1917]">{item.party}</div>
                        <div className="text-[11px] text-[#78716C]">{item.detail}</div>
                      </td>
                      <td
                        className={`py-3 px-5 text-right font-semibold tabular-nums whitespace-nowrap ${
                          item.type === 'Receipt' ? 'text-[#14532D]' : 'text-[#9A3412]'
                        }`}
                      >
                        {item.type === 'Receipt' ? '+' : '−'}
                        {formatINR(item.amountINR)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
