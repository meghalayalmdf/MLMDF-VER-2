import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Layers,
  Percent,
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
import { formatINR, getIndianFinancialYear } from '../lib/indianFormat';
import { getIndianYearMonth } from './MonthlySummaryView';

export interface YearlyMonthRow {
  yearMonth: string; // e.g. "2026-04"
  shortLabel: string; // e.g. "Apr"
  fullLabel: string; // e.g. "April 2026"
  donationCount: number;
  donationTotal: number;
  expenditureCount: number;
  expenditureTotal: number;
  net: number;
  cumulativeBalance: number;
}

export interface YearlySummaryData {
  financialYear: string; // e.g. "2026-27"
  periodBounds: string; // e.g. "01 Apr 2026 – 31 Mar 2027"
  yearReceipts: AccountingReceipt[];
  yearExpenditures: FundExpenditure[];
  totalDonations: number;
  totalExpenditures: number;
  netBalance: number;
  avgDonation: number;
  utilizationPct: number | null;
  activeMonthsCount: number;
  monthlyRows: YearlyMonthRow[];
  fundRows: {
    fund: string;
    donationCount: number;
    donationTotal: number;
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
}

function getFiscalYearStartYear(fy: string): number {
  const match = fy.match(/^(\d{4})/);
  if (match) return Number(match[1]);
  const fallbackFy = getIndianFinancialYear();
  return Number(fallbackFy.slice(0, 4));
}

function buildFiscalYearMonths(fy: string): { yearMonth: string; shortLabel: string; fullLabel: string }[] {
  const startYear = getFiscalYearStartYear(fy);
  const months: { yearMonth: string; shortLabel: string; fullLabel: string }[] = [];
  const shortFmt = new Intl.DateTimeFormat('en-IN', { month: 'short', timeZone: 'UTC' });
  const fullFmt = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });

  // Indian Fiscal Year runs April (month index 3) through March (month index 2 next year)
  for (let offset = 0; offset < 12; offset++) {
    const monthIndex = (3 + offset) % 12;
    const year = offset < 9 ? startYear : startYear + 1;
    const mm = String(monthIndex + 1).padStart(2, '0');
    const sampleDate = new Date(Date.UTC(year, monthIndex, 15));
    months.push({
      yearMonth: `${year}-${mm}`,
      shortLabel: shortFmt.format(sampleDate),
      fullLabel: fullFmt.format(sampleDate),
    });
  }

  return months;
}

export function computeYearlySummary(
  receipts: AccountingReceipt[],
  expenditures: FundExpenditure[],
  selectedFY: string
): YearlySummaryData {
  const startYear = getFiscalYearStartYear(selectedFY);
  const periodBounds = `01 Apr ${startYear} – 31 Mar ${startYear + 1}`;

  const yearReceipts = receipts.filter(
    (r) => (r.financialYear || getIndianFinancialYear(r.date)) === selectedFY
  );
  const yearExpenditures = expenditures.filter(
    (e) => (e.financialYear || getIndianFinancialYear(e.date)) === selectedFY
  );

  const totalDonations =
    Math.round(yearReceipts.reduce((sum, r) => sum + (Number(r.amountINR) || 0), 0) * 100) / 100;
  const totalExpenditures =
    Math.round(yearExpenditures.reduce((sum, e) => sum + (Number(e.amountINR) || 0), 0) * 100) /
    100;
  const netBalance = Math.round((totalDonations - totalExpenditures) * 100) / 100;
  const avgDonation =
    yearReceipts.length > 0 ? Math.round((totalDonations / yearReceipts.length) * 100) / 100 : 0;
  const utilizationPct =
    totalDonations > 0 ? Math.round((totalExpenditures / totalDonations) * 1000) / 10 : null;

  const fiscalMonths = buildFiscalYearMonths(selectedFY);
  let cumulative = 0;

  const monthlyRows: YearlyMonthRow[] = fiscalMonths.map((m) => {
    const mReceipts = yearReceipts.filter((r) => getIndianYearMonth(r.date) === m.yearMonth);
    const mExps = yearExpenditures.filter((e) => getIndianYearMonth(e.date) === m.yearMonth);
    const donationTotal =
      Math.round(mReceipts.reduce((s, r) => s + (Number(r.amountINR) || 0), 0) * 100) / 100;
    const expenditureTotal =
      Math.round(mExps.reduce((s, e) => s + (Number(e.amountINR) || 0), 0) * 100) / 100;
    const net = Math.round((donationTotal - expenditureTotal) * 100) / 100;
    cumulative = Math.round((cumulative + net) * 100) / 100;
    return {
      yearMonth: m.yearMonth,
      shortLabel: m.shortLabel,
      fullLabel: m.fullLabel,
      donationCount: mReceipts.length,
      donationTotal,
      expenditureCount: mExps.length,
      expenditureTotal,
      net,
      cumulativeBalance: cumulative,
    };
  });

  const activeMonthsCount = monthlyRows.filter(
    (row) => row.donationCount > 0 || row.expenditureCount > 0
  ).length;

  const fundRows = FUND_CATEGORIES.map((fund) => {
    const fReceipts = yearReceipts.filter((r) => r.fundCategory === fund);
    const fExps = yearExpenditures.filter((e) => e.fundCategory === fund);
    const donationTotal =
      Math.round(fReceipts.reduce((s, r) => s + (Number(r.amountINR) || 0), 0) * 100) / 100;
    const expenditureTotal =
      Math.round(fExps.reduce((s, e) => s + (Number(e.amountINR) || 0), 0) * 100) / 100;
    return {
      fund,
      donationCount: fReceipts.length,
      donationTotal,
      expenditureCount: fExps.length,
      expenditureTotal,
      net: Math.round((donationTotal - expenditureTotal) * 100) / 100,
    };
  });

  const paymentModeRows = RECEIPT_PAYMENT_MODES.map((mode) => {
    const matching = yearReceipts.filter((r) => r.paymentMode === mode);
    const total =
      Math.round(matching.reduce((s, r) => s + (Number(r.amountINR) || 0), 0) * 100) / 100;
    return {
      mode,
      count: matching.length,
      total,
      sharePct: totalDonations > 0 ? Math.round((total / totalDonations) * 100) : 0,
    };
  });

  const expenseCategoryRows = EXPENSE_CATEGORIES.map((category) => {
    const matching = yearExpenditures.filter((e) => e.category === category);
    const total =
      Math.round(matching.reduce((s, e) => s + (Number(e.amountINR) || 0), 0) * 100) / 100;
    return {
      category,
      count: matching.length,
      total,
      sharePct: totalExpenditures > 0 ? Math.round((total / totalExpenditures) * 100) : 0,
    };
  }).filter((row) => row.count > 0);

  return {
    financialYear: selectedFY,
    periodBounds,
    yearReceipts,
    yearExpenditures,
    totalDonations,
    totalExpenditures,
    netBalance,
    avgDonation,
    utilizationPct,
    activeMonthsCount,
    monthlyRows,
    fundRows,
    paymentModeRows,
    expenseCategoryRows,
  };
}

interface YearlySummaryViewProps {
  summary: YearlySummaryData;
  currentFinancialYear: string;
  availableFYs: string[];
  onSelectFY: (fy: string) => void;
  hasPermission: (permission: AdminPermission) => boolean;
  loading: boolean;
}

export function YearlySummaryView({
  summary,
  currentFinancialYear,
  availableFYs,
  onSelectFY,
  hasPermission,
  loading,
}: YearlySummaryViewProps) {
  const isCurrentFY = summary.financialYear === currentFinancialYear;
  const totalTxCount = summary.yearReceipts.length + summary.yearExpenditures.length;
  const maxComparisonVal = Math.max(summary.totalDonations, summary.totalExpenditures, 1);
  const donationsBarPct =
    summary.totalDonations > 0
      ? Math.max(Math.round((summary.totalDonations / maxComparisonVal) * 100), 3)
      : 0;
  const expendituresBarPct =
    summary.totalExpenditures > 0
      ? Math.max(Math.round((summary.totalExpenditures / maxComparisonVal) * 100), 3)
      : 0;

  const maxMonthlyVal = Math.max(
    ...summary.monthlyRows.map((m) => Math.max(m.donationTotal, m.expenditureTotal)),
    1
  );

  if (loading && totalTxCount === 0) {
    return (
      <div className="bg-white border border-[#E7E2D8] rounded-xl py-14 text-center text-sm text-[#57534E]">
        Calculating yearly donations and expenditures from Firestore...
      </div>
    );
  }

  const netStatusLabel =
    summary.netBalance > 0
      ? 'Fiscal Year Surplus'
      : summary.netBalance < 0
        ? 'Fiscal Year Deficit'
        : 'Balanced';

  return (
    <div className="space-y-6">
      {/* Fiscal Year Header & Selector */}
      <section className="bg-white border border-[#E7E2D8] rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#57534E]">
            <span className="font-semibold text-[#14532D]">
              {isCurrentFY ? 'Current Fiscal Year Summary' : 'Selected Fiscal Year Summary'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">{summary.periodBounds}</span>
          </div>
          <h2 className="font-serif text-xl sm:text-2xl font-semibold text-[#1C1917]">
            FY {summary.financialYear} — Donations vs. Expenditures
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label htmlFor="yearly-summary-fy-picker" className="sr-only">
            Select fiscal year
          </label>
          <select
            id="yearly-summary-fy-picker"
            value={summary.financialYear}
            onChange={(e) => onSelectFY(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm font-medium text-[#1C1917]"
          >
            {availableFYs.map((fy) => (
              <option key={fy} value={fy}>
                FY {fy}
                {fy === currentFinancialYear ? ' (Current FY)' : ''}
              </option>
            ))}
          </select>

          {!isCurrentFY && (
            <button
              type="button"
              onClick={() => onSelectFY(currentFinancialYear)}
              className="px-3 py-2 rounded-lg border border-[#14532D]/35 bg-white hover:bg-[#14532D]/5 text-xs font-semibold text-[#14532D] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Reset to Current FY
            </button>
          )}
        </div>
      </section>

      {/* 4-Column Yearly Financial KPI Grid */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Total Donations</span>
            <ArrowDownLeft className="w-4 h-4 text-[#14532D]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#14532D]">
            {formatINR(summary.totalDonations)}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums">
            {summary.yearReceipts.length}{' '}
            {summary.yearReceipts.length === 1 ? 'receipt' : 'receipts'}
            {summary.yearReceipts.length > 0 && ` · Avg ${formatINR(summary.avgDonation, false)}`}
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
            {summary.yearExpenditures.length}{' '}
            {summary.yearExpenditures.length === 1 ? 'voucher' : 'vouchers'} recorded
          </div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Net Fiscal Balance</span>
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
          <div className="text-xs text-[#78716C]">{netStatusLabel}</div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Expenditure Ratio</span>
            <Percent className="w-4 h-4 text-[#57534E]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#1C1917]">
            {summary.utilizationPct !== null ? `${summary.utilizationPct}%` : '—'}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums">
            {summary.activeMonthsCount} of 12 fiscal months active
          </div>
        </div>
      </section>

      {totalTxCount === 0 ? (
        <section className="bg-white border border-[#E7E2D8] rounded-xl p-8 sm:p-10 text-center space-y-4">
          <div className="space-y-1.5">
            <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
              No Ledger Entries Recorded for FY {summary.financialYear}
            </h3>
            <p className="text-sm text-[#57534E] max-w-md mx-auto">
              Once donation receipts or expenditure vouchers are dated within {summary.periodBounds},
              the annual comparison, monthly fiscal progression, and fund totals will calculate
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
          {/* Direct Annual Donations vs. Expenditures Comparison */}
          <section className="bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Annual Comparison — Total Donations vs. Expenditures
                </h3>
                <p className="text-xs text-[#78716C]">
                  Side-by-side cashflow comparison across FY {summary.financialYear} (
                  {summary.periodBounds})
                </p>
              </div>
              <BarChart3 className="w-4 h-4 text-[#57534E] shrink-0" />
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-semibold text-[#1C1917]">
                    Total Donations Received ({summary.yearReceipts.length} receipts)
                  </span>
                  <span className="font-bold tabular-nums text-[#14532D]">
                    {formatINR(summary.totalDonations)}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[#F1ECE2] overflow-hidden">
                  <div
                    className="h-full bg-[#14532D] rounded-full"
                    style={{ width: `${donationsBarPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-4 text-sm">
                  <span className="font-semibold text-[#1C1917]">
                    Total Expenditures Disbursed ({summary.yearExpenditures.length} vouchers)
                  </span>
                  <span className="font-bold tabular-nums text-[#9A3412]">
                    {formatINR(summary.totalExpenditures)}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[#F1ECE2] overflow-hidden">
                  <div
                    className="h-full bg-[#9A3412] rounded-full"
                    style={{ width: `${expendituresBarPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[#E7E2D8] flex flex-wrap items-center justify-between gap-3 text-xs text-[#57534E]">
              <span>
                Net Position:{' '}
                <strong
                  className={`tabular-nums ${
                    summary.netBalance >= 0 ? 'text-[#14532D]' : 'text-red-700'
                  }`}
                >
                  {summary.netBalance > 0 ? '+' : ''}
                  {formatINR(summary.netBalance)} ({netStatusLabel})
                </strong>
              </span>
              {summary.utilizationPct !== null && (
                <span className="tabular-nums">
                  {summary.utilizationPct}% of annual donations spent ·{' '}
                  {Math.max(0, Math.round((100 - summary.utilizationPct) * 10) / 10)}% retained
                </span>
              )}
            </div>
          </section>

          {/* 12-Month Fiscal Progression Table (April – March) */}
          <section className="bg-white border border-[#E7E2D8] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E2D8] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Month-by-Month Fiscal Breakdown (Apr – Mar)
                </h3>
                <p className="text-xs text-[#78716C]">
                  Monthly donations, expenditures, and cumulative running fiscal balance for FY{' '}
                  {summary.financialYear}
                </p>
              </div>
              <div className="flex items-center gap-4 text-[11px] font-medium text-[#57534E]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#14532D]" aria-hidden="true" />
                  <span>Donations</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#9A3412]" aria-hidden="true" />
                  <span>Expenditures</span>
                </span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F5F1E8] border-b border-[#E7E2D8]">
                  <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                    <th className="py-3 px-5">Fiscal Month</th>
                    <th className="py-3 px-3 hidden md:table-cell">Comparison</th>
                    <th className="py-3 px-3 text-right">Donations (₹)</th>
                    <th className="py-3 px-3 text-right">Expenditures (₹)</th>
                    <th className="py-3 px-3 text-right">Net Month (₹)</th>
                    <th className="py-3 px-5 text-right">Cumulative Bal. (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1ECE2]">
                  {summary.monthlyRows.map((row) => {
                    const hasActivity = row.donationCount > 0 || row.expenditureCount > 0;
                    const dWidth =
                      row.donationTotal > 0
                        ? Math.max(Math.round((row.donationTotal / maxMonthlyVal) * 100), 4)
                        : 0;
                    const eWidth =
                      row.expenditureTotal > 0
                        ? Math.max(Math.round((row.expenditureTotal / maxMonthlyVal) * 100), 4)
                        : 0;

                    return (
                      <tr
                        key={row.yearMonth}
                        className={hasActivity ? 'hover:bg-[#FBF9F5]' : 'text-[#A8A29E]'}
                      >
                        <td className="py-3 px-5 whitespace-nowrap">
                          <div
                            className={`font-medium ${
                              hasActivity ? 'text-[#1C1917]' : 'text-[#78716C]'
                            }`}
                          >
                            {row.fullLabel}
                          </div>
                          <div className="text-[11px] text-[#78716C] tabular-nums">
                            {row.donationCount} receipts · {row.expenditureCount} vouchers
                          </div>
                        </td>
                        <td className="py-3 px-3 w-44 hidden md:table-cell">
                          <div className="space-y-1">
                            <div className="h-1.5 rounded-full bg-[#F1ECE2] overflow-hidden">
                              <div
                                className="h-full bg-[#14532D] rounded-full"
                                style={{ width: `${dWidth}%` }}
                              />
                            </div>
                            <div className="h-1.5 rounded-full bg-[#F1ECE2] overflow-hidden">
                              <div
                                className="h-full bg-[#9A3412] rounded-full"
                                style={{ width: `${eWidth}%` }}
                              />
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#14532D] whitespace-nowrap">
                          {row.donationTotal > 0 ? formatINR(row.donationTotal) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#9A3412] whitespace-nowrap">
                          {row.expenditureTotal > 0 ? formatINR(row.expenditureTotal) : '—'}
                        </td>
                        <td
                          className={`py-3 px-3 text-right tabular-nums font-semibold whitespace-nowrap ${
                            row.net > 0
                              ? 'text-[#14532D]'
                              : row.net < 0
                                ? 'text-red-700'
                                : 'text-[#78716C]'
                          }`}
                        >
                          {hasActivity
                            ? `${row.net > 0 ? '+' : ''}${formatINR(row.net)}`
                            : '—'}
                        </td>
                        <td
                          className={`py-3 px-5 text-right tabular-nums font-semibold whitespace-nowrap ${
                            row.cumulativeBalance >= 0 ? 'text-[#1C1917]' : 'text-red-700'
                          }`}
                        >
                          {formatINR(row.cumulativeBalance)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#E7E2D8] bg-[#FBF9F5] font-semibold">
                    <td className="py-3.5 px-5 text-[#1C1917]">FY {summary.financialYear} Total</td>
                    <td className="py-3.5 px-3 hidden md:table-cell" />
                    <td className="py-3.5 px-3 text-right tabular-nums text-[#14532D] whitespace-nowrap">
                      {formatINR(summary.totalDonations)}
                    </td>
                    <td className="py-3.5 px-3 text-right tabular-nums text-[#9A3412] whitespace-nowrap">
                      {formatINR(summary.totalExpenditures)}
                    </td>
                    <td
                      className={`py-3.5 px-3 text-right tabular-nums whitespace-nowrap ${
                        summary.netBalance >= 0 ? 'text-[#14532D]' : 'text-red-700'
                      }`}
                    >
                      {summary.netBalance > 0 ? '+' : ''}
                      {formatINR(summary.netBalance)}
                    </td>
                    <td
                      className={`py-3.5 px-5 text-right tabular-nums whitespace-nowrap ${
                        summary.netBalance >= 0 ? 'text-[#1C1917]' : 'text-red-700'
                      }`}
                    >
                      {formatINR(summary.netBalance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>

          {/* Fund-Wise & Payment Mode / Expense Category Breakdown */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                    Fund-Wise Fiscal Year Comparison
                  </h3>
                  <p className="text-xs text-[#78716C]">
                    Donations received vs. expenditures charged per fund account in FY{' '}
                    {summary.financialYear}
                  </p>
                </div>
                <Layers className="w-4 h-4 text-[#57534E] shrink-0" />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-[#E7E2D8] text-left text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                      <th className="py-2.5 pr-3">Fund Account</th>
                      <th className="py-2.5 px-3 text-right">Donations</th>
                      <th className="py-2.5 px-3 text-right">Expenditures</th>
                      <th className="py-2.5 pl-3 text-right">Net Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F1ECE2]">
                    {summary.fundRows.map((row) => (
                      <tr key={row.fund} className="hover:bg-[#FBF9F5]">
                        <td className="py-3 pr-3">
                          <div className="font-medium text-[#1C1917]">{row.fund}</div>
                          <div className="text-[11px] text-[#78716C] tabular-nums">
                            {row.donationCount} receipts · {row.expenditureCount} vouchers
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right tabular-nums font-medium text-[#14532D] whitespace-nowrap">
                          {row.donationTotal > 0 ? formatINR(row.donationTotal) : '—'}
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
                      <td className="py-3 pr-3 text-[#1C1917]">Fiscal Total</td>
                      <td className="py-3 px-3 text-right tabular-nums text-[#14532D] whitespace-nowrap">
                        {formatINR(summary.totalDonations)}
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

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Annual Donations by Mode
                </h3>
                {summary.yearReceipts.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    No donations recorded in FY {summary.financialYear}.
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
                            <span>{item.sharePct}% of annual donations</span>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
                <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                  Annual Expenditures by Category
                </h3>
                {summary.expenseCategoryRows.length === 0 ? (
                  <p className="text-xs text-[#78716C]">
                    No expenditure vouchers recorded in FY {summary.financialYear}.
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
                          <span>{item.sharePct}% of annual spending</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
