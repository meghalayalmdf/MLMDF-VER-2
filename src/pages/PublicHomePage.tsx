import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Download,
  HeartHandshake,
  Lock,
  MapPin,
  SearchCheck,
  ShieldCheck,
} from 'lucide-react';
import { useOrgProfile } from '../context/OrgProfileContext';
import { DEFAULT_ORG_PROFILE } from '../types/accounting';
import { isSafeLogoUrl } from '../lib/indianFormat';
import {
  LINGUISTIC_COMMUNITIES,
  MEGHALAYA_DISTRICTS,
  MLMDF_SAMPLE_PDF_URL,
  OFFICIAL_REG_NO,
} from '../types';
import heroShillongImg from '../assets/images/mlmdf_shillong_hero_1795789406737.jpg';
import communityHallImg from '../assets/images/mlmdf_community_education_1795789406463.jpg';

const MANDATE_PROGRAMS = [
  {
    index: '01.',
    title: 'Constitutional Safeguards & Legal Aid',
    summary:
      'Representing linguistic minority communities across Meghalaya on civil rights, documentation, and constitutional protections under Articles 29 and 30.',
    focus: 'Legal & Civic Advocacy',
  },
  {
    index: '02.',
    title: 'Mother-Tongue Education & Scholarships',
    summary:
      'Supporting multilingual schooling, academic mentorship, and merit-cum-means scholarships for students from underserved linguistic minority households.',
    focus: 'Education & Youth',
  },
  {
    index: '03.',
    title: 'Linguistic & Cultural Heritage Preservation',
    summary:
      'Documenting regional literature, community archives, festivals, and inter-community dialogue across Khasi, Jaintia, and Garo Hills districts.',
    focus: 'Culture & Archives',
  },
  {
    index: '04.',
    title: 'Community Welfare & Emergency Relief',
    summary:
      'Coordinating transparent medical assistance, civic relief drives, and audited welfare funds backed by sequential official money receipts.',
    focus: 'Relief & Welfare',
  },
] as const;

export function PublicHomePage() {
  const { orgProfile: rawOrgProfile } = useOrgProfile();
  const orgProfile = rawOrgProfile ?? DEFAULT_ORG_PROFILE;
  const navigate = useNavigate();

  const [coverageTab, setCoverageTab] = useState<'districts' | 'communities'>('districts');
  const [quickReceiptNo, setQuickReceiptNo] = useState('');
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [communityImgFailed, setCommunityImgFailed] = useState(false);

  useEffect(() => {
    setLogoImgFailed(false);
  }, [orgProfile.logoUrl]);

  const handleQuickVerify = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickReceiptNo.trim().toUpperCase();
    navigate(trimmed ? `/verify?receiptNo=${encodeURIComponent(trimmed)}` : '/verify');
  };

  const statutoryEntries = [
    orgProfile.organizationPan ? { label: 'PAN', value: orgProfile.organizationPan } : null,
    orgProfile.registration12A ? { label: '12A Reg.', value: orgProfile.registration12A } : null,
    orgProfile.registration80G ? { label: '80G Reg.', value: orgProfile.registration80G } : null,
    orgProfile.registrationFCRA ? { label: 'FCRA Reg.', value: orgProfile.registrationFCRA } : null,
  ].filter(Boolean) as { label: string; value: string }[];

  return (
    <div className="bg-[#FBF9F5] text-[#1C1917]">
      {/* Section 1: Institutional Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Column: Editorial Identity & Primary Actions */}
          <div className="lg:col-span-6 flex flex-col justify-between space-y-8">
            <div className="space-y-5">
              <div className="flex items-center gap-3">
                {orgProfile.logoUrl && isSafeLogoUrl(orgProfile.logoUrl) && !logoImgFailed && (
                  <img
                    src={orgProfile.logoUrl}
                    alt={orgProfile.organizationName}
                    referrerPolicy="no-referrer"
                    className="w-12 h-12 rounded-lg object-contain bg-white border border-[#E7E2D8] p-1 shrink-0"
                    onError={() => setLogoImgFailed(true)}
                  />
                )}
                <div className="text-xs font-medium text-[#57534E] leading-snug">
                  <span className="font-semibold text-[#14532D]">Official Public Portal</span>
                  <span className="mx-2 text-[#A8A29E]" aria-hidden="true">
                    ·
                  </span>
                  <span>{orgProfile.tagline || OFFICIAL_REG_NO}</span>
                </div>
              </div>

              <h1 className="font-serif text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-[#1C1917] leading-[1.15]">
                {orgProfile.organizationName}
              </h1>

              <p className="text-base text-[#44403C] leading-relaxed max-w-xl">
                A registered civic and welfare society in Shillong dedicated to protecting
                linguistic diversity, advancing mother-tongue education, and maintaining transparent,
                auditable community fund stewardship across all twelve districts of Meghalaya.
              </p>
            </div>

            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Link
                  to="/contribute"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  <HeartHandshake className="w-4 h-4" />
                  <span>Make a Contribution</span>
                </Link>
                <Link
                  to="/verify"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-lg border border-[#14532D]/35 bg-white hover:bg-[#14532D]/5 text-[#14532D] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  <SearchCheck className="w-4 h-4" />
                  <span>Verify &amp; Print Receipt</span>
                </Link>
                <a
                  href={MLMDF_SAMPLE_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-[#1C1917] text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Membership Form PDF</span>
                </a>
              </div>

              <p className="text-xs text-[#78716C]">
                Public open portal for members, donors, and citizens. Authorized office bearers can
                sign in via the{' '}
                <Link to="/admin-login" className="text-[#14532D] font-semibold hover:underline">
                  Admin Login
                </Link>{' '}
                tab.
              </p>
            </div>
          </div>

          {/* Right Column: Framed Architectural Hero Photograph */}
          <figure className="lg:col-span-6 flex flex-col">
            <div className="flex-1 rounded-xl overflow-hidden border border-[#E7E2D8] bg-[#EBE6DF] min-h-[260px] sm:min-h-[340px]">
              {!heroImgFailed ? (
                <img
                  src={heroShillongImg}
                  alt="Morning mist over the pine hills and stone civic hall in Shillong, Meghalaya"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[280px] bg-gradient-to-br from-[#EBE6DF] via-[#F5F1E8] to-[#DCE7DF] flex flex-col items-center justify-center p-8 text-center">
                  <Building2 className="w-10 h-10 text-[#14532D] mb-3" />
                  <p className="font-serif text-lg font-semibold text-[#1C1917]">
                    {orgProfile.organizationName}
                  </p>
                  <p className="text-xs text-[#57534E] mt-1">Shillong, Meghalaya</p>
                </div>
              )}
            </div>
            <figcaption className="text-xs font-serif italic text-[#78716C] mt-2.5">
              Fig. 1 — Shillong, Meghalaya, home of the MLMDF Secretariat serving linguistic
              minority communities statewide.
            </figcaption>
          </figure>
        </div>

        {/* Full-Width Operational Utility Ribbon */}
        <div className="mt-10 pt-5 border-t border-b border-[#E7E2D8] py-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-[#44403C]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              <strong className="font-semibold text-[#1C1917]">Secretariat:</strong> Laitumkhrah,
              Shillong – 793003
            </span>
            <span className="text-[#A8A29E]" aria-hidden="true">
              ·
            </span>
            <span className="tabular-nums">
              <strong className="font-semibold text-[#1C1917]">12</strong> Meghalaya Districts
            </span>
            <span className="text-[#A8A29E]" aria-hidden="true">
              ·
            </span>
            <span className="tabular-nums">
              <strong className="font-semibold text-[#1C1917]">{LINGUISTIC_COMMUNITIES.length}</strong> Linguistic Communities
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[#14532D] font-medium">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Sequential Official Money Receipt Registry</span>
          </div>
        </div>
      </section>

      {/* Section 2: Core Mandate & Programs */}
      <section id="programs" className="border-t border-[#E7E2D8] bg-white py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <div className="lg:col-span-7 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
                Institutional Mandate
              </p>
              <h2 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-semibold text-[#1C1917]">
                Four Pillars of Public Service &amp; Community Welfare
              </h2>
            </div>
            <p className="lg:col-span-5 text-sm text-[#57534E] leading-relaxed">
              Every contribution and annual subscription recorded by the Forum supports structured
              programs tracked transparently across dedicated fund heads.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
            {/* Editorial Numbered Program Index */}
            <div className="lg:col-span-7 divide-y divide-[#E7E2D8] border-t border-b border-[#E7E2D8]">
              {MANDATE_PROGRAMS.map((item) => (
                <div key={item.index} className="py-5 grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-2 font-mono text-sm font-semibold text-[#14532D] tabular-nums">
                    {item.index}
                  </div>
                  <div className="sm:col-span-10 space-y-1.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                        {item.title}
                      </h3>
                      <span className="text-xs text-[#78716C]">{item.focus}</span>
                    </div>
                    <p className="text-sm text-[#44403C] leading-relaxed">{item.summary}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Documentary Heritage Photo */}
            <figure className="lg:col-span-5 flex flex-col">
              <div className="flex-1 rounded-xl overflow-hidden border border-[#E7E2D8] bg-[#EBE6DF] min-h-[260px]">
                {!communityImgFailed ? (
                  <img
                    src={communityHallImg}
                    alt="Community members and students reading in a heritage library and civic hall in Shillong"
                    referrerPolicy="no-referrer"
                    onError={() => setCommunityImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[260px] bg-[#F5F1E8] flex flex-col items-center justify-center p-6 text-center">
                    <p className="font-serif text-lg font-semibold text-[#1C1917]">
                      Education &amp; Cultural Archives
                    </p>
                    <p className="text-xs text-[#57534E] mt-1">
                      Mother-tongue literacy and community scholarship programs
                    </p>
                  </div>
                )}
              </div>
              <figcaption className="text-xs font-serif italic text-[#78716C] mt-2.5">
                Fig. 2 — Community study, literature preservation, and educational support across
                Meghalaya.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      {/* Section 3: Membership Tiers & Statewide Coverage */}
      <section id="membership" className="border-t border-[#E7E2D8] bg-[#FBF9F5] py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
              Membership &amp; Representation
            </p>
            <h2 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917]">
              Official Forum Membership &amp; Statewide Reach
            </h2>
            <p className="text-sm text-[#57534E] leading-relaxed">
              Citizens residing in Meghalaya belonging to linguistic minority communities may apply
              for Annual or Lifetime Membership through the Secretariat.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Membership Categories */}
            <div className="lg:col-span-6 space-y-4">
              <div className="bg-white border border-[#E7E2D8] rounded-xl p-6 space-y-3">
                <div className="flex items-baseline justify-between gap-4 border-b border-[#F1ECE2] pb-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#1C1917]">
                      Annual Membership
                    </h3>
                    <p className="text-xs text-[#78716C]">Annual subscription · Renewed 1st January</p>
                  </div>
                  <div className="text-right font-mono text-xl font-bold text-[#14532D] tabular-nums whitespace-nowrap">
                    ₹300 / yr
                  </div>
                </div>
                <p className="text-sm text-[#44403C] leading-relaxed">
                  Full voting and participation rights upon Central Working Committee approval,
                  with an official sequentially numbered money receipt issued by the Forum
                  Secretariat.
                </p>
              </div>

              <div className="bg-white border border-[#E7E2D8] rounded-xl p-6 space-y-3">
                <div className="flex items-baseline justify-between gap-4 border-b border-[#F1ECE2] pb-3">
                  <div>
                    <h3 className="font-serif text-xl font-semibold text-[#1C1917]">
                      Lifetime Membership
                    </h3>
                    <p className="text-xs text-[#78716C]">One-time subscription · No annual dues</p>
                  </div>
                  <div className="text-right font-mono text-xl font-bold text-[#14532D] tabular-nums whitespace-nowrap">
                    ₹10,000
                  </div>
                </div>
                <p className="text-sm text-[#44403C] leading-relaxed">
                  Permanent institutional membership supporting the MLMDF Corpus and Education
                  Welfare Funds with a formal official receipt recorded in the central ledger.
                </p>
              </div>

              <div className="pt-1">
                <a
                  href={MLMDF_SAMPLE_PDF_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-[#14532D] hover:underline"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Official MLMDF Membership Application Form (PDF)</span>
                </a>
              </div>
            </div>

            {/* Interactive Districts & Communities Index */}
            <div className="lg:col-span-6 bg-white border border-[#E7E2D8] rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] pb-4">
                <div>
                  <h3 className="font-serif text-lg font-semibold text-[#1C1917]">
                    Statewide Coverage Directory
                  </h3>
                  <p className="text-xs text-[#78716C]">
                    Explore Meghalaya districts and represented communities
                  </p>
                </div>
                <div className="inline-flex p-1 rounded-lg bg-[#F5F1E8] border border-[#E7E2D8]">
                  <button
                    type="button"
                    onClick={() => setCoverageTab('districts')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      coverageTab === 'districts'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#44403C] hover:text-[#1C1917]'
                    }`}
                  >
                    12 Districts
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoverageTab('communities')}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                      coverageTab === 'communities'
                        ? 'bg-[#14532D] text-white'
                        : 'text-[#44403C] hover:text-[#1C1917]'
                    }`}
                  >
                    {LINGUISTIC_COMMUNITIES.length} Communities
                  </button>
                </div>
              </div>

              {coverageTab === 'districts' ? (
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-[#1C1917]">
                  {MEGHALAYA_DISTRICTS.map((district, idx) => (
                    <li
                      key={district}
                      className="flex items-baseline gap-2.5 py-1 border-b border-[#F5F1E8]"
                    >
                      <span className="font-mono text-xs text-[#78716C] tabular-nums w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{district}</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <ol className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-sm text-[#1C1917]">
                  {LINGUISTIC_COMMUNITIES.map((community, idx) => (
                    <li
                      key={community}
                      className="flex items-baseline gap-2.5 py-1 border-b border-[#F5F1E8]"
                    >
                      <span className="font-mono text-xs text-[#78716C] tabular-nums w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span>{community}</span>
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Section 4: Receipt Verification & Secretariat Contact */}
      <section id="contact" className="border-t border-[#E7E2D8] bg-white py-14 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Quick Public Receipt Verification */}
          <div className="lg:col-span-6 bg-[#FBF9F5] border border-[#E7E2D8] rounded-xl p-6 sm:p-8 space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
                Public Transparency
              </p>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                Verify an Official Money Receipt
              </h2>
              <p className="text-sm text-[#57534E] leading-relaxed">
                Received a sequential MLMDF receipt? Enter your receipt number below to verify
                authenticity and save or print an A4 PDF copy.
              </p>
            </div>

            <form onSubmit={handleQuickVerify} className="flex flex-col sm:flex-row gap-3">
              <input
                type="text"
                value={quickReceiptNo}
                onChange={(e) => setQuickReceiptNo(e.target.value.toUpperCase())}
                placeholder="e.g. RCPT/2026-27/0001"
                aria-label="Official Receipt Number"
                className="flex-1 px-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-white font-mono text-sm uppercase text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors"
              >
                <span>Proceed to Verify</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          </div>

          {/* Secretariat Office & Admin Access Link */}
          <div className="lg:col-span-6 border border-[#E7E2D8] rounded-xl p-6 sm:p-8 space-y-5 bg-white">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
                Registered Office
              </p>
              <h2 className="font-serif text-2xl font-semibold text-[#1C1917]">
                MLMDF Central Secretariat
              </h2>
            </div>

            <dl className="space-y-3 text-sm text-[#44403C]">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#14532D] shrink-0 mt-1" />
                <div>
                  <dt className="sr-only">Address</dt>
                  <dd>{orgProfile.registeredAddress}</dd>
                </div>
              </div>
            </dl>

            {statutoryEntries.length > 0 && (
              <div className="pt-3 border-t border-[#F1ECE2] flex flex-wrap gap-x-5 gap-y-1 text-xs text-[#57534E]">
                {statutoryEntries.map((item) => (
                  <span key={item.label}>
                    <span className="text-[#78716C]">{item.label}:</span>{' '}
                    <span className="font-mono font-medium text-[#1C1917]">{item.value}</span>
                  </span>
                ))}
              </div>
            )}

            <div className="pt-4 border-t border-[#E7E2D8] flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-[#78716C]">
                Authorized MLMDF office bearers &amp; accounting admins
              </span>
              <Link
                to="/admin-login"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Open Admin Login</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
