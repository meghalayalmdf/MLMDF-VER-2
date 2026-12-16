import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Lock,
  LogOut,
  MailCheck,
  RefreshCw,
  Shield,
  ShieldAlert,
} from 'lucide-react';
import {
  auth,
  formatUserFriendlyError,
  registerAdminWithEmail,
  sendAdminPasswordReset,
  sendAdminVerificationEmail,
  signInWithEmail,
  signInWithGoogle,
  signOutUser,
} from '../lib/firebase';
import { resolveAdminAccessForUser } from '../lib/adminAccess';
import {
  ADMIN_PERMISSION_META,
  type AdminAccessProfile,
  type AdminPermission,
} from '../types/accounting';

function getFirstPermittedRoute(permissions: readonly AdminPermission[]): string {
  if (permissions.includes('record_receipts')) return '/accounts/new-receipt';
  if (permissions.includes('view_overview')) return '/accounts';
  if (permissions.includes('record_expenditures')) return '/accounts/new-expenditure';
  if (permissions.includes('view_ledger')) return '/accounts/ledger';
  if (permissions.includes('manage_settings')) return '/accounts/settings';
  if (permissions.includes('manage_admins')) return '/accounts/admins';
  return '/accounts';
}

export function AdminSignInForm() {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const handleEmailAuth = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      if (authMode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await registerAdminWithEmail(email, password);
        setInfoMessage(
          'Admin account created. Please verify your email address from the inbox link before signing in.'
        );
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed') {
        setError(
          'Email/Password sign-in is not yet enabled in Firebase Authentication. Use Google Sign-In above or enable Email/Password in Firebase Console.'
        );
      } else if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        setError('Invalid email or password. Please verify your credentials or reset your password.');
      } else if (code === 'auth/email-already-in-use') {
        setError('An account already exists with this email. Switch to Admin Sign In.');
      } else {
        setError(formatUserFriendlyError(err, 'Unable to sign in.'));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setInfoMessage(null);
    setBusy(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Google sign-in was cancelled or failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setInfoMessage(null);
    if (!email.trim() || !email.includes('@')) {
      setError('Enter your authorized admin email address first to receive a password reset link.');
      return;
    }
    setBusy(true);
    try {
      await sendAdminPasswordReset(email);
      setInfoMessage('Password reset email sent. Please check your inbox.');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Could not send password reset email.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="space-y-2 text-center">
          <div className="w-11 h-11 rounded-xl bg-[#14532D]/10 text-[#14532D] flex items-center justify-center mx-auto">
            <Shield className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#14532D]">
            Restricted Access · MLMDF Secretariat
          </p>
          <h1 className="font-serif text-2xl font-semibold text-[#1C1917]">
            Admin Accounting Portal Login
          </h1>
          <p className="text-xs text-[#57534E] leading-relaxed">
            Only verified email addresses authorized by an MLMDF Super Admin can enter the Admin
            Accounting Portal. Access to panels is granted according to your assigned nature of
            work.
          </p>
        </div>

        {/* Google Sign-In */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          disabled={busy}
          className="w-full py-2.5 px-4 rounded-xl border border-[#D6D3D1] bg-[#FBF9F5] hover:bg-[#F5F1E8] disabled:opacity-60 text-sm font-semibold text-[#1C1917] flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
            />
          </svg>
          <span>Continue with Google (Recommended)</span>
        </button>

        <div className="relative flex items-center">
          <div className="flex-1 border-t border-[#E7E2D8]" />
          <span className="px-3 text-[11px] uppercase tracking-wider text-[#78716C]">
            Or Email &amp; Password
          </span>
          <div className="flex-1 border-t border-[#E7E2D8]" />
        </div>

        {/* Mode Toggle */}
        <div className="grid grid-cols-2 rounded-lg bg-[#F5F1E8] p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setAuthMode('signin');
              setError(null);
            }}
            className={`py-1.5 rounded-md transition-colors cursor-pointer ${
              authMode === 'signin' ? 'bg-white text-[#14532D] shadow-xs' : 'text-[#57534E]'
            }`}
          >
            Admin Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setAuthMode('signup');
              setError(null);
            }}
            className={`py-1.5 rounded-md transition-colors cursor-pointer ${
              authMode === 'signup' ? 'bg-white text-[#14532D] shadow-xs' : 'text-[#57534E]'
            }`}
          >
            Register Authorized Email
          </button>
        </div>

        <form onSubmit={handleEmailAuth} className="space-y-4">
          <div className="space-y-1">
            <label htmlFor="admin-email" className="block text-xs font-medium text-[#1C1917]">
              Authorized Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter authorized admin email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor="admin-password" className="block text-xs font-medium text-[#1C1917]">
                Password
              </label>
              {authMode === 'signin' && (
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="text-[11px] font-medium text-[#14532D] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <input
              id="admin-password"
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917] focus:outline-none focus:ring-2 focus:ring-[#14532D]/30 focus:border-[#14532D]"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {infoMessage && (
            <div
              role="status"
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMessage}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            {busy
              ? 'Authenticating...'
              : authMode === 'signin'
                ? 'Sign In to Admin Portal'
                : 'Create Admin Account'}
          </button>
        </form>

        <div className="pt-3 border-t border-[#E7E2D8] text-center">
          <Link to="/" className="text-xs font-medium text-[#57534E] hover:text-[#14532D]">
            Return to Public MLMDF Website
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminUnauthorizedCard({
  user,
  adminProfile,
  onRecheck,
}: {
  user: User;
  adminProfile: AdminAccessProfile;
  onRecheck: () => Promise<void>;
}) {
  const [resending, setResending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const isUnverified = adminProfile.reason === 'email_unverified';

  const handleResend = async () => {
    setResending(true);
    setNotice(null);
    try {
      await sendAdminVerificationEmail(user);
      setNotice('Verification email sent. Check your inbox and click the verification link.');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Unable to send verification email.');
    } finally {
      setResending(false);
    }
  };

  const handleRefreshVerification = async () => {
    setChecking(true);
    setNotice(null);
    try {
      await user.reload();
      await onRecheck();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl shadow-sm p-6 sm:p-8 space-y-5 text-center">
        <div
          className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto ${
            isUnverified ? 'bg-amber-50 text-amber-800' : 'bg-red-50 text-red-800'
          }`}
        >
          {isUnverified ? <MailCheck className="w-6 h-6" /> : <ShieldAlert className="w-6 h-6" />}
        </div>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-semibold text-[#1C1917]">
            {isUnverified ? 'Email Verification Required' : 'Admin Access Not Granted'}
          </h1>
          <p className="text-sm text-[#57534E] leading-relaxed">
            Signed in as <strong className="font-mono text-[#1C1917]">{adminProfile.email}</strong>.
          </p>
        </div>

        {isUnverified ? (
          <p className="text-xs text-[#44403C] bg-[#FBF9F5] border border-[#E7E2D8] rounded-xl p-4 leading-relaxed">
            For security, admin authorization only activates after your email address is verified.
            Click the verification link sent to your inbox, then select &ldquo;Verify &amp;
            Continue&rdquo; below (or sign in directly with Google).
          </p>
        ) : (
          <p className="text-xs text-[#44403C] bg-[#FBF9F5] border border-[#E7E2D8] rounded-xl p-4 leading-relaxed">
            This email address has not been added to the MLMDF Authorized Admin List. Ask the
            Primary Super Admin to add <span className="font-mono">{adminProfile.email}</span> under{' '}
            <strong>Admin Access</strong> with the specific rights for your nature of work.
          </p>
        )}

        {notice && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
            {notice}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {isUnverified && (
            <>
              <button
                type="button"
                onClick={handleRefreshVerification}
                disabled={checking}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#14532D] text-white text-xs font-semibold hover:bg-[#14532D]/90 disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
                <span>Verify &amp; Continue</span>
              </button>
              <button
                type="button"
                onClick={handleResend}
                disabled={resending}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-[#1C1917] text-xs font-semibold hover:bg-[#F5F1E8] disabled:opacity-60 whitespace-nowrap cursor-pointer"
              >
                <span>{resending ? 'Sending...' : 'Resend Verification Email'}</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-[#1C1917] text-xs font-semibold hover:bg-red-50 hover:text-red-800 hover:border-red-200 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out &amp; Switch Account</span>
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap"
          >
            <span>Return to Public Website</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminAccessErrorCard({
  email,
  message,
  onRetry,
}: {
  email?: string | null;
  message: string;
  onRetry: () => Promise<void>;
}) {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = async () => {
    setRetrying(true);
    try {
      await onRetry();
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl shadow-sm p-6 sm:p-8 space-y-5 text-center">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-800 flex items-center justify-center mx-auto">
          <AlertCircle className="w-6 h-6" />
        </div>

        <div className="space-y-1.5">
          <h1 className="font-serif text-2xl font-semibold text-[#1C1917]">
            Unable to Verify Admin Session
          </h1>
          {email && (
            <p className="text-sm text-[#57534E]">
              Signed in as <strong className="font-mono text-[#1C1917]">{email}</strong>.
            </p>
          )}
        </div>

        <p className="text-xs text-[#44403C] bg-[#FBF9F5] border border-[#E7E2D8] rounded-xl p-4 leading-relaxed">
          {message}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => void handleRetry()}
            disabled={retrying}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#14532D] text-white text-xs font-semibold hover:bg-[#14532D]/90 disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
            <span>{retrying ? 'Retrying...' : 'Retry Verification'}</span>
          </button>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-[#1C1917] text-xs font-semibold hover:bg-red-50 hover:text-red-800 hover:border-red-200 whitespace-nowrap cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap"
          >
            <span>Return to Public Website</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export function AdminLoginPage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(auth.currentUser);
  const [adminProfile, setAdminProfile] = useState<AdminAccessProfile | null>(null);
  const [accessError, setAccessError] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  const checkAccess = async (targetUser: User | null) => {
    if (!targetUser) {
      setAdminProfile(null);
      setAccessError(null);
      setChecking(false);
      return;
    }
    setChecking(true);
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
      setChecking(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      void checkAccess(currentUser);
    });
    return () => unsub();
  }, []);

  if (checking) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center text-sm text-[#57534E]">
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
        onRetry={() => checkAccess(user)}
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
        onRecheck={() => checkAccess(user)}
      />
    );
  }

  const permittedMeta = ADMIN_PERMISSION_META.filter((m) =>
    adminProfile.isPrimarySuperAdmin || adminProfile.permissions.includes(m.key)
  );
  const primaryPortalRoute = getFirstPermittedRoute(adminProfile.permissions);

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 sm:py-16">
      <div className="bg-white border border-[#E7E2D8] rounded-2xl shadow-sm p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#E7E2D8] pb-5">
          <div className="space-y-1">
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14532D]">
              Authorized Admin Session
            </p>
            <h1 className="font-serif text-2xl font-semibold text-[#1C1917]">
              Welcome, {adminProfile.displayName}
            </h1>
            <p className="text-xs text-[#57534E]">
              <span className="font-medium text-[#1C1917]">{adminProfile.designation}</span>
              <span className="mx-2 text-[#A8A29E]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono">{adminProfile.email}</span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#D6D3D1] bg-white hover:bg-red-50 hover:text-red-800 hover:border-red-200 text-xs font-semibold text-[#44403C] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Sign Out</span>
          </button>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-[0.12em] text-[#57534E]">
              Your Assigned Admin Rights ({permittedMeta.length})
            </h2>
            {adminProfile.workScope && (
              <span className="text-xs text-[#78716C]">{adminProfile.workScope}</span>
            )}
          </div>

          <ul className="divide-y divide-[#F1ECE2] border border-[#E7E2D8] rounded-xl bg-[#FBF9F5]">
            {permittedMeta.map((perm) => (
              <li
                key={perm.key}
                className="px-4 py-3 flex items-center justify-between gap-4"
              >
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#1C1917]">{perm.label}</div>
                  <div className="text-xs text-[#57534E]">{perm.description}</div>
                </div>
                <Link
                  to={perm.routePath}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#14532D] hover:underline whitespace-nowrap shrink-0"
                >
                  <span>Open</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <Link
            to="/"
            className="text-xs font-medium text-[#57534E] hover:text-[#14532D] whitespace-nowrap"
          >
            View Public MLMDF Website
          </Link>
          <button
            type="button"
            onClick={() => navigate(primaryPortalRoute)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>Enter Admin Accounting Portal</span>
          </button>
        </div>
      </div>
    </div>
  );
}
