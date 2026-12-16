import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { FundExpenditure, OrgProfile } from '../types/accounting';
import {
  formatFinancialYearPeriod,
  formatIndianDate,
  formatINR,
  isSafeLogoUrl,
  numberToIndianWords,
} from '../lib/indianFormat';

interface ExpenseVoucherDocumentProps {
  voucher: FundExpenditure;
  orgProfile: OrgProfile;
  isSpecimen?: boolean;
  id?: string;
}

export function ExpenseVoucherDocument({
  voucher,
  orgProfile,
  isSpecimen = false,
  id = 'printable-expense-voucher',
}: ExpenseVoucherDocumentProps) {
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
      className="bg-white border-2 border-[#9A3412] rounded-xl p-5 sm:p-10 shadow-sm print:p-4 print:border-2 print:border-[#9A3412] print:shadow-none print:rounded-none"
    >
      <div className="border border-[#9A3412]/30 p-5 sm:p-8 space-y-6 print:p-6 print:space-y-4">
        {/* Organization Letterhead */}
        <header className="text-center border-b-2 border-[#9A3412] pb-5 print:pb-3.5 space-y-2 print:space-y-1.5">
          {orgProfile.logoUrl && isSafeLogoUrl(orgProfile.logoUrl) && !logoFailed && (
            <img
              src={orgProfile.logoUrl}
              alt={orgProfile.organizationName}
              referrerPolicy="no-referrer"
              className="w-16 h-16 print:w-14 print:h-14 mx-auto object-contain mb-2 print:mb-1"
              onError={() => setLogoFailed(true)}
            />
          )}
          <h1 className="font-serif text-2xl sm:text-3xl print:text-2xl font-bold text-[#9A3412]">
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

        {/* Voucher Banner */}
        <div className="bg-[#FEF7F2] border border-[#E7D5C8] py-2.5 px-4 flex flex-wrap items-center justify-between gap-2">
          <span className="font-serif text-base sm:text-lg font-bold tracking-wide text-[#9A3412]">
            OFFICIAL EXPENSE VOUCHER
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9A3412]">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{isSpecimen ? 'Specimen Preview · Not Recorded' : 'Verified Disbursement'}</span>
          </span>
        </div>

        {/* Voucher Metadata Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-4 border border-[#E7E2D8] rounded-lg p-4 print:p-3 bg-[#FBF9F5]">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Voucher Number
            </div>
            <div className="font-mono text-sm font-bold text-[#9A3412] mt-0.5 tabular-nums">
              {voucher.voucherNo}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Voucher Date
            </div>
            <div className="text-sm font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              {formatIndianDate(voucher.date)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Financial Year
            </div>
            <div className="text-sm font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              FY {voucher.financialYear}
            </div>
            <div className="text-[11px] text-[#78716C] tabular-nums">
              {formatFinancialYearPeriod(voucher.financialYear)}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#78716C]">
              Source Fund
            </div>
            <div className="text-sm font-semibold text-[#1C1917] mt-0.5">{voucher.fundCategory}</div>
          </div>
        </div>

        {/* Payee & Account Head Particulars */}
        <section className="space-y-3 print:space-y-2">
          <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9A3412] border-b border-[#E7E2D8] pb-1.5">
            Paid To &amp; Account Particulars
          </h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-6 gap-y-3 print:gap-y-2 text-sm">
            <div>
              <dt className="text-xs text-[#78716C]">Payee / Vendor / Beneficiary</dt>
              <dd className="font-semibold text-[#1C1917] mt-0.5">{voucher.payeeName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Expense Head / Category</dt>
              <dd className="font-semibold text-[#1C1917] mt-0.5">{voucher.category}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Mode of Disbursement</dt>
              <dd className="font-medium text-[#1C1917] mt-0.5">{voucher.paymentMode}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#78716C]">Vendor Invoice / Bill Ref</dt>
              <dd className="font-mono text-xs font-semibold text-[#1C1917] mt-1 break-all">
                {voucher.billReference || '—'}
              </dd>
            </div>
            {voucher.remarks && (
              <div className="sm:col-span-2 print:col-span-2">
                <dt className="text-xs text-[#78716C]">Narration / Purpose of Expenditure</dt>
                <dd className="text-[#1C1917] mt-0.5 leading-relaxed">{voucher.remarks}</dd>
              </div>
            )}
          </dl>
        </section>

        {/* Outgoing Amount Box */}
        <section className="rounded-lg border-2 border-[#9A3412]/35 bg-[#FEF7F2] p-5 print:p-4 space-y-2 print:space-y-1.5">
          <div className="text-xs font-semibold uppercase tracking-[0.12em] text-[#9A3412]">
            Amount Disbursed / Paid (INR)
          </div>
          <div className="text-2xl sm:text-3xl print:text-2xl font-bold tabular-nums text-[#9A3412]">
            {formatINR(voucher.amountINR)}
          </div>
          <div className="text-sm italic text-[#1C1917] font-serif">
            In Words: {numberToIndianWords(voucher.amountINR)}
          </div>
        </section>

        {/* Audit & Ledger Reference */}
        <div className="rounded-lg bg-[#FBF9F5] border border-[#E7E2D8] p-3.5 print:p-3 text-xs text-[#44403C] flex flex-wrap items-center justify-between gap-2">
          <span>
            <strong>Accounted Under:</strong> {voucher.fundCategory} · {voucher.category}
          </span>
          <span className="tabular-nums text-[#57534E]">
            Recorded By: <span className="font-mono text-[#1C1917]">{voucher.enteredBy}</span>
          </span>
        </div>

        {/* 3-Column Sign-Off Footer */}
        <footer className="pt-8 print:pt-6 border-t border-[#E7E2D8] grid grid-cols-1 sm:grid-cols-3 print:grid-cols-3 gap-6 items-end">
          <div>
            <div className="text-[11px] uppercase tracking-wider text-[#78716C]">Prepared By</div>
            <div className="mt-7 print:mt-6 pt-2 border-t border-[#D6D3D1] text-xs font-medium text-[#1C1917] truncate">
              {voucher.enteredBy}
            </div>
            <div className="text-[11px] text-[#78716C]">Accounts Desk</div>
          </div>

          <div className="sm:text-center print:text-center">
            <div className="text-[11px] uppercase tracking-wider text-[#78716C]">
              Receiver&apos;s Signature
            </div>
            <div className="mt-7 print:mt-6 pt-2 border-t border-[#D6D3D1] text-xs font-medium text-[#1C1917] truncate">
              {voucher.payeeName}
            </div>
            <div className="text-[11px] text-[#78716C]">Received payment in full</div>
          </div>

          <div className="sm:text-right print:text-right">
            <div className="text-[11px] text-[#57534E]">For {orgProfile.organizationName}</div>
            <div className="mt-6 print:mt-5 pt-2 border-t border-[#D6D3D1] font-serif font-bold text-sm text-[#1C1917]">
              {orgProfile.signatoryName}
            </div>
            <div className="text-xs text-[#57534E]">{orgProfile.signatoryDesignation}</div>
          </div>
        </footer>
      </div>
    </article>
  );
}
