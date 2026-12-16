import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import {
  SOURCE_CHANNEL_LABELS,
  type AccountingReceipt,
  type OrgProfile,
} from '../types/accounting';
import {
  formatFinancialYearPeriod,
  formatIndianDate,
  formatINR,
  isSafeLogoUrl,
  numberToIndianWords,
} from '../lib/indianFormat';

interface MoneyReceiptDocumentProps {
  receipt: AccountingReceipt;
  orgProfile: OrgProfile;
  isSpecimen?: boolean;
  id?: string;
}

export function MoneyReceiptDocument({
  receipt,
  orgProfile,
  isSpecimen = false,
  id = 'printable-money-receipt',
}: MoneyReceiptDocumentProps) {
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [orgProfile.logoUrl]);

  const statutoryItems = [
    orgProfile.organizationPan && { label: 'PAN', value: orgProfile.organizationPan },
    orgProfile.registration12A && { label: '12A Reg.', value: orgProfile.registration12A },
    orgProfile.registration80G && { label: '80G Reg.', value: orgProfile.registration80G },
    orgProfile.registrationFCRA && { label: 'FCRA', value: orgProfile.registrationFCRA },
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <article
      id={id}
      className="bg-white border-2 border-[#14532D] rounded-xl p-5 sm:p-10 shadow-sm print:p-4 print:border-2 print:border-[#14532D] print:shadow-none print:rounded-none"
    >
      <div className="border border-[#14532D]/30 p-5 sm:p-8 space-y-6 print:p-6 print:space-y-4">
        {/* Organization Letterhead */}
        <header className="text-center border-b-2 border-[#14532D] pb-5 print:pb-3.5 space-y-2 print:space-y-1.5">
          {orgProfile.logoUrl && isSafeLogoUrl(orgProfile.logoUrl) && !logoFailed && (
            <img
              src={orgProfile.logoUrl}
              alt={orgProfile.organizationName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 print:w-14 print:h-14 mx-auto object-contain mb-2 print:mb-1"
              onError={() => setLogoFailed(true)}
            />
          )}
          <h1 className="font-serif text-2xl sm:text-3xl print:text-2xl font-bold text-[#14532D]">
            {orgProfile.organizationName}
          </h1>
          {orgProfile.tagline && (
            <p className="text-xs sm:text-sm text-[#57534E] font-medium">{orgProfile.tagline}</p>
          )}
          <p className="text-xs text-[#44403C] max-w-2xl mx-auto">
            {orgProfile.registeredAddress}
          </p>

          {statutoryItems.length > 0 && (
            <div className="pt-2 print:pt-1 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-xs font-medium text-[#1C1917]">
              {statutoryItems.map((item) => (
                <span key={item.label}>
                  <span className="text-[#78716C]">{item.label}:</span>{' '}
                  <span className="font-mono">{item.value}</span>
                </span>
              ))}
            </div>
          )}
        </header>

        {/* Receipt Banner */}
        <div className="bg-[#F5F1E8] border border-[#E7E2D8] py-2.5 px-4 flex flex-wrap items-center justify-between gap-2">
          <span className="font-serif text-base sm:text-lg font-bold tracking-wide text-[#14532D]">
            OFFICIAL MONEY RECEIPT
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{isSpecimen ? 'Specimen Preview · Not Issued' : 'Verified Ledger Entry'}</span>
          </span>
        </div>

        {/* Receipt Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-4 border border-[#E7E2D8] rounded-lg p-4 print:p-3 bg-[#FBF9F5]">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Receipt Number
            </div>
            <div className="font-mono text-sm font-bold text-[#1C1917] mt-0.5 tabular-nums">
              {receipt.receiptNo}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Date
            </div>
            <div className="text-sm font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              {formatIndianDate(receipt.date)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Financial Year
            </div>
            <div className="text-sm font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              FY {receipt.financialYear}
            </div>
            <div className="text-[11px] text-[#78716C] tabular-nums">
              {formatFinancialYearPeriod(receipt.financialYear)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Source Channel
            </div>
            <div className="text-sm font-semibold text-[#14532D] mt-0.5">
              {SOURCE_CHANNEL_LABELS[receipt.sourceChannel] || receipt.sourceChannel}
            </div>
          </div>
        </div>

        {/* Donor Particulars */}
        <section className="space-y-3 print:space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#14532D] border-b border-[#E7E2D8] pb-1.5">
            Received With Gratitude From
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-6 gap-y-3 print:gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Donor / Payer Full Name</dt>
              <dd className="font-semibold text-[#1C1917] mt-0.5">{receipt.donorName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Mobile / Phone</dt>
              <dd className="font-medium tabular-nums text-[#1C1917] mt-0.5">{receipt.phone}</dd>
            </div>
            {receipt.email && (
              <div>
                <dt className="text-xs text-[#78716C]">Email Address</dt>
                <dd className="text-[#1C1917] mt-0.5 break-all">{receipt.email}</dd>
              </div>
            )}
            {receipt.panNumber && (
              <div>
                <dt className="text-xs text-[#78716C]">Donor PAN (for 80G)</dt>
                <dd className="font-mono font-semibold text-[#1C1917] mt-0.5">
                  {receipt.panNumber}
                </dd>
              </div>
            )}
            {receipt.address && (
              <div className="sm:col-span-2 print:col-span-2">
                <dt className="text-xs text-[#78716C]">Address</dt>
                <dd className="text-[#1C1917] mt-0.5">{receipt.address}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Amount Box */}
        <section className="rounded-lg border-2 border-[#14532D]/40 bg-[#F0F7F2] p-5 print:p-4 space-y-2 print:space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#14532D]">
            Contribution Amount Received (INR)
          </div>
          <div className="text-2xl sm:text-3xl print:text-2xl font-bold tabular-nums text-[#14532D]">
            {formatINR(receipt.amountINR)}
          </div>
          <div className="text-sm italic text-[#1C1917] font-serif">
            In Words: {numberToIndianWords(receipt.amountINR)}
          </div>
          {receipt.currency !== 'INR' && receipt.foreignAmount && (
            <div className="pt-1.5 border-t border-[#14532D]/15 text-xs text-[#44403C] tabular-nums">
              Foreign Currency Remittance:{' '}
              <strong>
                {receipt.currency}{' '}
                {receipt.foreignAmount.toLocaleString('en-IN', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </strong>{' '}
              converted @ ₹{receipt.exchangeRate} per {receipt.currency}
            </div>
          )}
        </section>

        {/* Payment & Fund Particulars */}
        <section className="space-y-3 print:space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#14532D] border-b border-[#E7E2D8] pb-1.5">
            Payment &amp; Fund Particulars
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-4 print:gap-3 text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Fund Category</dt>
              <dd className="font-semibold text-[#1C1917] mt-0.5">{receipt.fundCategory}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Payment Mode</dt>
              <dd className="font-medium text-[#1C1917] mt-0.5">{receipt.paymentMode}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Reference / Transaction ID</dt>
              <dd className="font-mono text-xs font-medium text-[#1C1917] mt-1 break-all">
                {receipt.referenceNo || '—'}
              </dd>
            </div>
            {receipt.remarks && (
              <div className="sm:col-span-3 print:col-span-3">
                <dt className="text-xs text-[#78716C]">Remarks</dt>
                <dd className="text-[#1C1917] mt-0.5">{receipt.remarks}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* 80G Statutory Note if configured */}
        {orgProfile.registration80G && (
          <div className="rounded-lg bg-[#FBF9F5] border border-[#E7E2D8] p-3.5 print:p-3 text-xs text-[#44403C]">
            <strong>Income Tax 80G Note:</strong> Donations to {orgProfile.organizationName} are
            eligible for deduction under Section 80G of the Income Tax Act, 1961 (Registration No.{' '}
            <span className="font-mono font-semibold">{orgProfile.registration80G}</span>), subject
            to applicable statutory provisions.
          </div>
        )}

        {/* Signatory Footer */}
        <footer className="pt-6 print:pt-4 border-t border-[#E7E2D8] flex flex-col sm:flex-row print:flex-row items-start sm:items-end print:items-end justify-between gap-6">
          <div className="text-[11px] text-[#78716C] max-w-md leading-relaxed">
            This is an official computer-generated money receipt issued from our sequential
            financial-year accounting ledger and does not require a physical signature. Valid
            subject to realization of cheque / bank transfer.
          </div>
          <div className="text-left sm:text-right print:text-right shrink-0">
            <div className="text-xs text-[#57534E]">For {orgProfile.organizationName}</div>
            <div className="mt-6 print:mt-5 font-serif font-bold text-sm text-[#1C1917]">
              {orgProfile.signatoryName}
            </div>
            <div className="text-xs text-[#57534E]">{orgProfile.signatoryDesignation}</div>
          </div>
        </footer>
      </div>
    </article>
  );
}
