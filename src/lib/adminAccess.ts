import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  ALL_ADMIN_PERMISSIONS,
  LEGACY_DEFAULT_ADMIN_PERMISSIONS,
  type AdminAccessProfile,
  type AdminEmailGrantRecord,
  type AdminPermission,
  type AdminRoleKey,
} from '../types/accounting';

const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

function normalizeTimestamp(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as Timestamp).toDate === 'function') {
    return (value as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

export function normalizeAdminPermissions(raw: unknown): AdminPermission[] {
  if (!Array.isArray(raw)) {
    return [...LEGACY_DEFAULT_ADMIN_PERMISSIONS];
  }
  const valid = raw.filter(
    (item): item is AdminPermission =>
      typeof item === 'string' &&
      (ALL_ADMIN_PERMISSIONS as readonly string[]).includes(item)
  );
  const unique = Array.from(new Set(valid));
  return unique.length > 0 ? unique : [...LEGACY_DEFAULT_ADMIN_PERMISSIONS];
}

export async function resolveAdminAccessForUser(user: User | null): Promise<AdminAccessProfile> {
  if (!user || !user.email) {
    return {
      authorized: false,
      reason: 'not_signed_in',
      email: '',
      displayName: '',
      designation: '',
      role: 'unauthorized',
      isPrimarySuperAdmin: false,
      isSuperAdmin: false,
      permissions: [],
    };
  }

  const email = user.email.trim().toLowerCase();

  if (!user.emailVerified) {
    return {
      authorized: false,
      reason: 'email_unverified',
      email,
      displayName: user.displayName || email,
      designation: '',
      role: 'unauthorized',
      isPrimarySuperAdmin: false,
      isSuperAdmin: false,
      permissions: [],
    };
  }

  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return {
      authorized: true,
      email,
      displayName: user.displayName || 'Primary Super Admin',
      designation: 'Primary Super Admin',
      role: 'primary_super_admin',
      isPrimarySuperAdmin: true,
      isSuperAdmin: true,
      permissions: [...ALL_ADMIN_PERMISSIONS],
      workScope: 'Full institutional authority over all accounting modules and admin permissions',
    };
  }

  const path = `admin_emails/${email}`;
  try {
    const snap = await getDoc(doc(db, 'admin_emails', email));
    if (!snap.exists()) {
      return {
        authorized: false,
        reason: 'not_allowlisted',
        email,
        displayName: user.displayName || email,
        designation: '',
        role: 'unauthorized',
        isPrimarySuperAdmin: false,
        isSuperAdmin: false,
        permissions: [],
      };
    }

    const data = snap.data() as Record<string, unknown>;
    const permissions = normalizeAdminPermissions(data.permissions);
    const role = (typeof data.role === 'string' ? data.role : 'secretariat_admin') as AdminRoleKey;

    return {
      authorized: true,
      email,
      displayName:
        (typeof data.displayName === 'string' && data.displayName.trim()) ||
        user.displayName ||
        email,
      designation:
        (typeof data.designation === 'string' && data.designation.trim()) ||
        'Authorized Admin',
      role,
      isPrimarySuperAdmin: false,
      isSuperAdmin: permissions.includes('manage_admins'),
      permissions,
      workScope: typeof data.workScope === 'string' ? data.workScope : undefined,
    };
  } catch (err) {
    // Permission denied means user's email is not authorized or cannot read admin_emails
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('permission-denied') || msg.includes('PERMISSION_DENIED')) {
      return {
        authorized: false,
        reason: 'not_allowlisted',
        email,
        displayName: user.displayName || email,
        designation: '',
        role: 'unauthorized',
        isPrimarySuperAdmin: false,
        isSuperAdmin: false,
        permissions: [],
      };
    }
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function listAdminEmailGrants(): Promise<AdminEmailGrantRecord[]> {
  try {
    const snap = await getDocs(collection(db, 'admin_emails'));
    const grants: AdminEmailGrantRecord[] = snap.docs.map((docSnap) => {
      const data = docSnap.data() as Record<string, unknown>;
      return {
        email: (typeof data.email === 'string' ? data.email : docSnap.id).toLowerCase(),
        displayName: typeof data.displayName === 'string' ? data.displayName : '',
        designation: typeof data.designation === 'string' ? data.designation : 'Authorized Admin',
        role: (typeof data.role === 'string' ? data.role : 'secretariat_admin') as AdminRoleKey,
        permissions: normalizeAdminPermissions(data.permissions),
        workScope: typeof data.workScope === 'string' ? data.workScope : '',
        addedByEmail: typeof data.addedByEmail === 'string' ? data.addedByEmail : BOOTSTRAPPED_ADMIN_EMAIL,
        createdAt: normalizeTimestamp(data.createdAt),
        updatedAt: data.updatedAt ? normalizeTimestamp(data.updatedAt) : undefined,
      };
    });

    return grants.sort((a, b) => a.email.localeCompare(b.email));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_emails');
  }
}

export interface UpsertAdminEmailGrantInput {
  email: string;
  displayName: string;
  designation: string;
  role: AdminRoleKey;
  permissions: AdminPermission[];
  workScope?: string;
}

export async function createAdminEmailGrant(
  input: UpsertAdminEmailGrantInput
): Promise<AdminEmailGrantRecord> {
  const email = input.email.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email) || email.length < 5 || email.length > 160) {
    throw new Error('Please enter a valid email address.');
  }
  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('The Primary Super Admin account already holds permanent full access.');
  }
  const designation = input.designation.trim();
  if (designation.length < 2 || designation.length > 80) {
    throw new Error('Designation / nature of work title must be between 2 and 80 characters.');
  }
  const permissions = Array.from(
    new Set(
      input.permissions.filter((p): p is AdminPermission =>
        (ALL_ADMIN_PERMISSIONS as readonly string[]).includes(p)
      )
    )
  );
  if (permissions.length === 0) {
    throw new Error('Select at least one admin right for this email address.');
  }

  const currentEmail = auth.currentUser?.email?.trim().toLowerCase();
  if (!currentEmail) {
    throw new Error('You must be signed in as an authorized Super Admin.');
  }

  const nowIso = new Date().toISOString();
  const record: AdminEmailGrantRecord = {
    email,
    displayName: input.displayName.trim().slice(0, 120),
    designation,
    role: input.role,
    permissions,
    workScope: (input.workScope || '').trim().slice(0, 160),
    addedByEmail: currentEmail,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const docRef = doc(db, 'admin_emails', email);
  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      throw new Error(
        `${email} is already on the Authorized Admin list. Use "Edit Rights" in the directory to modify their permissions.`
      );
    }
    await setDoc(docRef, record);
    return record;
  } catch (err) {
    if (err instanceof Error && err.message.includes('already on the Authorized Admin list')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.CREATE, `admin_emails/${email}`);
  }
}

export async function updateAdminEmailGrant(
  emailKey: string,
  updates: Omit<UpsertAdminEmailGrantInput, 'email'>
): Promise<void> {
  const email = emailKey.trim().toLowerCase();
  if (!EMAIL_PATTERN.test(email)) {
    throw new Error('Invalid admin email identifier.');
  }
  const designation = updates.designation.trim();
  if (designation.length < 2 || designation.length > 80) {
    throw new Error('Designation must be between 2 and 80 characters.');
  }
  const permissions = Array.from(
    new Set(
      updates.permissions.filter((p): p is AdminPermission =>
        (ALL_ADMIN_PERMISSIONS as readonly string[]).includes(p)
      )
    )
  );
  if (permissions.length === 0) {
    throw new Error('An admin must have at least one active right assigned.');
  }

  try {
    await updateDoc(doc(db, 'admin_emails', email), {
      displayName: updates.displayName.trim().slice(0, 120),
      designation,
      role: updates.role,
      permissions,
      workScope: (updates.workScope || '').trim().slice(0, 160),
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admin_emails/${email}`);
  }
}

export async function revokeAdminEmailGrant(emailKey: string): Promise<void> {
  const email = emailKey.trim().toLowerCase();
  if (email === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    throw new Error('The Primary Super Admin cannot be revoked.');
  }
  try {
    await deleteDoc(doc(db, 'admin_emails', email));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admin_emails/${email}`);
  }
}
