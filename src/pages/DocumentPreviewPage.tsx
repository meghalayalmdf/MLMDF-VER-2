import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Columns2, Download, Printer, Receipt, Wallet } from 'lucide-react';
import { useOrgProfile } from '../context/OrgProfileContext';
import type { AccountingReceipt, FundExpenditure } from '../types/accounting';
import {
  formatFinancialYearPeriod,
  formatReceiptNo,
  formatVoucherNo,
  getIndianFinancialYear,
} from '../lib/indianFormat';
import { MoneyReceiptDocument } from '../components/MoneyReceiptDocument';
import { ExpenseVoucherDocument } from '../components/ExpenseVoucherDocument';

type PreviewTab = 'receipt' | 'voucher' | 'both';

export function DocumentPreviewPage() {
  const { orgProfile } = useOrgProfile();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTabParam = searchParams.get('tab');
  const initialTab: PreviewTab =
    initialTabParam === 'voucher' || initialTabParam === 'both' ? initialTabParam : 'receipt';

  const [activeTab, setActiveTab] = useState<PreviewTab>(initialTab);
  const previousTitleRef = useRef<string | null>(null);

  useEffect(() => {
    const param = searchParams.get('tab');
    if (param === 'receipt' || param === 'voucher' || param === 'both') {
      setActiveTab(param);
    }
  }, [searchParams]);

  useEffect(() => {
    return () => {
      if (previousTitleRef.current !== null) {
        document.title = previousTitleRef.current;
        previousTitleRef.current = null;
      }
    };
  }, []);

  const currentFY = useMemo(() => getIndianFinancialYear(), []);
  const fyStartYear = Number.parseInt(currentFY.slice(0, 4), 10) || 2026;

  const specimenReceipt: AccountingReceipt = useMemo(
    () => ({
      id: 'specimen_rcpt_0001',
      receiptNo: formatReceiptNo(currentFY, 1),
      date: new Date(`${fyStartYear}-04-15T12:00:00+05:30`).toISOString(),
      financialYear: currentFY,
      donorName: 'Subhajit Chakraborty',
      phone: '9862012345',
      email: 'subhajit.chakraborty@example.org',
      address: 'Laitumkhrah Main Road, Shillong, East Khasi Hills, Meghalaya – 793003',
      panNumber: 'ABCDE1234F',
      fundCategory: 'Education & Welfare',
      amountINR: 5000,
      currency: 'INR',
      exchangeRate: 1,
      paymentMode: 'UPI',
      referenceNo: 'UTR610524891032',
      gatewayPaymentId: '',
      sourceChannel: 'manual_desk',
      remarks: 'Voluntary contribution towards FY scholarship and language preservation initiatives.',
      createdBy: orgProfile.officialEmail || 'accounts@mlmdf.org',
    }),
    [currentFY, fyStartYear, orgProfile.officialEmail]
  );

  const specimenVoucher: FundExpenditure = useMemo(
    () => ({
      id: 'specimen_vch_0001',
      voucherNo: formatVoucherNo(currentFY, 1),
      date: new Date(`${fyStartYear}-04-18T12:00:00+05:30`).toISOString(),
      financialYear: currentFY,
      payeeName: 'Shillong Academic Books & Stationery',
      category: 'Program & Welfare',
      fundCategory: 'Education & Welfare',
      amountINR: 12500,
      paymentMode: 'Bank Transfer (NEFT/RTGS)',
      billReference: `INV/${currentFY}/089`,
      remarks:
        'Procurement of bilingual study booklets and stationery kits distributed across linguistic minority community learning centres.',
      enteredBy: orgProfile.officialEmail || 'accounts@mlmdf.org',
    }),
    [currentFY, fyStartYear, orgProfile.officialEmail]
  );

  const handleTabChange = (tab: PreviewTab) => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const handleDownloadPdf = useCallback(() => {
    const label =
      activeTab === 'voucher'
        ? `MLMDF-Expense-Voucher-Specimen-${currentFY}`
        : activeTab === 'both'
          ? `MLMDF-Receipt-and-Voucher-Specimens-${currentFY}`
          : `MLMDF-Money-Receipt-Specimen-${currentFY}`;

    previousTitleRef.current = document.title;
    document.title = label;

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
  }, [activeTab, currentFY]);

  return (
    <div
      className={`${
        activeTab === 'both' ? 'max-w-7xl' : 'max-w-4xl'
      } mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6 print:max-w-none print:p-0 print:m-0`}
    >
      {/* Top Toolbar */}
      <div className="no-print space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#14532D] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Portal</span>
            </Link>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-[#1C1917]">
              Official Money Receipt &amp; Expense Voucher Preview
            </h1>
            <p className="text-xs sm:text-sm text-[#57534E] tabular-nums">
              Live A4 print layouts for FY {currentFY} ({formatFinancialYearPeriod(currentFY)}) ·
              Serial numbering resets to <span className="font-mono">0001</span> every 01 April.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-sm font-medium text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF</span>
            </button>
          </div>
        </div>

        {/* Document Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#E7E2D8]">
          <div
            role="tablist"
            aria-label="Document preview format"
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#EFEAE0] border border-[#E7E2D8]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'receipt'}
              onClick={() => handleTabChange('receipt')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'receipt'
                  ? 'bg-white text-[#14532D] shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Receipt className="w-4 h-4" />
              <span>Money Receipt ({specimenReceipt.receiptNo})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'voucher'}
              onClick={() => handleTabChange('voucher')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'voucher'
                  ? 'bg-white text-[#9A3412] shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Wallet className="w-4 h-4" />
              <span>Expense Voucher ({specimenVoucher.voucherNo})</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'both'}
              onClick={() => handleTabChange('both')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                activeTab === 'both'
                  ? 'bg-white text-[#1C1917] shadow-sm'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Columns2 className="w-4 h-4" />
              <span>Compare Side by Side</span>
            </button>
          </div>

          <div className="text-xs text-[#57534E]">
            Specimen data only · Uses live organization letterhead from Org Settings
          </div>
        </div>
      </div>

      {/* Document Viewport */}
      {activeTab === 'receipt' && (
        <MoneyReceiptDocument
          receipt={specimenReceipt}
          orgProfile={orgProfile}
          isSpecimen
        />
      )}

      {activeTab === 'voucher' && (
        <ExpenseVoucherDocument
          voucher={specimenVoucher}
          orgProfile={orgProfile}
          isSpecimen
        />
      )}

      {activeTab === 'both' && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-8 items-start print:block print:space-y-8">
          <div className="space-y-2.5">
            <div className="no-print flex items-center justify-between text-xs text-[#57534E]">
              <span className="font-semibold text-[#14532D]">
                01. Official Money Receipt Format
              </span>
              <span className="font-mono tabular-nums">{specimenReceipt.receiptNo}</span>
            </div>
            <MoneyReceiptDocument
              receipt={specimenReceipt}
              orgProfile={orgProfile}
              isSpecimen
            />
          </div>

          <div className="space-y-2.5 print:break-before-page">
            <div className="no-print flex items-center justify-between text-xs text-[#57534E]">
              <span className="font-semibold text-[#9A3412]">
                02. Official Expense Voucher Format
              </span>
              <span className="font-mono tabular-nums">{specimenVoucher.voucherNo}</span>
            </div>
            <ExpenseVoucherDocument
              voucher={specimenVoucher}
              orgProfile={orgProfile}
              isSpecimen
            />
          </div>
        </div>
      )}
    </div>
  );
}
