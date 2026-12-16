import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, CheckCircle2, Save } from 'lucide-react';
import type { OrgProfile } from '../types/accounting';
import { useOrgProfile } from '../context/OrgProfileContext';
import { updateOrgProfileApi } from '../lib/apiClient';
import { formatUserFriendlyError } from '../lib/firebase';
import { isSafeLogoUrl } from '../lib/indianFormat';

export function OrgSettingsPage() {
  const { orgProfile, setOrgProfile } = useOrgProfile();

  const [form, setForm] = useState<OrgProfile>(orgProfile);
  const [logoPreviewFailed, setLogoPreviewFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    setForm(orgProfile);
  }, [orgProfile]);

  useEffect(() => {
    setLogoPreviewFailed(false);
  }, [form.logoUrl]);

  const updateField = <K extends keyof OrgProfile>(key: K, value: OrgProfile[K]) => {
    setSavedSuccess(false);
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavedSuccess(false);

    const orgName = form.organizationName.trim();
    const address = form.registeredAddress.trim();
    const sigName = form.signatoryName.trim();
    const sigDesig = form.signatoryDesignation.trim();
    const logoUrl = (form.logoUrl || '').trim();
    const contactPhone = (form.contactPhone || '').trim();
    const officialEmail = (form.officialEmail || '').trim();

    if (orgName.length < 2 || orgName.length > 180) {
      setError('Organization Name must be between 2 and 180 characters.');
      return;
    }
    if (address.length < 5 || address.length > 360) {
      setError('Registered Address must be between 5 and 360 characters.');
      return;
    }
    if (sigName.length < 2 || sigName.length > 120 || sigDesig.length < 2 || sigDesig.length > 120) {
      setError('Authorized Signatory Name and Designation must be between 2 and 120 characters.');
      return;
    }
    if (logoUrl.length > 500) {
      setError('Logo URL must be 500 characters or fewer.');
      return;
    }
    if (!isSafeLogoUrl(logoUrl)) {
      setError('Logo URL must be a valid https:// URL or a relative /assets/... path.');
      return;
    }
    if (contactPhone.length > 30) {
      setError('Contact Phone must be 30 characters or fewer.');
      return;
    }
    if (officialEmail.length > 160) {
      setError('Official Email must be 160 characters or fewer.');
      return;
    }

    setSaving(true);

    try {
      const { orgProfile: saved } = await updateOrgProfileApi({
        ...form,
        logoUrl,
        contactPhone,
        officialEmail,
      });
      setOrgProfile(saved);
      setSavedSuccess(true);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to save organization profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="border-b border-[#E7E2D8] pb-4">
          <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
            Organization &amp; Branding Settings
          </h2>
          <p className="text-xs text-[#57534E] mt-1">
            Stored in <span className="font-mono">settings/orgProfile</span>. Populates the public
            portal header, official A4 donation receipt letterheads, and PDF exports.
          </p>
        </div>

        {/* Identity & Registered Address */}
        <section className="space-y-4">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#14532D]">
            Organization Identity &amp; Registered Address
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="org-name" className="block text-sm font-medium text-[#1C1917]">
                Organization Name <span className="text-red-700">*</span>
              </label>
              <input
                id="org-name"
                type="text"
                required
                maxLength={180}
                value={form.organizationName}
                onChange={(e) => updateField('organizationName', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="org-tagline" className="block text-sm font-medium text-[#1C1917]">
                Tagline / Society Registration Line
              </label>
              <input
                id="org-tagline"
                type="text"
                maxLength={220}
                value={form.tagline}
                onChange={(e) => updateField('tagline', e.target.value)}
                placeholder="e.g. Registered Charitable Trust · Reg. No. ..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="org-logo" className="block text-sm font-medium text-[#1C1917]">
                Logo URL
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="org-logo"
                  type="text"
                  maxLength={500}
                  value={form.logoUrl}
                  onChange={(e) => updateField('logoUrl', e.target.value)}
                  placeholder="https://... or /assets/..."
                  className="flex-1 px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
                />
                {form.logoUrl.trim() && isSafeLogoUrl(form.logoUrl) && !logoPreviewFailed && (
                  <img
                    src={form.logoUrl.trim()}
                    alt="Logo preview"
                    className="w-10 h-10 rounded-lg border border-[#E7E2D8] object-contain bg-[#FBF9F5] p-1 shrink-0"
                    onError={() => setLogoPreviewFailed(true)}
                  />
                )}
              </div>
            </div>

            <div className="sm:col-span-2 space-y-1.5">
              <label htmlFor="org-address" className="block text-sm font-medium text-[#1C1917]">
                Registered Address <span className="text-red-700">*</span>
              </label>
              <textarea
                id="org-address"
                rows={2}
                required
                maxLength={360}
                value={form.registeredAddress}
                onChange={(e) => updateField('registeredAddress', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="org-phone" className="block text-sm font-medium text-[#1C1917]">
                Contact Phone / Helpline (Optional)
              </label>
              <input
                id="org-phone"
                type="tel"
                maxLength={30}
                value={form.contactPhone}
                onChange={(e) => updateField('contactPhone', e.target.value)}
                placeholder="e.g. +91 98630 00000"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="org-email" className="block text-sm font-medium text-[#1C1917]">
                Official Email (Optional)
              </label>
              <input
                id="org-email"
                type="email"
                maxLength={160}
                value={form.officialEmail}
                onChange={(e) => updateField('officialEmail', e.target.value)}
                placeholder="e.g. accounts@mlmdf.org"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>
          </div>
        </section>

        {/* Statutory Tax Registrations (Optional) */}
        <section className="space-y-4 pt-4 border-t border-[#E7E2D8]">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#14532D]">
              Statutory &amp; Tax Registrations (Optional)
            </h3>
            <p className="text-xs text-[#78716C] mt-0.5">
              Leave blank if not applicable — optional fields are only printed on receipts when
              filled in.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="org-pan" className="block text-sm font-medium text-[#1C1917]">
                Organization PAN
              </label>
              <input
                id="org-pan"
                type="text"
                maxLength={20}
                value={form.organizationPan}
                onChange={(e) => updateField('organizationPan', e.target.value.toUpperCase())}
                placeholder="e.g. AAATM1234A"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm uppercase text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="org-12a" className="block text-sm font-medium text-[#1C1917]">
                12A Registration No.
              </label>
              <input
                id="org-12a"
                type="text"
                maxLength={80}
                value={form.registration12A}
                onChange={(e) => updateField('registration12A', e.target.value)}
                placeholder="Optional URN / 12A number"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="org-80g" className="block text-sm font-medium text-[#1C1917]">
                80G Registration No.
              </label>
              <input
                id="org-80g"
                type="text"
                maxLength={80}
                value={form.registration80G}
                onChange={(e) => updateField('registration80G', e.target.value)}
                placeholder="Optional 80G approval number"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="org-fcra" className="block text-sm font-medium text-[#1C1917]">
                FCRA Registration No.
              </label>
              <input
                id="org-fcra"
                type="text"
                maxLength={80}
                value={form.registrationFCRA}
                onChange={(e) => updateField('registrationFCRA', e.target.value)}
                placeholder="Optional FCRA registration number"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm text-[#1C1917]"
              />
            </div>
          </div>
        </section>

        {/* Authorized Signatory */}
        <section className="space-y-4 pt-4 border-t border-[#E7E2D8]">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#14532D]">
            Authorized Signatory on Receipts
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="org-sig-name" className="block text-sm font-medium text-[#1C1917]">
                Signatory Name <span className="text-red-700">*</span>
              </label>
              <input
                id="org-sig-name"
                type="text"
                required
                maxLength={120}
                value={form.signatoryName}
                onChange={(e) => updateField('signatoryName', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="org-sig-role" className="block text-sm font-medium text-[#1C1917]">
                Signatory Designation <span className="text-red-700">*</span>
              </label>
              <input
                id="org-sig-role"
                type="text"
                required
                maxLength={120}
                value={form.signatoryDesignation}
                onChange={(e) => updateField('signatoryDesignation', e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {savedSuccess && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 flex items-center gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Organization settings saved and applied to all receipt templates.</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
        >
          <Save className="w-4 h-4" />
          <span>{saving ? 'Saving Settings...' : 'Save Organization Settings'}</span>
        </button>
      </form>
    </div>
  );
}
