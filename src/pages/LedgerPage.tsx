import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftRight, Calendar, Check, Download, ExternalLink, FilterX, Search, X } from 'lucide-react';
import {
  EXPENDITURE_PAYMENT_MODES,
  FUND_CATEGORIES,
  RECEIPT_PAYMENT_MODES,
  SOURCE_CHANNEL_LABELS,
  type SourceChannel,
} from '../types/accounting';
import { useAdminAccounting } from '../context/AdminAccountingContext';
import {
  escapeCsvCell,
  formatDateForCsv,
  formatIndianDate,
  formatINR,
  getIndianDateKey,
  getSafeTimestamp,
  getTodayInputDate,
  roundINR,
} from '../lib/indianFormat';
import {
  computeMonthlySummary,
  getIndianYearMonth,
  MonthlySummaryView,
} from '../components/MonthlySummaryView';
import {
  computeYearlySummary,
  YearlySummaryView,
} from '../components/YearlySummaryView';

type LedgerTab = 'daybook' | 'receipts' | 'expenditures' | 'monthly' | 'yearly';

const ALL_PAYMENT_MODES = Array.from(
  new Set<string>([...RECEIPT_PAYMENT_MODES, ...EXPENDITURE_PAYMENT_MODES])
);

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return dateKey;
  const utc = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + deltaDays));
  const y = utc.getUTCFullYear();
  const m = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const d = String(utc.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getFinancialYearDateBounds(financialYear: string): { from: string; to: string } {
  const startYear = Number.parseInt(financialYear.slice(0, 4), 10);
  if (!Number.isFinite(startYear)) return { from: '', to: '' };
  return {
    from: `${startYear}-04-01`,
    to: `${startYear + 1}-03-31`,
  };
}

function buildDateSearchTokens(isoDate: string): string[] {
  const dateKey = getIndianDateKey(isoDate);
  const formatted = formatIndianDate(isoDate);
  const csvDate = formatDateForCsv(isoDate);
  const slashDate = csvDate ? csvDate.replace(/-/g, '/') : '';
  return [dateKey, formatted, csvDate, slashDate];
}

function downloadCsvFile(filename: string, headers: string[], rows: (string | number | undefined)[][]) {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  // UTF-8 BOM ensures Excel opens ₹ and Indian names cleanly
  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function LedgerPage() {
  const { receipts, expenditures, currentFinancialYear, loading, hasPermission } =
    useAdminAccounting();

  const currentYearMonth = useMemo(() => getIndianYearMonth(new Date()), []);
  const [activeTab, setActiveTab] = useState<LedgerTab>('daybook');
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth);
  const [selectedSummaryFY, setSelectedSummaryFY] = useState<string>(currentFinancialYear);
  const userChangedSummaryFYRef = useRef(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [financialYear, setFinancialYear] = useState('ALL');
  const [fundCategory, setFundCategory] = useState('ALL');
  const [paymentMode, setPaymentMode] = useState('ALL');
  const [sourceChannel, setSourceChannel] = useState<'ALL' | SourceChannel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [exportFeedback, setExportFeedback] = useState<string | null>(null);
  const exportFeedbackTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (exportFeedbackTimerRef.current !== null) {
        window.clearTimeout(exportFeedbackTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!userChangedSummaryFYRef.current) {
      setSelectedSummaryFY(currentFinancialYear);
    }
  }, [currentFinancialYear]);

  const handleSelectSummaryFY = (fy: string) => {
    userChangedSummaryFYRef.current = fy !== currentFinancialYear;
    setSelectedSummaryFY(fy);
  };

  const availableMonths = useMemo(() => {
    const set = new Set<string>([currentYearMonth]);
    receipts.forEach((r) => {
      const ym = getIndianYearMonth(r.date);
      if (ym) set.add(ym);
    });
    expenditures.forEach((e) => {
      const ym = getIndianYearMonth(e.date);
      if (ym) set.add(ym);
    });
    return Array.from(set).sort().reverse();
  }, [receipts, expenditures, currentYearMonth]);

  const monthlySummary = useMemo(
    () => computeMonthlySummary(receipts, expenditures, selectedMonth),
    [receipts, expenditures, selectedMonth]
  );

  const availableFYs = useMemo(() => {
    const set = new Set<string>([currentFinancialYear]);
    receipts.forEach((r) => r.financialYear && set.add(r.financialYear));
    expenditures.forEach((e) => e.financialYear && set.add(e.financialYear));
    return Array.from(set).sort().reverse();
  }, [receipts, expenditures, currentFinancialYear]);

  const yearlySummary = useMemo(
    () => computeYearlySummary(receipts, expenditures, selectedSummaryFY),
    [receipts, expenditures, selectedSummaryFY]
  );

  const todayDateKey = useMemo(() => getTodayInputDate(), []);

  const dateRangePresets = useMemo(() => {
    const monthStart = todayDateKey ? `${todayDateKey.slice(0, 7)}-01` : '';
    const fyBounds = getFinancialYearDateBounds(currentFinancialYear);
    return [
      { id: 'all', label: 'All Dates', from: '', to: '' },
      { id: 'today', label: 'Today', from: todayDateKey, to: todayDateKey },
      { id: '7d', label: 'Last 7 Days', from: shiftDateKey(todayDateKey, -6), to: todayDateKey },
      { id: 'month', label: 'This Month', from: monthStart, to: todayDateKey },
      { id: '30d', label: 'Last 30 Days', from: shiftDateKey(todayDateKey, -29), to: todayDateKey },
      { id: 'fy', label: `FY ${currentFinancialYear}`, from: fyBounds.from, to: fyBounds.to },
    ];
  }, [todayDateKey, currentFinancialYear]);

  const isDateRangeInverted = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  const matchesDateRange = (isoDate: string): boolean => {
    const dayStr = getIndianDateKey(isoDate);
    if (!dayStr) return !dateFrom && !dateTo;
    if (dateFrom && dayStr < dateFrom) return false;
    if (dateTo && dayStr > dateTo) return false;
    return true;
  };

  const searchTokens = useMemo(
    () => searchQuery.trim().toLowerCase().split(/\s+/).filter(Boolean),
    [searchQuery]
  );

  const filteredReceipts = useMemo(() => {
    return receipts.filter((r) => {
      if (!matchesDateRange(r.date)) return false;
      if (financialYear !== 'ALL' && r.financialYear !== financialYear) return false;
      if (fundCategory !== 'ALL' && r.fundCategory !== fundCategory) return false;
      if (paymentMode !== 'ALL' && r.paymentMode !== paymentMode) return false;
      if (sourceChannel !== 'ALL' && r.sourceChannel !== sourceChannel) return false;
      if (searchTokens.length > 0) {
        const haystack = [
          r.receiptNo,
          r.donorName,
          r.phone,
          r.email,
          r.panNumber,
          r.referenceNo,
          r.fundCategory,
          r.paymentMode,
          r.remarks,
          ...buildDateSearchTokens(r.date),
        ]
          .join(' ')
          .toLowerCase();
        if (!searchTokens.every((token) => haystack.includes(token))) return false;
      }
      return true;
    });
  }, [receipts, dateFrom, dateTo, financialYear, fundCategory, paymentMode, sourceChannel, searchTokens]);

  const filteredExpenditures = useMemo(() => {
    return expenditures.filter((e) => {
      if (!matchesDateRange(e.date)) return false;
      if (financialYear !== 'ALL' && e.financialYear !== financialYear) return false;
      if (fundCategory !== 'ALL' && e.fundCategory !== fundCategory) return false;
      if (paymentMode !== 'ALL' && e.paymentMode !== paymentMode) return false;
      // Source channel applies specifically to receipts; if filtered to web/mobile, expenditures do not match
      if (sourceChannel !== 'ALL' && sourceChannel !== 'manual_desk') return false;
      if (searchTokens.length > 0) {
        const haystack = [
          e.voucherNo,
          e.payeeName,
          e.category,
          e.fundCategory,
          e.paymentMode,
          e.billReference,
          e.remarks,
          e.enteredBy,
          ...buildDateSearchTokens(e.date),
        ]
          .join(' ')
          .toLowerCase();
        if (!searchTokens.every((token) => haystack.includes(token))) return false;
      }
      return true;
    });
  }, [expenditures, dateFrom, dateTo, financialYear, fundCategory, paymentMode, sourceChannel, searchTokens]);

  // Combined chronological Daybook with exact running balance (oldest -> newest)
  const daybookEntries = useMemo(() => {
    type RawRow = {
      id: string;
      type: 'Receipt' | 'Expenditure';
      date: string;
      financialYear: string;
      docNo: string;
      partyName: string;
      particulars: string;
      fundCategory: string;
      paymentMode: string;
      reference: string;
      channel: string;
      inflowINR: number;
      outflowINR: number;
    };

    const rows: RawRow[] = [
      ...filteredReceipts.map((r) => ({
        id: `rcpt_${r.id}`,
        type: 'Receipt' as const,
        date: r.date,
        financialYear: r.financialYear,
        docNo: r.receiptNo,
        partyName: r.donorName,
        particulars: r.panNumber ? `Donation (PAN: ${r.panNumber})` : 'Donation Receipt',
        fundCategory: r.fundCategory,
        paymentMode: r.paymentMode,
        reference: r.referenceNo,
        channel: SOURCE_CHANNEL_LABELS[r.sourceChannel] || r.sourceChannel,
        inflowINR: Number(r.amountINR) || 0,
        outflowINR: 0,
      })),
      ...filteredExpenditures.map((e) => ({
        id: `vch_${e.id}`,
        type: 'Expenditure' as const,
        date: e.date,
        financialYear: e.financialYear,
        docNo: e.voucherNo,
        partyName: e.payeeName,
        particulars: e.category,
        fundCategory: e.fundCategory,
        paymentMode: e.paymentMode,
        reference: e.billReference,
        channel: 'Office Voucher',
        inflowINR: 0,
        outflowINR: Number(e.amountINR) || 0,
      })),
    ];

    // Sort chronologically ascending so running balance is accounting-accurate
    rows.sort((a, b) => {
      const diff = getSafeTimestamp(a.date) - getSafeTimestamp(b.date);
      if (diff !== 0) return diff;
      return a.docNo.localeCompare(b.docNo);
    });

    let runningBalance = 0;
    return rows.map((row) => {
      runningBalance = roundINR(runningBalance + row.inflowINR - row.outflowINR);
      return {
        ...row,
        runningBalance,
      };
    });
  }, [filteredReceipts, filteredExpenditures]);

  const totalFilteredInflow = useMemo(
    () => roundINR(filteredReceipts.reduce((s, r) => s + (Number(r.amountINR) || 0), 0)),
    [filteredReceipts]
  );
  const totalFilteredOutflow = useMemo(
    () => roundINR(filteredExpenditures.reduce((s, e) => s + (Number(e.amountINR) || 0), 0)),
    [filteredExpenditures]
  );

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (searchQuery.trim()) count += 1;
    if (dateFrom || dateTo) count += 1;
    if (financialYear !== 'ALL') count += 1;
    if (fundCategory !== 'ALL') count += 1;
    if (paymentMode !== 'ALL') count += 1;
    if (sourceChannel !== 'ALL') count += 1;
    return count;
  }, [searchQuery, dateFrom, dateTo, financialYear, fundCategory, paymentMode, sourceChannel]);

  const resetFilters = () => {
    setDateFrom('');
    setDateTo('');
    setFinancialYear('ALL');
    setFundCategory('ALL');
    setPaymentMode('ALL');
    setSourceChannel('ALL');
    setSearchQuery('');
  };

  const swapDateRange = () => {
    setDateFrom(dateTo);
    setDateTo(dateFrom);
  };

  const filteredTransactionCount =
    activeTab === 'daybook'
      ? daybookEntries.length
      : activeTab === 'receipts'
        ? filteredReceipts.length
        : activeTab === 'expenditures'
          ? filteredExpenditures.length
          : null;

  const isTransactionTab =
    activeTab === 'daybook' || activeTab === 'receipts' || activeTab === 'expenditures';

  const canExportCsv = isTransactionTab ? (filteredTransactionCount ?? 0) > 0 : !loading;

  const buildFilteredCsvFilename = (prefix: string, stamp: string): string => {
    const parts: string[] = [prefix];
    if (financialYear !== 'ALL') {
      parts.push(`FY_${financialYear}`);
    }
    if (dateFrom && dateTo) {
      parts.push(`${dateFrom}_to_${dateTo}`);
    } else if (dateFrom) {
      parts.push(`from_${dateFrom}`);
    } else if (dateTo) {
      parts.push(`until_${dateTo}`);
    } else {
      parts.push(stamp);
    }
    if (activeFilterCount > 0) {
      parts.push('filtered');
    }
    return `${parts.join('_').replace(/[^A-Za-z0-9_-]/g, '_')}.csv`;
  };

  const announceExport = (label: string) => {
    setExportFeedback(label);
    if (exportFeedbackTimerRef.current !== null) {
      window.clearTimeout(exportFeedbackTimerRef.current);
    }
    exportFeedbackTimerRef.current = window.setTimeout(() => {
      setExportFeedback(null);
    }, 3000);
  };

  const handleExportCsv = () => {
    if (!canExportCsv) return;
    const stamp = getTodayInputDate();
    if (activeTab === 'yearly') {
      const rows: (string | number | undefined)[][] = [
        ['Fiscal Year', `FY ${yearlySummary.financialYear}`, yearlySummary.periodBounds, '', '', '', ''],
        [
          'Annual Summary',
          'Total Donations Received',
          yearlySummary.yearReceipts.length,
          yearlySummary.totalDonations.toFixed(2),
          '',
          '',
          '',
        ],
        [
          'Annual Summary',
          'Total Expenditures Disbursed',
          yearlySummary.yearExpenditures.length,
          '',
          yearlySummary.totalExpenditures.toFixed(2),
          '',
          '',
        ],
        [
          'Annual Summary',
          'Net Fiscal Balance',
          yearlySummary.yearReceipts.length + yearlySummary.yearExpenditures.length,
          yearlySummary.totalDonations.toFixed(2),
          yearlySummary.totalExpenditures.toFixed(2),
          yearlySummary.netBalance.toFixed(2),
          yearlySummary.netBalance.toFixed(2),
        ],
        ...yearlySummary.monthlyRows.map((m) => [
          'Monthly Breakdown',
          m.fullLabel,
          m.donationCount + m.expenditureCount,
          m.donationTotal.toFixed(2),
          m.expenditureTotal.toFixed(2),
          m.net.toFixed(2),
          m.cumulativeBalance.toFixed(2),
        ]),
        ...yearlySummary.fundRows.map((f) => [
          'Fund Breakdown',
          f.fund,
          f.donationCount + f.expenditureCount,
          f.donationTotal.toFixed(2),
          f.expenditureTotal.toFixed(2),
          f.net.toFixed(2),
          '',
        ]),
      ];

      downloadCsvFile(
        `Yearly_Summary_FY_${yearlySummary.financialYear}.csv`,
        [
          'Section',
          'Particulars / Month / Fund',
          'Entry Count',
          'Total Donations (INR)',
          'Total Expenditures (INR)',
          'Net Movement (INR)',
          'Cumulative Balance (INR)',
        ],
        rows
      );
      announceExport(`Exported FY ${yearlySummary.financialYear} CSV`);
      return;
    }

    if (activeTab === 'monthly') {
      const summaryRows: (string | number | undefined)[][] = [
        ['Month', monthlySummary.monthLabel, `FY ${monthlySummary.financialYear}`, '', '', ''],
        [
          'Overall Summary',
          'Total Receipts',
          monthlySummary.monthReceipts.length,
          monthlySummary.totalReceipts.toFixed(2),
          '',
          '',
        ],
        [
          'Overall Summary',
          'Total Expenditures',
          monthlySummary.monthExpenditures.length,
          '',
          monthlySummary.totalExpenditures.toFixed(2),
          '',
        ],
        [
          'Overall Summary',
          'Net Monthly Position',
          monthlySummary.monthReceipts.length + monthlySummary.monthExpenditures.length,
          monthlySummary.totalReceipts.toFixed(2),
          monthlySummary.totalExpenditures.toFixed(2),
          monthlySummary.netBalance.toFixed(2),
        ],
        ...monthlySummary.fundRows.map((row) => [
          'Fund Breakdown',
          row.fund,
          row.receiptCount + row.expenditureCount,
          row.receiptTotal.toFixed(2),
          row.expenditureTotal.toFixed(2),
          row.net.toFixed(2),
        ]),
        ...monthlySummary.dailyRows.map((day) => [
          'Daily Summary',
          day.displayDate,
          day.receiptCount + day.expenditureCount,
          day.receiptTotal.toFixed(2),
          day.expenditureTotal.toFixed(2),
          day.net.toFixed(2),
        ]),
      ];

      downloadCsvFile(
        `Monthly_Summary_${monthlySummary.yearMonth}.csv`,
        [
          'Section',
          'Particulars / Fund / Date',
          'Entry Count',
          'Total Receipts (INR)',
          'Total Expenditures (INR)',
          'Net Movement (INR)',
        ],
        summaryRows
      );
      announceExport(`Exported ${monthlySummary.monthLabel} CSV`);
      return;
    }

    if (activeTab === 'receipts') {
      const receiptRows: (string | number | undefined)[][] = [
        ...filteredReceipts.map((r) => [
          formatDateForCsv(r.date),
          r.financialYear,
          r.receiptNo,
          r.donorName,
          r.phone,
          r.email,
          r.panNumber,
          r.fundCategory,
          (Number(r.amountINR) || 0).toFixed(2),
          r.currency,
          r.foreignAmount ? Number(r.foreignAmount).toFixed(2) : '',
          r.exchangeRate,
          r.paymentMode,
          r.referenceNo,
          SOURCE_CHANNEL_LABELS[r.sourceChannel] || r.sourceChannel,
          r.remarks,
          r.createdBy,
        ]),
        [
          'TOTAL',
          '',
          `${filteredReceipts.length} receipt(s)`,
          '',
          '',
          '',
          '',
          '',
          totalFilteredInflow.toFixed(2),
          'INR',
          '',
          '',
          '',
          '',
          '',
          '',
          '',
        ],
      ];

      downloadCsvFile(
        buildFilteredCsvFilename('Receipts_Ledger', stamp),
        [
          'Date (DD-MM-YYYY)',
          'Financial Year',
          'Receipt No',
          'Donor Name',
          'Phone',
          'Email',
          'PAN',
          'Fund Category',
          'Amount (INR)',
          'Currency',
          'Foreign Amount',
          'Exchange Rate',
          'Payment Mode',
          'Reference / Txn ID',
          'Source Channel',
          'Remarks',
          'Created By',
        ],
        receiptRows
      );
      announceExport(`Exported ${filteredReceipts.length} receipt(s)`);
      return;
    }

    if (activeTab === 'expenditures') {
      const expenditureRows: (string | number | undefined)[][] = [
        ...filteredExpenditures.map((e) => [
          formatDateForCsv(e.date),
          e.financialYear,
          e.voucherNo,
          e.payeeName,
          e.category,
          e.fundCategory,
          (Number(e.amountINR) || 0).toFixed(2),
          e.paymentMode,
          e.billReference,
          e.remarks,
          e.enteredBy,
        ]),
        [
          'TOTAL',
          '',
          `${filteredExpenditures.length} voucher(s)`,
          '',
          '',
          '',
          totalFilteredOutflow.toFixed(2),
          '',
          '',
          '',
          '',
        ],
      ];

      downloadCsvFile(
        buildFilteredCsvFilename('Expenditures_Ledger', stamp),
        [
          'Date (DD-MM-YYYY)',
          'Financial Year',
          'Voucher No',
          'Payee / Vendor',
          'Expense Category',
          'Fund Category',
          'Amount (INR)',
          'Payment Mode',
          'Bill / Invoice Ref',
          'Remarks',
          'Entered By',
        ],
        expenditureRows
      );
      announceExport(`Exported ${filteredExpenditures.length} voucher(s)`);
      return;
    }

    const daybookRows: (string | number | undefined)[][] = [
      ...daybookEntries.map((d) => [
        formatDateForCsv(d.date),
        d.financialYear,
        d.docNo,
        d.type,
        d.partyName,
        d.particulars,
        d.fundCategory,
        d.paymentMode,
        d.reference,
        d.channel,
        d.inflowINR > 0 ? d.inflowINR.toFixed(2) : '',
        d.outflowINR > 0 ? d.outflowINR.toFixed(2) : '',
        d.runningBalance.toFixed(2),
      ]),
      [
        'TOTAL',
        '',
        `${daybookEntries.length} entry(ies)`,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        totalFilteredInflow.toFixed(2),
        totalFilteredOutflow.toFixed(2),
        roundINR(totalFilteredInflow - totalFilteredOutflow).toFixed(2),
      ],
    ];

    downloadCsvFile(
      buildFilteredCsvFilename('Combined_Daybook', stamp),
      [
        'Date (DD-MM-YYYY)',
        'Financial Year',
        'Voucher / Receipt No',
        'Entry Type',
        'Donor / Payee',
        'Particulars',
        'Fund Category',
        'Payment Mode',
        'Reference / Bill No',
        'Channel',
        'Receipt Inflow (INR)',
        'Expenditure Outflow (INR)',
        'Running Balance (INR)',
      ],
      daybookRows
    );
    announceExport(`Exported ${daybookEntries.length} transaction(s)`);
  };

  return (
    <div className="space-y-6">
      {/* Tabs + Export CSV Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="inline-flex rounded-xl bg-[#F5F1E8] border border-[#E7E2D8] p-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('daybook')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'daybook'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            Combined Daybook ({daybookEntries.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('receipts')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'receipts'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            All Receipts ({filteredReceipts.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('expenditures')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'expenditures'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            All Expenditures ({filteredExpenditures.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monthly')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'monthly'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            Monthly Summary
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('yearly')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              activeTab === 'yearly'
                ? 'bg-[#14532D] text-white'
                : 'text-[#44403C] hover:text-[#1C1917]'
            }`}
          >
            Yearly Summary
          </button>
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          disabled={!canExportCsv}
          title={
            !canExportCsv
              ? 'No matching transactions to export'
              : 'Download the current filtered view as a UTF-8 CSV file for Excel or Tally'
          }
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
            canExportCsv
              ? 'bg-[#14532D] hover:bg-[#14532D]/90 text-white cursor-pointer'
              : 'bg-[#E7E2D8] text-[#78716C] cursor-not-allowed'
          }`}
        >
          {exportFeedback ? (
            <>
              <Check className="w-4 h-4" />
              <span>{exportFeedback}</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>
                {activeTab === 'yearly'
                  ? `Export FY ${yearlySummary.financialYear} CSV`
                  : activeTab === 'monthly'
                    ? `Export ${monthlySummary.monthLabel} CSV`
                    : `Export CSV (${filteredTransactionCount ?? 0} ${
                        filteredTransactionCount === 1 ? 'row' : 'rows'
                      })`}
              </span>
            </>
          )}
        </button>
      </div>

      {activeTab === 'yearly' ? (
        <YearlySummaryView
          summary={yearlySummary}
          currentFinancialYear={currentFinancialYear}
          availableFYs={availableFYs}
          onSelectFY={handleSelectSummaryFY}
          hasPermission={hasPermission}
          loading={loading}
        />
      ) : activeTab === 'monthly' ? (
        <MonthlySummaryView
          summary={monthlySummary}
          currentYearMonth={currentYearMonth}
          availableMonths={availableMonths}
          onSelectMonth={setSelectedMonth}
          hasPermission={hasPermission}
          loading={loading}
        />
      ) : (
        <>
          {/* Filter Panel */}
          <section
            aria-label="Ledger search and filters"
            className="bg-white border border-[#E7E2D8] rounded-xl p-4 sm:p-5 space-y-4"
          >
            {/* Primary Row: Search Bar + Date-Range Filter */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
              <div className="lg:col-span-6 space-y-1.5">
                <label
                  htmlFor="ledger-search-input"
                  className="block text-[11px] font-semibold uppercase tracking-[0.12em] text-[#57534E]"
                >
                  Search Transactions
                </label>
                <div className="relative">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="ledger-search-input"
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Receipt / voucher no., donor or payee name, date (e.g. 28 Nov 2026), PAN..."
                    aria-label="Search transactions by receipt number, donor name, or date"
                    className="w-full pl-9 pr-9 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917] placeholder:text-[#78716C] focus:outline-none focus:ring-2 focus:ring-[#14532D]/25 focus:border-[#14532D] transition-colors"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search query"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[#78716C] hover:text-[#1C1917] hover:bg-[#E7E2D8]/60 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="lg:col-span-6 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#57534E]">
                    <Calendar className="w-3.5 h-3.5 text-[#14532D]" />
                    <span>Date Range (IST)</span>
                  </span>
                  {(dateFrom || dateTo) && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFrom('');
                        setDateTo('');
                      }}
                      className="text-[11px] font-medium text-[#14532D] hover:underline cursor-pointer"
                    >
                      Clear dates
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] focus-within:ring-2 focus-within:ring-[#14532D]/25 focus-within:border-[#14532D] transition-colors">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C] shrink-0">
                      From
                    </span>
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      aria-label="Date from"
                      className="w-full bg-transparent text-xs sm:text-sm tabular-nums text-[#1C1917] focus:outline-none"
                    />
                  </label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] focus-within:ring-2 focus-within:ring-[#14532D]/25 focus-within:border-[#14532D] transition-colors">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C] shrink-0">
                      To
                    </span>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      aria-label="Date to"
                      className="w-full bg-transparent text-xs sm:text-sm tabular-nums text-[#1C1917] focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            </div>

            {isDateRangeInverted && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                <span>
                  The <strong>From</strong> date ({formatIndianDate(`${dateFrom}T00:00:00+05:30`)}) is
                  later than the <strong>To</strong> date ({formatIndianDate(`${dateTo}T00:00:00+05:30`)}).
                </span>
                <button
                  type="button"
                  onClick={swapDateRange}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-900 text-white font-medium hover:bg-amber-800 cursor-pointer"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  <span>Swap Dates</span>
                </button>
              </div>
            )}

            {/* Quick Date-Range Presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-[#78716C] mr-1">Quick range:</span>
              {dateRangePresets.map((preset) => {
                const isSelected = dateFrom === preset.from && dateTo === preset.to;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      setDateFrom(preset.from);
                      setDateTo(preset.to);
                    }}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#14532D] text-white border-[#14532D]'
                        : 'bg-[#FBF9F5] text-[#44403C] border-[#E7E2D8] hover:border-[#14532D]/40 hover:text-[#1C1917]'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {/* Secondary Attribute Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5 pt-3 border-t border-[#F1ECE2]">
              <select
                value={financialYear}
                onChange={(e) => setFinancialYear(e.target.value)}
                aria-label="Filter by Financial Year"
                className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs sm:text-sm text-[#1C1917]"
              >
                <option value="ALL">All Financial Years</option>
                {availableFYs.map((fy) => (
                  <option key={fy} value={fy}>
                    FY {fy}
                  </option>
                ))}
              </select>

              <select
                value={fundCategory}
                onChange={(e) => setFundCategory(e.target.value)}
                aria-label="Filter by Fund Category"
                className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs sm:text-sm text-[#1C1917]"
              >
                <option value="ALL">All Fund Categories</option>
                {FUND_CATEGORIES.map((fund) => (
                  <option key={fund} value={fund}>
                    {fund}
                  </option>
                ))}
              </select>

              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                aria-label="Filter by Payment Mode"
                className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs sm:text-sm text-[#1C1917]"
              >
                <option value="ALL">All Payment Modes</option>
                {ALL_PAYMENT_MODES.map((mode) => (
                  <option key={mode} value={mode}>
                    {mode}
                  </option>
                ))}
              </select>

              <select
                value={sourceChannel}
                onChange={(e) => setSourceChannel(e.target.value as 'ALL' | SourceChannel)}
                aria-label="Filter by Source Channel"
                className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs sm:text-sm text-[#1C1917]"
              >
                <option value="ALL">All Source Channels</option>
                <option value="web">Public Website</option>
                <option value="mobile">Mobile Web / PWA</option>
                <option value="manual_desk">Office Manual Desk</option>
              </select>

              <button
                type="button"
                onClick={resetFilters}
                disabled={activeFilterCount === 0}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors ${
                  activeFilterCount > 0
                    ? 'border-[#14532D]/30 bg-[#14532D]/5 text-[#14532D] hover:bg-[#14532D]/10 cursor-pointer'
                    : 'border-[#E7E2D8] bg-[#FBF9F5] text-[#A8A29E] cursor-not-allowed'
                }`}
              >
                <FilterX className="w-3.5 h-3.5" />
                <span>
                  {activeFilterCount > 0 ? `Reset Filters (${activeFilterCount})` : 'Reset Filters'}
                </span>
              </button>
            </div>

            {/* Filtered Totals & Match Status Bar */}
            <div className="pt-3 border-t border-[#E7E2D8] flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[#57534E]">
                <span className="tabular-nums">
                  Showing{' '}
                  <strong className="text-[#1C1917]">
                    {activeTab === 'daybook'
                      ? daybookEntries.length
                      : activeTab === 'receipts'
                        ? filteredReceipts.length
                        : filteredExpenditures.length}
                  </strong>{' '}
                  of{' '}
                  <strong className="text-[#1C1917]">
                    {activeTab === 'daybook'
                      ? receipts.length + expenditures.length
                      : activeTab === 'receipts'
                        ? receipts.length
                        : expenditures.length}
                  </strong>{' '}
                  {activeTab === 'daybook'
                    ? 'entries'
                    : activeTab === 'receipts'
                      ? 'receipts'
                      : 'vouchers'}
                </span>
                {(dateFrom || dateTo) && !isDateRangeInverted && (
                  <span className="text-[#14532D] font-medium tabular-nums">
                    ·{' '}
                    {dateFrom ? formatIndianDate(`${dateFrom}T00:00:00+05:30`) : 'Start'} –{' '}
                    {dateTo ? formatIndianDate(`${dateTo}T00:00:00+05:30`) : 'Latest'}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-1.5">
                <div>
                  <span className="text-[#78716C]">Filtered Inflows: </span>
                  <strong className="tabular-nums text-[#14532D]">
                    {formatINR(totalFilteredInflow)}
                  </strong>
                </div>
                <div>
                  <span className="text-[#78716C]">Filtered Outflows: </span>
                  <strong className="tabular-nums text-[#9A3412]">
                    {formatINR(totalFilteredOutflow)}
                  </strong>
                </div>
                <div>
                  <span className="text-[#78716C]">Filtered Net: </span>
                  <strong className="tabular-nums text-[#1C1917]">
                    {formatINR(roundINR(totalFilteredInflow - totalFilteredOutflow))}
                  </strong>
                </div>
              </div>
            </div>
          </section>

      {/* Ledger Data Table */}
      <section className="bg-white border border-[#E7E2D8] rounded-xl overflow-hidden">
        {loading && receipts.length === 0 && expenditures.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#57534E]">Loading ledger records...</div>
        ) : activeTab === 'daybook' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F5F1E8] border-b border-[#E7E2D8]">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Ref No.</th>
                  <th className="py-3 px-3">Donor / Payee &amp; Particulars</th>
                  <th className="py-3 px-3">Fund</th>
                  <th className="py-3 px-3">Mode</th>
                  <th className="py-3 px-3 text-right">Inflow (₹)</th>
                  <th className="py-3 px-3 text-right">Outflow (₹)</th>
                  <th className="py-3 px-4 text-right">Running Bal.</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE2]">
                {daybookEntries.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-sm text-[#78716C] space-y-2">
                      <div>No transactions match the selected filters.</div>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-xs font-semibold text-[#14532D] hover:underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  daybookEntries.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FBF9F5]">
                      <td className="py-3 px-4 text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                        {formatIndianDate(row.date)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold whitespace-nowrap">
                        {row.type === 'Receipt' ? (
                          <Link
                            to={`/receipt/${encodeURIComponent(row.docNo)}`}
                            className="inline-flex items-center gap-1 text-[#14532D] hover:underline"
                          >
                            <span>{row.docNo}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        ) : (
                          <Link
                            to={`/voucher/${encodeURIComponent(row.docNo)}`}
                            className="inline-flex items-center gap-1 text-[#9A3412] hover:underline"
                          >
                            <span>{row.docNo}</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#1C1917]">{row.partyName}</div>
                        <div className="text-[11px] text-[#78716C]">
                          {row.particulars}
                          {row.reference ? ` · Ref: ${row.reference}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#44403C] whitespace-nowrap">
                        {row.fundCategory}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#57534E] whitespace-nowrap">
                        {row.paymentMode}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-medium text-[#14532D] whitespace-nowrap">
                        {row.inflowINR > 0 ? formatINR(row.inflowINR) : '—'}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums font-medium text-[#9A3412] whitespace-nowrap">
                        {row.outflowINR > 0 ? formatINR(row.outflowINR) : '—'}
                      </td>
                      <td
                        className={`py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap ${
                          row.runningBalance >= 0 ? 'text-[#1C1917]' : 'text-red-700'
                        }`}
                      >
                        {formatINR(row.runningBalance)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : activeTab === 'receipts' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F5F1E8] border-b border-[#E7E2D8]">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Receipt No.</th>
                  <th className="py-3 px-3">Donor &amp; PAN</th>
                  <th className="py-3 px-3">Fund</th>
                  <th className="py-3 px-3">Mode &amp; Ref</th>
                  <th className="py-3 px-3">Channel</th>
                  <th className="py-3 px-4 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE2]">
                {filteredReceipts.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#78716C] space-y-2">
                      <div>No donation receipts match the selected filters.</div>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-xs font-semibold text-[#14532D] hover:underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredReceipts.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FBF9F5]">
                      <td className="py-3 px-4 text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                        {formatIndianDate(r.date)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold whitespace-nowrap">
                        <Link
                          to={`/receipt/${encodeURIComponent(r.receiptNo)}`}
                          className="inline-flex items-center gap-1 text-[#14532D] hover:underline"
                        >
                          <span>{r.receiptNo}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#1C1917]">{r.donorName}</div>
                        <div className="text-[11px] text-[#78716C] tabular-nums">
                          {r.phone}
                          {r.panNumber ? ` · PAN: ${r.panNumber}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#44403C] whitespace-nowrap">
                        {r.fundCategory}
                      </td>
                      <td className="py-3 px-3 text-xs text-[#57534E]">
                        <div>{r.paymentMode}</div>
                        <div className="font-mono text-[11px] text-[#78716C] truncate max-w-[160px]">
                          {r.referenceNo}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#57534E] whitespace-nowrap">
                        {SOURCE_CHANNEL_LABELS[r.sourceChannel] || r.sourceChannel}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <div className="font-semibold text-[#14532D]">{formatINR(r.amountINR)}</div>
                        {r.currency !== 'INR' && r.foreignAmount && (
                          <div className="text-[11px] text-[#78716C]">
                            {r.currency} {r.foreignAmount} @ {r.exchangeRate}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F5F1E8] border-b border-[#E7E2D8]">
                <tr className="text-left text-[11px] font-semibold uppercase tracking-wider text-[#57534E]">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-3">Voucher No.</th>
                  <th className="py-3 px-3">Payee / Vendor</th>
                  <th className="py-3 px-3">Category &amp; Fund</th>
                  <th className="py-3 px-3">Mode &amp; Bill Ref</th>
                  <th className="py-3 px-3">Entered By</th>
                  <th className="py-3 px-4 text-right">Amount (INR)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1ECE2]">
                {filteredExpenditures.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-sm text-[#78716C] space-y-2">
                      <div>No expenditure vouchers match the selected filters.</div>
                      {activeFilterCount > 0 && (
                        <button
                          type="button"
                          onClick={resetFilters}
                          className="text-xs font-semibold text-[#14532D] hover:underline cursor-pointer"
                        >
                          Clear all filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredExpenditures.map((e) => (
                    <tr key={e.id} className="hover:bg-[#FBF9F5]">
                      <td className="py-3 px-4 text-xs text-[#57534E] tabular-nums whitespace-nowrap">
                        {formatIndianDate(e.date)}
                      </td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold whitespace-nowrap">
                        <Link
                          to={`/voucher/${encodeURIComponent(e.voucherNo)}`}
                          state={{ voucher: e }}
                          className="inline-flex items-center gap-1 text-[#9A3412] hover:underline"
                        >
                          <span>{e.voucherNo}</span>
                          <ExternalLink className="w-3 h-3" />
                        </Link>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#1C1917]">{e.payeeName}</div>
                        {e.remarks && (
                          <div className="text-[11px] text-[#78716C] truncate max-w-[220px]">
                            {e.remarks}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        <div className="font-medium text-[#1C1917]">{e.category}</div>
                        <div className="text-[11px] text-[#78716C]">{e.fundCategory}</div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#57534E]">
                        <div>{e.paymentMode}</div>
                        <div className="font-mono text-[11px] text-[#78716C]">
                          {e.billReference}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-xs text-[#78716C] truncate max-w-[160px]">
                        {e.enteredBy}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold text-[#9A3412] whitespace-nowrap">
                        {formatINR(e.amountINR)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>
        </>
      )}
    </div>
  );
}
