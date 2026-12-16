import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Shield,
  ShieldCheck,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import {
  ADMIN_PERMISSION_META,
  ADMIN_ROLE_PRESETS,
  ALL_ADMIN_PERMISSIONS,
  type AdminEmailGrantRecord,
  type AdminPermission,
  type AdminRoleKey,
} from '../types/accounting';
import { BOOTSTRAPPED_ADMIN_EMAIL, formatUserFriendlyError } from '../lib/firebase';
import {
  createAdminEmailGrant,
  listAdminEmailGrants,
  revokeAdminEmailGrant,
  updateAdminEmailGrant,
} from '../lib/adminAccess';
import { useAdminAccounting } from '../context/AdminAccountingContext';

function getPermissionLabel(key: AdminPermission): string {
  return ADMIN_PERMISSION_META.find((m) => m.key === key)?.label || key;
}

function getRoleLabel(role: AdminRoleKey): string {
  if (role === 'secretariat_admin') return 'Full Secretariat Admin';
  return ADMIN_ROLE_PRESETS.find((r) => r.key === role)?.label || role;
}

export function AdminAccessPage() {
  const { adminProfile } = useAdminAccounting();

  const [grants, setGrants] = useState<AdminEmailGrantRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Add new admin form state
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [designation, setDesignation] = useState('Receipt Desk Officer');
  const [rolePreset, setRolePreset] = useState<Exclude<AdminRoleKey, 'secretariat_admin'>>(
    'receipt_desk_admin'
  );
  const [workScope, setWorkScope] = useState('');
  const [selectedPermissions, setSelectedPermissions] = useState<AdminPermission[]>([
    'record_receipts',
    'view_overview',
  ]);
  const [submitting, setSubmitting] = useState(false);

  // Inline edit state
  const [editingEmail, setEditingEmail] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editDesignation, setEditDesignation] = useState('');
  const [editRole, setEditRole] = useState<AdminRoleKey>('custom_admin');
  const [editWorkScope, setEditWorkScope] = useState('');
  const [editPermissions, setEditPermissions] = useState<AdminPermission[]>([]);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline revoke confirmation state (no window.confirm)
  const [confirmRevokeEmail, setConfirmRevokeEmail] = useState<string | null>(null);
  const [revokingEmail, setRevokingEmail] = useState<string | null>(null);

  const loadGrants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listAdminEmailGrants();
      setGrants(list);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to load authorized admin emails.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGrants();
  }, [loadGrants]);

  const handleSelectRolePreset = (presetKey: Exclude<AdminRoleKey, 'secretariat_admin'>) => {
    setRolePreset(presetKey);
    const preset = ADMIN_ROLE_PRESETS.find((p) => p.key === presetKey);
    if (preset) {
      setSelectedPermissions([...preset.permissions]);
      setDesignation(preset.defaultDesignation);
    }
  };

  const toggleNewPermission = (perm: AdminPermission) => {
    setSelectedPermissions((prev) => {
      const next = prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm];
      return next;
    });
    setRolePreset('custom_admin');
  };

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    const normalizedEmail = email.trim().toLowerCase();
    if (grants.some((g) => g.email.toLowerCase() === normalizedEmail)) {
      setError(
        `${normalizedEmail} is already on the Authorized Admin list. Use "Edit Rights" in the directory to modify their permissions.`
      );
      return;
    }

    setSubmitting(true);

    try {
      const created = await createAdminEmailGrant({
        email,
        displayName,
        designation,
        role: rolePreset,
        permissions: selectedPermissions,
        workScope,
      });

      setGrants((prev) =>
        [...prev.filter((g) => g.email !== created.email), created].sort((a, b) =>
          a.email.localeCompare(b.email)
        )
      );
      setSuccessMsg(
        `Authorized ${created.email} (${created.designation}) with ${created.permissions.length} assigned admin ${
          created.permissions.length === 1 ? 'right' : 'rights'
        }.`
      );
      setEmail('');
      setDisplayName('');
      setWorkScope('');
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to authorize admin email.'));
    } finally {
      setSubmitting(false);
    }
  };

  const startEditing = (grant: AdminEmailGrantRecord) => {
    setEditingEmail(grant.email);
    setEditName(grant.displayName);
    setEditDesignation(grant.designation);
    setEditRole(grant.role);
    setEditWorkScope(grant.workScope || '');
    setEditPermissions([...grant.permissions]);
    setConfirmRevokeEmail(null);
    setError(null);
    setSuccessMsg(null);
  };

  const handleEditRolePreset = (presetKey: Exclude<AdminRoleKey, 'secretariat_admin'>) => {
    setEditRole(presetKey);
    const preset = ADMIN_ROLE_PRESETS.find((p) => p.key === presetKey);
    if (preset) {
      setEditPermissions([...preset.permissions]);
      setEditDesignation(preset.defaultDesignation);
    }
  };

  const toggleEditPermission = (perm: AdminPermission) => {
    setEditPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
    setEditRole('custom_admin');
  };

  const handleSaveEdit = async (targetEmail: string) => {
    setSavingEdit(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await updateAdminEmailGrant(targetEmail, {
        displayName: editName,
        designation: editDesignation,
        role: editRole,
        permissions: editPermissions,
        workScope: editWorkScope,
      });
      setGrants((prev) =>
        prev.map((g) =>
          g.email === targetEmail
            ? {
                ...g,
                displayName: editName.trim(),
                designation: editDesignation.trim(),
                role: editRole,
                permissions: [...editPermissions],
                workScope: editWorkScope.trim(),
                updatedAt: new Date().toISOString(),
              }
            : g
        )
      );
      setEditingEmail(null);
      setSuccessMsg(`Updated assigned admin rights for ${targetEmail}.`);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to update admin rights.'));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleConfirmRevoke = async (targetEmail: string) => {
    setRevokingEmail(targetEmail);
    setError(null);
    setSuccessMsg(null);
    try {
      await revokeAdminEmailGrant(targetEmail);
      setGrants((prev) => prev.filter((g) => g.email !== targetEmail));
      setConfirmRevokeEmail(null);
      setSuccessMsg(`Revoked admin access for ${targetEmail}. They can no longer access admin panels.`);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Unable to revoke admin access.'));
    } finally {
      setRevokingEmail(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Add New Authorized Admin Email & Assign Rights */}
      <form
        onSubmit={handleAddAdmin}
        className="lg:col-span-5 bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-5"
      >
        <div className="border-b border-[#E7E2D8] pb-4 space-y-1">
          <div className="flex items-center gap-2 text-[#14532D]">
            <UserPlus className="w-4 h-4" />
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              Authorize Admin by Email
            </h2>
          </div>
          <p className="text-xs text-[#57534E] leading-relaxed">
            Add an email address and choose the exact admin panels they are permitted to use based
            on their nature of work. Only emails listed here can sign in as admins.
          </p>
        </div>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="new-admin-email" className="block text-xs font-semibold text-[#1C1917]">
              Admin Email Address <span className="text-red-700">*</span>
            </label>
            <input
              id="new-admin-email"
              type="email"
              required
              maxLength={160}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter authorized admin email"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="new-admin-name" className="block text-xs font-semibold text-[#1C1917]">
                Full Name
              </label>
              <input
                id="new-admin-name"
                type="text"
                maxLength={120}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Rajesh Sharma"
                className="w-full px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-admin-designation"
                className="block text-xs font-semibold text-[#1C1917]"
              >
                Designation <span className="text-red-700">*</span>
              </label>
              <input
                id="new-admin-designation"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={designation}
                onChange={(e) => setDesignation(e.target.value)}
                placeholder="e.g. Treasurer, Cash Desk Officer"
                className="w-full px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-admin-role" className="block text-xs font-semibold text-[#1C1917]">
              Nature of Work Preset <span className="text-red-700">*</span>
            </label>
            <select
              id="new-admin-role"
              value={rolePreset}
              onChange={(e) =>
                handleSelectRolePreset(
                  e.target.value as Exclude<AdminRoleKey, 'secretariat_admin'>
                )
              }
              className="w-full px-3 py-2.5 rounded-lg border border-[#D6D3D1] bg-[#FBF9F5] text-sm text-[#1C1917]"
            >
              {ADMIN_ROLE_PRESETS.map((preset) => (
                <option key={preset.key} value={preset.key}>
                  {preset.label}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-[#78716C]">
              {ADMIN_ROLE_PRESETS.find((p) => p.key === rolePreset)?.summary}
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="new-admin-scope" className="block text-xs font-semibold text-[#1C1917]">
              Work Responsibility Note <span className="text-[#78716C] font-normal">(Optional)</span>
            </label>
            <input
              id="new-admin-scope"
              type="text"
              maxLength={160}
              value={workScope}
              onChange={(e) => setWorkScope(e.target.value)}
              placeholder="e.g. Shillong desk receipts only / Audit review for FY 2026-27"
              className="w-full px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-sm text-[#1C1917]"
            />
          </div>

          {/* Granular Permission Checkboxes */}
          <fieldset className="space-y-2.5 pt-2 border-t border-[#E7E2D8]">
            <legend className="text-xs font-semibold uppercase tracking-[0.1em] text-[#14532D]">
              Specific Admin Rights ({selectedPermissions.length} selected)
            </legend>
            <div className="space-y-2">
              {ADMIN_PERMISSION_META.map((perm) => {
                const checked = selectedPermissions.includes(perm.key);
                return (
                  <label
                    key={perm.key}
                    className={`flex items-start gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'border-[#14532D]/40 bg-[#F0F7F2]'
                        : 'border-[#E7E2D8] bg-white hover:bg-[#FBF9F5]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleNewPermission(perm.key)}
                      className="mt-0.5 accent-[#14532D]"
                    />
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[#1C1917]">{perm.label}</div>
                      <div className="text-[11px] text-[#57534E]">{perm.description}</div>
                    </div>
                  </label>
                );
              })}
            </div>
          </fieldset>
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

        {successMsg && (
          <div
            role="status"
            className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900 flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || selectedPermissions.length === 0}
          className="w-full py-2.5 px-4 rounded-xl bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          <span>{submitting ? 'Authorizing Admin...' : 'Grant Admin Access'}</span>
        </button>
      </form>

      {/* Right: Active Authorized Admins Directory */}
      <section className="lg:col-span-7 bg-white border border-[#E7E2D8] rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7E2D8] pb-4">
          <div>
            <h2 className="font-serif text-xl font-semibold text-[#1C1917]">
              Authorized Admin Directory
            </h2>
            <p className="text-xs text-[#57534E] mt-0.5">
              Enforced strictly at login and in Firestore security rules. Changes take effect
              immediately.
            </p>
          </div>
          <span className="text-xs font-mono text-[#57534E] tabular-nums">
            {grants.length + 1} authorized {grants.length + 1 === 1 ? 'account' : 'accounts'}
          </span>
        </div>

        {/* Bootstrapped Primary Super Admin (Always Active) */}
        <div className="rounded-xl border border-[#14532D]/30 bg-[#F0F7F2] p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#14532D] shrink-0" />
              <span className="font-mono text-sm font-bold text-[#14532D]">
                {BOOTSTRAPPED_ADMIN_EMAIL}
              </span>
            </div>
            <span className="text-xs font-semibold text-[#14532D]">
              Primary Super Admin · Permanent
            </span>
          </div>
          <p className="text-xs text-[#44403C]">
            Full permanent authority across all {ALL_ADMIN_PERMISSIONS.length} accounting, receipting,
            organization settings, and admin access panels.
          </p>
        </div>

        {/* Delegated Admin Emails */}
        {loading ? (
          <div className="py-10 text-center text-sm text-[#57534E]">
            Loading authorized admin emails...
          </div>
        ) : grants.length === 0 ? (
          <div className="py-10 text-center space-y-2 border border-dashed border-[#D6D3D1] rounded-xl bg-[#FBF9F5] px-4">
            <Shield className="w-6 h-6 text-[#78716C] mx-auto" />
            <p className="text-sm font-medium text-[#1C1917]">
              No additional admin emails authorized yet
            </p>
            <p className="text-xs text-[#57534E] max-w-md mx-auto">
              Use the form on the left to add an office bearer&apos;s email address and assign exact
              panel rights matching their role (such as Receipt Desk only, Expenditure Officer, or
              Auditor).
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#E7E2D8] border border-[#E7E2D8] rounded-xl overflow-hidden">
            {grants.map((grant) => {
              const isEditing = editingEmail === grant.email;
              const isConfirmingRevoke = confirmRevokeEmail === grant.email;
              const isSelf = grant.email === adminProfile.email.toLowerCase();

              return (
                <li key={grant.email} className="p-4 sm:p-5 bg-white space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-semibold text-sm text-[#1C1917]">
                          {grant.displayName || grant.email}
                        </span>
                        <span className="text-xs text-[#57534E]">{grant.designation}</span>
                      </div>
                      <div className="font-mono text-xs text-[#14532D] break-all">{grant.email}</div>
                      <div className="text-[11px] text-[#78716C]">
                        {getRoleLabel(grant.role)}
                        {grant.workScope ? ` · ${grant.workScope}` : ''}
                      </div>
                    </div>

                    {!isEditing && (
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditing(grant)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#D6D3D1] bg-white hover:bg-[#F5F1E8] text-xs font-medium text-[#1C1917] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>Edit Rights</span>
                        </button>
                        {!isSelf && (
                          <button
                            type="button"
                            onClick={() => setConfirmRevokeEmail(grant.email)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-xs font-medium text-red-800 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Revoke</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Assigned Rights Text Summary (Zero Pills) */}
                  {!isEditing && (
                    <div className="text-xs text-[#44403C] bg-[#FBF9F5] border border-[#F1ECE2] rounded-lg px-3 py-2">
                      <span className="font-semibold text-[#1C1917]">Granted Rights: </span>
                      <span>
                        {grant.permissions.map((p) => getPermissionLabel(p)).join(' · ')}
                      </span>
                    </div>
                  )}

                  {/* Inline Revoke Confirmation */}
                  {isConfirmingRevoke && !isEditing && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-3 flex flex-wrap items-center justify-between gap-3 text-xs text-red-900">
                      <span>
                        Revoke all admin access for <strong className="font-mono">{grant.email}</strong>?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmRevokeEmail(null)}
                          className="px-3 py-1.5 rounded-md border border-[#D6D3D1] bg-white text-[#1C1917] font-medium cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={revokingEmail === grant.email}
                          onClick={() => void handleConfirmRevoke(grant.email)}
                          className="px-3 py-1.5 rounded-md bg-red-700 hover:bg-red-800 text-white font-semibold disabled:opacity-60 cursor-pointer"
                        >
                          {revokingEmail === grant.email ? 'Revoking...' : 'Confirm Revoke'}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Inline Edit Rights Panel */}
                  {isEditing && (
                    <div className="rounded-xl border border-[#14532D]/30 bg-[#FBF9F5] p-4 space-y-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase tracking-wider text-[#14532D]">
                          Edit Assigned Rights
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingEmail(null)}
                          className="text-xs text-[#57534E] hover:text-[#1C1917] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Close</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          maxLength={120}
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          placeholder="Full Name"
                          aria-label="Edit admin full name"
                          className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs text-[#1C1917]"
                        />
                        <input
                          type="text"
                          maxLength={80}
                          value={editDesignation}
                          onChange={(e) => setEditDesignation(e.target.value)}
                          placeholder="Designation"
                          aria-label="Edit admin designation"
                          className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs text-[#1C1917]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <select
                          value={editRole === 'secretariat_admin' ? 'custom_admin' : editRole}
                          onChange={(e) =>
                            handleEditRolePreset(
                              e.target.value as Exclude<AdminRoleKey, 'secretariat_admin'>
                            )
                          }
                          aria-label="Edit role preset"
                          className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs text-[#1C1917]"
                        >
                          {ADMIN_ROLE_PRESETS.map((preset) => (
                            <option key={preset.key} value={preset.key}>
                              {preset.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          maxLength={160}
                          value={editWorkScope}
                          onChange={(e) => setEditWorkScope(e.target.value)}
                          placeholder="Work responsibility note"
                          aria-label="Edit work responsibility note"
                          className="px-3 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs text-[#1C1917]"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {ADMIN_PERMISSION_META.map((perm) => {
                          const checked = editPermissions.includes(perm.key);
                          return (
                            <label
                              key={perm.key}
                              className={`flex items-start gap-2 p-2 rounded-lg border text-xs cursor-pointer ${
                                checked
                                  ? 'border-[#14532D]/40 bg-[#F0F7F2]'
                                  : 'border-[#E7E2D8] bg-white'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleEditPermission(perm.key)}
                                className="mt-0.5 accent-[#14532D]"
                              />
                              <span className="font-medium text-[#1C1917]">{perm.label}</span>
                            </label>
                          );
                        })}
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingEmail(null)}
                          className="px-3.5 py-2 rounded-lg border border-[#D6D3D1] bg-white text-xs font-medium text-[#44403C] cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit || editPermissions.length === 0}
                          onClick={() => void handleSaveEdit(grant.email)}
                          className="px-4 py-2 rounded-lg bg-[#14532D] hover:bg-[#14532D]/90 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingEdit ? 'Saving...' : 'Save Updated Rights'}
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
