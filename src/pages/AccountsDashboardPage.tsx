import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  ExternalLink,
  PlusCircle,
  Receipt,
  Scale,
  Wallet,
} from 'lucide-react';
import {
  FUND_CATEGORIES,
  RECEIPT_PAYMENT_MODES,
} from '../types/accounting';
import { useAdminAccounting } from '../context/AdminAccountingContext';
import {
  formatFinancialYearPeriod,
  formatIndianDate,
  formatINR,
  formatReceiptNo,
  formatVoucherNo,
  getIndianYearMonth,
  getSafeTimestamp,
  roundINR,
} from '../lib/indianFormat';

export function AccountsDashboardPage() {
  const { receipts, expenditures, counters, currentFinancialYear, loading, hasPermission } =
    useAdminAccounting();

  const metrics = useMemo(() => {
    const totalReceipts = roundINR(
      receipts.reduce((sum, r) => sum + (Number(r.amountINR) || 0), 0)
    );
    const totalExpenditures = roundINR(
      expenditures.reduce((sum, e) => sum + (Number(e.amountINR) || 0), 0)
    );
    const netBalance = roundINR(totalReceipts - totalExpenditures);

    const currentYearMonth = getIndianYearMonth(new Date());

    const thisMonthReceipts = roundINR(
      receipts
        .filter((r) => getIndianYearMonth(r.date) === currentYearMonth)
        .reduce((sum, r) => sum + (Number(r.amountINR) || 0), 0)
    );

    const fundBreakdown = FUND_CATEGORIES.map((fund) => {
      const inflow = roundINR(
        receipts
          .filter((r) => r.fundCategory === fund)
          .reduce((s, r) => s + (Number(r.amountINR) || 0), 0)
      );
      const outflow = roundINR(
        expenditures
          .filter((e) => e.fundCategory === fund)
          .reduce((s, e) => s + (Number(e.amountINR) || 0), 0)
      );
      return {
        fund,
        inflow,
        outflow,
        net: roundINR(inflow - outflow),
        receiptCount: receipts.filter((r) => r.fundCategory === fund).length,
      };
    });

    const paymentModeBreakdown = RECEIPT_PAYMENT_MODES.map((mode) => {
      const matching = receipts.filter((r) => r.paymentMode === mode);
      const total = roundINR(matching.reduce((s, r) => s + (Number(r.amountINR) || 0), 0));
      return {
        mode,
        count: matching.length,
        total,
        sharePct: totalReceipts > 0 ? Math.round((total / totalReceipts) * 100) : 0,
      };
    });

    const recentFeed = [
      ...receipts.map((r) => ({
        id: r.id,
        type: 'receipt' as const,
        docNo: r.receiptNo,
        date: r.date,
        party: r.donorName,
        detail: `${r.fundCategory} · ${r.referenceNo || 'Office Desk'}`,
        mode: r.paymentMode,
        amountINR: r.amountINR,
      })),
      ...expenditures.map((e) => ({
        id: e.id,
        type: 'expenditure' as const,
        docNo: e.voucherNo,
        date: e.date,
        party: e.payeeName,
        detail: `${e.category} · ${e.fundCategory}`,
        mode: e.paymentMode,
        amountINR: e.amountINR,
      })),
    ]
      .sort((a, b) => getSafeTimestamp(b.date) - getSafeTimestamp(a.date))
      .slice(0, 12);

    const activeCounter = counters.find((c) => c.financialYear === currentFinancialYear);

    return {
      totalReceipts,
      totalExpenditures,
      netBalance,
      thisMonthReceipts,
      fundBreakdown,
      paymentModeBreakdown,
      recentFeed,
      activeCounter,
    };
  }, [receipts, expenditures, counters, currentFinancialYear]);

  if (loading && receipts.length === 0 && expenditures.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-[#57534E]">
        Loading fund balances and recent ledger entries...
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-[#57534E] tabular-nums">
          FY {currentFinancialYear} ({formatFinancialYearPeriod(currentFinancialYear)}) · Last Receipt:{' '}
          <strong className="font-mono text-[#1C1917]">
            {metrics.activeCounter?.lastReceiptNumber
              ? formatReceiptNo(currentFinancialYear, metrics.activeCounter.lastReceiptNumber)
              : 'None yet'}
          </strong>{' '}
          · Last Voucher:{' '}
          <strong className="font-mono text-[#1C1917]">
            {metrics.activeCounter?.lastVoucherNumber
              ? formatVoucherNo(currentFinancialYear, metrics.activeCounter.lastVoucherNumber)
              : 'None yet'}
          </strong>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {hasPermission('record_receipts') && (
            <Link
              to="/accounts/new-receipt"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 text-white text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>Record Payment &amp; Generate Receipt</span>
            </Link>
          )}
          {hasPermission('record_expenditures') && (
            <Link
              to="/accounts/new-expenditure"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#14532D] text-[#14532D] bg-white hover:bg-[#14532D]/5 text-xs font-semibold whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Record Expenditure</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Core Financial KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Total Receipts</span>
            <ArrowDownLeft className="w-4 h-4 text-[#14532D]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#14532D]">
            {formatINR(metrics.totalReceipts)}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums">
            {receipts.length} {receipts.length === 1 ? 'official receipt' : 'official receipts'}
          </div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Total Expenditures</span>
            <ArrowUpRight className="w-4 h-4 text-[#9A3412]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#9A3412]">
            {formatINR(metrics.totalExpenditures)}
          </div>
          <div className="text-xs text-[#78716C] tabular-nums">
            {expenditures.length} {expenditures.length === 1 ? 'voucher' : 'vouchers'} recorded
          </div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>Net Available Balance</span>
            <Scale className="w-4 h-4 text-[#1C1917]" />
          </div>
          <div
            className={`text-2xl font-bold tabular-nums ${
              metrics.netBalance >= 0 ? 'text-[#1C1917]' : 'text-red-700'
            }`}
          >
            {formatINR(metrics.netBalance)}
          </div>
          <div className="text-xs text-[#78716C]">Combined across all fund accounts</div>
        </div>

        <div className="bg-white border border-[#E7E2D8] rounded-xl p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-[#57534E]">
            <span>This Month&apos;s Collections</span>
            <Calendar className="w-4 h-4 text-[#14532D]" />
          </div>
          <div className="text-2xl font-bold tabular-nums text-[#1C1917]">
            {formatINR(metrics.thisMonthReceipts)}
          </div>
          <div className="text-xs text-[#78716C]">
            {new Intl.DateTimeFormat('en-IN', {
              month: 'long',
              year: 'numeric',
              timeZone: 'Asia/Kolkata',
            }).format(new Date())}
          </div>
        </div>
      </section>

      {/* Breakdown by Fund Category & Payment Mode */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
              Breakdown by Fund Category
            </h2>
            <Wallet className="w-4 h-4 text-[#57534E]" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E7E2D8] text-left text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  <th className="py-2 pr-3">Fund Account</th>
                  <th className="py-2 px-3 text-right">Receipts</th>
                  <th className="py-2 px-3 text-right">Expenses</th>
                  <th className="py-2 pl-3 text-right">Net Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE2]">
                {metrics.fundBreakdown.map((row) => (
                  <tr key={row.fund}>
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-[#1C1917]">{row.fund}</div>
                      <div className="text-[11px] text-[#78716C] tabular-nums">
                        {row.receiptCount} receipts
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#14532D] font-medium whitespace-nowrap">
                      {formatINR(row.inflow)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#9A3412] whitespace-nowrap">
                      {formatINR(row.outflow)}
                    </td>
                    <td className="py-2.5 pl-3 text-right tabular-nums font-semibold text-[#1C1917] whitespace-nowrap">
                      {formatINR(row.net)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            Collections by Payment Mode
          </h2>
          <div className="space-y-3.5">
            {metrics.paymentModeBreakdown.map((item) => (
              <div key={item.mode} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium text-[#1C1917]">{item.mode}</span>
                  <span className="font-semibold tabular-nums text-[#1C1917]">
                    {formatINR(item.total)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#F1ECE2] overflow-hidden">
                  <div
                    className="h-full bg-[#14532D] rounded-full transition-all"
                    style={{ width: `${Math.max(item.sharePct, item.total > 0 ? 4 : 0)}%` }}
                  />
                </div>
                <div className="flex items-center justify-between text-[11px] text-[#78716C] tabular-nums">
                  <span>{item.count} receipts</span>
                  <span>{item.sharePct}% of total inflow</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Combined Recent Transactions Feed */}
      <section className="bg-white border border-[#E7E2D8] rounded-xl p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-4">
          <h2 className="font-serif text-lg font-semibold text-[#1C1917]">
            Recent Ledger Activity
          </h2>
          {hasPermission('view_ledger') && (
            <Link
              to="/accounts/ledger"
              className="text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap"
            >
              Open Full Daybook &amp; Export CSV
            </Link>
          )}
        </div>

        {metrics.recentFeed.length === 0 ? (
          <div className="py-10 text-center text-sm text-[#78716C] space-y-3">
            <p>No receipts or expenditure vouchers have been recorded yet.</p>
            {(hasPermission('record_receipts') || hasPermission('record_expenditures')) && (
              <div className="flex items-center justify-center gap-3">
                {hasPermission('record_receipts') && (
                  <Link
                    to="/accounts/new-receipt"
                    className="text-xs font-semibold text-[#14532D] underline"
                  >
                    Record First Payment &amp; Generate Receipt
                  </Link>
                )}
                {hasPermission('record_receipts') && hasPermission('record_expenditures') && (
                  <span>·</span>
                )}
                {hasPermission('record_expenditures') && (
                  <Link
                    to="/accounts/new-expenditure"
                    className="text-xs font-semibold text-[#14532D] underline"
                  >
                    Log First Expenditure
                  </Link>
                )}
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#E7E2D8] text-left text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 px-3">Ref No.</th>
                  <th className="py-2 px-3">Donor / Payee</th>
                  <th className="py-2 px-3">Payment Mode</th>
                  <th className="py-2 pl-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE2]">
                {metrics.recentFeed.map((item) => (
                  <tr key={`${item.type}_${item.id}`} className="hover:bg-[#FBF9F5]">
                    <td className="py-3 pr-3 text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                      {formatIndianDate(item.date)}
                    </td>
                    <td className="py-3 px-3 font-mono text-xs font-semibold text-[#1C1917] whitespace-nowrap">
                      {item.type === 'receipt' ? (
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
                    <td className="py-3 px-3">
                      <div className="font-medium text-[#1C1917]">{item.party}</div>
                      <div className="text-[11px] text-[#78716C]">{item.detail}</div>
                    </td>
                    <td className="py-3 px-3 text-xs text-[#57534E] whitespace-nowrap">
                      {item.mode}
                    </td>
                    <td
                      className={`py-3 pl-3 text-right font-semibold tabular-nums whitespace-nowrap ${
                        item.type === 'receipt' ? 'text-[#14532D]' : 'text-[#9A3412]'
                      }`}
                    >
                      {item.type === 'receipt' ? '+' : '−'}
                      {formatINR(item.amountINR)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
