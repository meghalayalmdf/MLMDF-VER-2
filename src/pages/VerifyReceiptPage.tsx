import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertCircle, SearchCheck, ShieldCheck } from 'lucide-react';
import { verifyReceiptLookupApi } from '../lib/apiClient';
import { formatUserFriendlyError } from '../lib/firebase';

export function VerifyReceiptPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const queryReceiptNo = searchParams.get('receiptNo') || '';
  const [receiptNo, setReceiptNo] = useState(queryReceiptNo);
  const [contact, setContact] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (queryReceiptNo) {
      setReceiptNo(queryReceiptNo.toUpperCase());
    }
  }, [queryReceiptNo]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanedNo = receiptNo.trim().toUpperCase();
    const cleanedContact = contact.trim();
    if (!cleanedNo || !cleanedContact) {
      setError('Please enter both your Receipt Number and registered Mobile Number or Email.');
      return;
    }

    setLoading(true);
    try {
      const result = await verifyReceiptLookupApi(cleanedNo, cleanedContact);
      navigate(
        `/receipt/${encodeURIComponent(result.receipt.receiptNo)}?token=${encodeURIComponent(
          result.viewToken
        )}`,
        {
          state: {
            receipt: result.receipt,
            orgProfile: result.orgProfile,
          },
        }
      );
    } catch (err) {
      setError(
        formatUserFriendlyError(
          err,
          'No matching receipt was found. Please check your details and try again.'
        )
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
            Donor Self-Service
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917]">
            Verify &amp; Reprint Receipt
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Enter your official sequential Receipt Number along with the registered mobile number
            or email address used at the time of donation to verify and reprint your A4 receipt.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="verify-receipt-no"
              className="block text-sm font-medium text-[#1C1917]"
            >
              Receipt Number <span className="text-red-700">*</span>
            </label>
            <input
              id="verify-receipt-no"
              type="text"
              required
              value={receiptNo}
              onChange={(e) => setReceiptNo(e.target.value.toUpperCase())}
              placeholder="e.g. RCPT/2026-27/0001"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] font-mono text-sm uppercase text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="verify-contact"
              className="block text-sm font-medium text-[#1C1917]"
            >
              Registered Mobile Number or Email <span className="text-red-700">*</span>
            </label>
            <input
              id="verify-contact"
              type="text"
              required
              value={contact}
              onChange={(e) => setContact(e.target.value)}
              placeholder="Enter registered mobile number or email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
            />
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

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-5 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <SearchCheck className="w-4 h-4" />
            <span>{loading ? 'Verifying Receipt...' : 'Verify & Open Printable Receipt'}</span>
          </button>
        </form>

        <div className="pt-4 border-t border-[#E7E2D8] flex items-start gap-2.5 text-xs text-[#57534E]">
          <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0 mt-0.5" />
          <span>
            To protect donor privacy, receipt details are never publicly searchable without both
            your exact Receipt Number and registered contact credential.
          </span>
        </div>
      </div>
    </div>
  );
}
