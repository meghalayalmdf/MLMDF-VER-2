import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { HeartHandshake, Home, Lock, SearchCheck } from 'lucide-react';
import { useOrgProfile } from '../context/OrgProfileContext';
import { DEFAULT_ORG_PROFILE } from '../types/accounting';
import { isSafeLogoUrl } from '../lib/indianFormat';
import { PWAInstallButton } from './PWAInstallButton';
import { OfflineIndicator } from './OfflineIndicator';

interface AppShellProps {
  children: ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const { orgProfile: rawOrgProfile } = useOrgProfile();
  const orgProfile = rawOrgProfile ?? DEFAULT_ORG_PROFILE;
  const location = useLocation();
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setLogoFailed(false);
  }, [orgProfile.logoUrl]);

  const isHomeRoute = location.pathname === '/' && !location.hash;
  const isProgramsAnchor = location.pathname === '/' && location.hash === '#programs';
  const isAdminRoute =
    location.pathname.startsWith('/admin-login') || location.pathname.startsWith('/accounts');

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.slice(1);
      const el = document.getElementById(targetId);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname, location.hash]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FBF9F5] text-[#1C1917] pb-20 md:pb-0 print:min-h-0 print:pb-0 print:bg-white">
      <OfflineIndicator />

      {/* 3-Zone Institutional Header */}
      <header className="no-print sticky top-0 z-40 bg-[#FBF9F5]/95 backdrop-blur border-b border-[#E7E2D8]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-6 lg:gap-8">
          {/* Zone 1 (Left): Organization Brand Lockup */}
          <Link
            to="/"
            title={orgProfile.organizationName}
            className="flex items-center gap-2.5 shrink-0 group"
          >
            {orgProfile.logoUrl && isSafeLogoUrl(orgProfile.logoUrl) && !logoFailed ? (
              <img
                src={orgProfile.logoUrl}
                alt={orgProfile.organizationName}
                className="w-9 h-9 rounded-lg object-contain bg-white border border-[#E7E2D8] p-0.5 shrink-0"
                onError={() => setLogoFailed(true)}
              />
            ) : (
              <div className="w-9 h-9 rounded-lg bg-[#14532D] text-white flex items-center justify-center font-serif font-bold text-base shrink-0">
                M
              </div>
            )}
            <span className="font-serif font-semibold text-base sm:text-lg text-[#1C1917] whitespace-nowrap shrink-0 group-hover:text-[#14532D] transition-colors">
              MLMDF
            </span>
          </Link>

          {/* Zone 2 (Center): Desktop Primary Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-1 lg:gap-2"
          >
            <Link
              to="/"
              className={`px-3.5 py-2 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                isHomeRoute
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#44403C] hover:bg-[#F1ECE2] hover:text-[#1C1917]'
              }`}
            >
              Home
            </Link>
            <Link
              to="/#programs"
              className={`px-3.5 py-2 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                isProgramsAnchor
                  ? 'bg-[#14532D] text-white'
                  : 'text-[#44403C] hover:bg-[#F1ECE2] hover:text-[#1C1917]'
              }`}
            >
              Programs
            </Link>
            <NavLink
              to="/contribute"
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#44403C] hover:bg-[#F1ECE2] hover:text-[#1C1917]'
                }`
              }
            >
              Contribute
            </NavLink>
            <NavLink
              to="/verify"
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#44403C] hover:bg-[#F1ECE2] hover:text-[#1C1917]'
                }`
              }
            >
              Verify Receipt
            </NavLink>
            <NavLink
              to="/preview"
              className={({ isActive }) =>
                `px-3.5 py-2 rounded-md text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                  isActive
                    ? 'bg-[#14532D] text-white'
                    : 'text-[#44403C] hover:bg-[#F1ECE2] hover:text-[#1C1917]'
                }`
              }
            >
              Previews
            </NavLink>
          </nav>

          {/* Zone 3 (Right): Utility */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <Link
              to="/admin-login"
              className={`inline-flex items-center gap-1.5 px-3 md:px-3.5 py-1.5 md:py-2 rounded-md text-xs md:text-sm font-semibold whitespace-nowrap shrink-0 border transition-colors ${
                isAdminRoute
                  ? 'bg-[#14532D] border-[#14532D] text-white'
                  : 'border-[#14532D]/35 bg-white text-[#14532D] hover:bg-[#14532D]/5'
              }`}
            >
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>Admin Login</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Institutional Footer */}
      <footer className="no-print border-t border-[#E7E2D8] bg-[#F5F1E8] mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#57534E]">
          <div>
            <p className="font-serif font-semibold text-sm text-[#1C1917]">
              {orgProfile.organizationName}
            </p>
            <p className="mt-0.5">{orgProfile.registeredAddress}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Link to="/" className="hover:text-[#14532D] whitespace-nowrap">
              MLMDF Public Portal
            </Link>
            <Link to="/contribute" className="hover:text-[#14532D] whitespace-nowrap font-medium">
              Make a Contribution
            </Link>
            <Link to="/verify" className="hover:text-[#14532D] whitespace-nowrap">
              Verify &amp; Reprint Receipt
            </Link>
            <Link to="/preview" className="hover:text-[#14532D] whitespace-nowrap">
              Receipt &amp; Voucher Previews
            </Link>
            <Link to="/admin-login" className="hover:text-[#14532D] whitespace-nowrap font-medium">
              Admin Login
            </Link>
            <Link to="/accounts" className="hover:text-[#14532D] whitespace-nowrap">
              Admin Accounting Portal
            </Link>
          </div>
        </div>
      </footer>

      {/* Mobile Bottom Navigation Bar (PWA-ready) */}
      <nav
        aria-label="Mobile navigation"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#FBF9F5]/95 backdrop-blur border-t border-[#E7E2D8] pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-4 h-16">
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#14532D]' : 'text-[#57534E]'
              }`
            }
          >
            <Home className="w-5 h-5" />
            <span>Home</span>
          </NavLink>
          <NavLink
            to="/contribute"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#14532D]' : 'text-[#57534E]'
              }`
            }
          >
            <HeartHandshake className="w-5 h-5" />
            <span>Contribute</span>
          </NavLink>
          <NavLink
            to="/verify"
            className={({ isActive }) =>
              `flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-[#14532D]' : 'text-[#57534E]'
              }`
            }
          >
            <SearchCheck className="w-5 h-5" />
            <span>Verify</span>
          </NavLink>
          <Link
            to="/admin-login"
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              isAdminRoute ? 'text-[#14532D]' : 'text-[#57534E]'
            }`}
          >
            <Lock className="w-5 h-5" />
            <span>Admin</span>
          </Link>
        </div>
      </nav>
    </div>
  );
}
