import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, NavLink, Outlet } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpenText,
  Building2,
  LayoutDashboard,
  LogOut,
  PlusCircle,
  Receipt,
  RefreshCw,
  ShieldAlert,
  UserCog,
} from 'lucide-react';
import { auth, formatUserFriendlyError, signOutUser } from '../lib/firebase';
import { resolveAdminAccessForUser } from '../lib/adminAccess';
import {
  ADMIN_PERMISSION_META,
  type AdminAccessProfile,
  type AdminPermission,
} from '../types/accounting';
import {
  AdminAccountingProvider,
  useAdminAccounting,
} from '../context/AdminAccountingContext';
import {
  AdminAccessErrorCard,
  AdminSignInForm,
  AdminUnauthorizedCard,
} from './AdminLoginPage';
import { AccountsDashboardPage } from './AccountsDashboardPage';

const ADMIN_NAV_ITEMS: {
  to: string;
  label: string;
  icon: typeof Receipt;
  end: boolean;
  permission: AdminPermission;
}[] = [
  {
    to: '/accounts/new-receipt',
    label: 'Record Payment',
    icon: Receipt,
    end: false,
    permission: 'record_receipts',
  },
  {
    to: '/accounts',
    label: 'Overview',
    icon: LayoutDashboard,
    end: true,
    permission: 'view_overview',
  },
  {
    to: '/accounts/new-expenditure',
    label: 'New Expenditure',
    icon: PlusCircle,
    end: false,
    permission: 'record_expenditures',
  },
  {
    to: '/accounts/ledger',
    label: 'Ledger & Daybook',
    icon: BookOpenText,
    end: false,
    permission: 'view_ledger',
  },
  {
    to: '/accounts/settings',
    label: 'Org Settings',
    icon: Building2,
    end: false,
    permission: 'manage_settings',
  },
  {
    to: '/accounts/admins',
    label: 'Admin Access',
    icon: UserCog,
    end: false,
    permission: 'manage_admins',
  },
];

function getFirstPermittedPath(hasPermission: (perm: AdminPermission) => boolean): string | null {
  for (const item of ADMIN_NAV_ITEMS) {
    if (hasPermission(item.permission)) {
      return item.to;
    }
  }
  return null;
}

export function AccountsIndexRoute() {
  const { hasPermission } = useAdminAccounting();

  if (hasPermission('view_overview')) {
    return <AccountsDashboardPage />;
  }

  const fallbackPath = getFirstPermittedPath(hasPermission);
  if (fallbackPath && fallbackPath !== '/accounts') {
    return <Navigate to={fallbackPath} replace />;
  }

  return (
    <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 text-center space-y-3">
      <ShieldAlert className="w-8 h-8 text-amber-700 mx-auto" />
      <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
        No Admin Workspaces Assigned
      </h2>
      <p className="text-sm text-[#57534E] max-w-md mx-auto">
        Your admin account is active, but no specific module permissions have been assigned yet.
        Please contact the MLMDF Super Admin to enable rights for your nature of work.
      </p>
    </div>
  );
}

export function RequireAdminPermission({
  permission,
  children,
}: {
  permission: AdminPermission;
  children: ReactNode;
}) {
  const { adminProfile, hasPermission } = useAdminAccounting();

  if (hasPermission(permission)) {
    return <>{children}</>;
  }

  const requiredMeta = ADMIN_PERMISSION_META.find((m) => m.key === permission);
  const fallbackPath = getFirstPermittedPath(hasPermission);

  return (
    <div className="max-w-xl mx-auto py-8">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl p-6 sm:p-8 text-center space-y-4">
        <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center mx-auto">
          <ShieldAlert className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
            Restricted to Authorized Role
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Your assigned admin profile ({adminProfile.designation || adminProfile.email}) does not
            include permission for{' '}
            <strong className="text-[#1C1917]">{requiredMeta?.label || permission}</strong>.
          </p>
        </div>
        <p className="text-xs text-[#78716C]">
          Permissions are scoped to each admin&apos;s nature of work. Contact the MLMDF Super Admin
          if your responsibilities have expanded.
        </p>
        {fallbackPath && (
          <div className="pt-2">
            <Link
              to={fallbackPath}
              className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 text-white text-xs font-semibold whitespace-nowrap"
            >
              Return to Your Assigned Workspace
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

function AuthenticatedAccountsShell() {
  const { adminProfile, hasPermission, currentFinancialYear, loading, error, refresh } =
    useAdminAccounting();

  const permittedNavItems = ADMIN_NAV_ITEMS.filter((item) => hasPermission(item.permission));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Admin Workspace Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E2D8] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
            Admin Accounting Portal · FY {currentFinancialYear}
          </p>
          <h1 className="font-serif text-2xl sm:text-3xl font-semibold text-[#1C1917]">
            Fund Accounting &amp; Receipting Desk
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="text-right">
            <div className="text-xs font-semibold text-[#1C1917] truncate max-w-[240px]">
              {adminProfile.designation || 'Authorized Admin'}
            </div>
            <div className="text-[11px] font-mono text-[#57534E] truncate max-w-[240px]">
              {adminProfile.email}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-xs font-medium text-[#1C1917] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#D6D3D1] bg-white hover:bg-red-50 hover:text-red-800 hover:border-red-200 text-xs font-medium text-[#44403C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>

      {/* Permission-Filtered Admin Sub-Navigation */}
      <nav
        aria-label="Admin accounting sections"
        className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[#E7E2D8]"
      >
        {permittedNavItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `inline-flex items-center gap-2 px-3.5 py-2 rounded-t-lg text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-[#14532D] text-[#14532D] bg-[#14532D]/5'
                  : 'border-transparent text-[#57534E] hover:text-[#1C1917] hover:bg-[#F5F1E8]/70'
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 flex items-start gap-3"
        >
          <AlertCircle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Unable to Load Accounting Ledger</p>
            <p className="text-xs leading-relaxed">{error}</p>
          </div>
        </div>
      )}

      <Outlet />
    </div>
  );
}

export function AccountsLayout() {
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [adminProfile, setAdminProfile] = useState<AdminAccessProfile | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [initializing, setInitializing] = useState(true);

  const checkAdminAccess = async (targetUser: User | null) => {
    if (!targetUser) {
      setAdminProfile(null);
      setAccessError(null);
      setInitializing(false);
      return;
    }
    setInitializing(true);
    setAccessError(null);
    try {
      const resolved = await resolveAdminAccessForUser(targetUser);
      setAdminProfile(resolved);
    } catch (err) {
      setAdminProfile(null);
      setAccessError(
        formatUserFriendlyError(
          err,
          'Could not verify your admin permissions due to a connection issue. Please try again.'
        )
      );
    } finally {
      setInitializing(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      void checkAdminAccess(currentUser);
    });
    return () => unsub();
  }, []);

  if (initializing) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16 text-center text-sm text-[#57534E]">
        Verifying admin session and assigned rights...
      </div>
    );
  }

  if (!user) {
    return <AdminSignInForm />;
  }

  if (accessError) {
    return (
      <AdminAccessErrorCard
        email={user.email}
        message={accessError}
        onRetry={() => checkAdminAccess(user)}
      />
    );
  }

  if (!adminProfile || !adminProfile.authorized) {
    return (
      <AdminUnauthorizedCard
        user={user}
        adminProfile={
          adminProfile ?? {
            authorized: false,
            reason: 'not_allowlisted',
            email: user.email || '',
            displayName: user.displayName || '',
            designation: '',
            role: 'unauthorized',
            isPrimarySuperAdmin: false,
            isSuperAdmin: false,
            permissions: [],
          }
        }
        onRecheck={() => checkAdminAccess(user)}
      />
    );
  }

  return (
    <AdminAccountingProvider user={user} adminProfile={adminProfile}>
      <AuthenticatedAccountsShell />
    </AdminAccountingProvider>
  );
}
