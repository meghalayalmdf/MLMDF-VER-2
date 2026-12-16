export type FundCategory =
  | 'General Fund'
  | 'Corpus Fund'
  | 'Education & Welfare'
  | 'Relief & Medical'
  | 'Foreign Contribution (FCRA)';

export const FUND_CATEGORIES: readonly FundCategory[] = [
  'General Fund',
  'Corpus Fund',
  'Education & Welfare',
  'Relief & Medical',
  'Foreign Contribution (FCRA)',
] as const;

export type ReceiptPaymentMode =
  | 'UPI'
  | 'Card'
  | 'NetBanking'
  | 'Cash'
  | 'Cheque'
  | 'NEFT/RTGS/IMPS';

export const RECEIPT_PAYMENT_MODES: readonly ReceiptPaymentMode[] = [
  'UPI',
  'Card',
  'NetBanking',
  'Cash',
  'Cheque',
  'NEFT/RTGS/IMPS',
] as const;

export const MANUAL_RECEIPT_PAYMENT_MODES: readonly ReceiptPaymentMode[] = [
  'Cash',
  'Cheque',
  'NEFT/RTGS/IMPS',
  'UPI',
  'Card',
  'NetBanking',
] as const;

export type PublicContributionPaymentMode =
  | 'UPI'
  | 'NEFT/RTGS/IMPS'
  | 'NetBanking'
  | 'Card';

export const PUBLIC_CONTRIBUTION_PAYMENT_MODES: readonly PublicContributionPaymentMode[] = [
  'UPI',
  'NEFT/RTGS/IMPS',
  'NetBanking',
  'Card',
] as const;

export type ExpenseCategory =
  | 'Program & Welfare'
  | 'Salaries & Honorarium'
  | 'Office & Admin'
  | 'Travel & Logistics'
  | 'Events'
  | 'Utilities & Rent'
  | 'Equipment'
  | 'Other';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = [
  'Program & Welfare',
  'Salaries & Honorarium',
  'Office & Admin',
  'Travel & Logistics',
  'Events',
  'Utilities & Rent',
  'Equipment',
  'Other',
] as const;

export type ExpenditurePaymentMode =
  | 'UPI'
  | 'Bank Transfer (NEFT/RTGS)'
  | 'Cash'
  | 'Cheque'
  | 'Card';

export const EXPENDITURE_PAYMENT_MODES: readonly ExpenditurePaymentMode[] = [
  'UPI',
  'Bank Transfer (NEFT/RTGS)',
  'Cash',
  'Cheque',
  'Card',
] as const;

export type SourceChannel = 'web' | 'mobile' | 'manual_desk';

export const SOURCE_CHANNEL_LABELS: Record<SourceChannel, string> = {
  web: 'Public Website',
  mobile: 'Mobile Web / PWA',
  manual_desk: 'Office Manual Desk',
};

export const SUPPORTED_FOREIGN_CURRENCIES = [
  { code: 'USD', label: 'USD — US Dollar ($)' },
  { code: 'EUR', label: 'EUR — Euro (€)' },
  { code: 'GBP', label: 'GBP — British Pound (£)' },
  { code: 'AUD', label: 'AUD — Australian Dollar (A$)' },
  { code: 'CAD', label: 'CAD — Canadian Dollar (C$)' },
  { code: 'SGD', label: 'SGD — Singapore Dollar (S$)' },
  { code: 'AED', label: 'AED — UAE Dirham' },
  { code: 'CHF', label: 'CHF — Swiss Franc' },
] as const;

export interface OrgProfile {
  organizationName: string;
  tagline: string;
  logoUrl: string;
  registeredAddress: string;
  contactPhone: string;
  officialEmail: string;
  organizationPan: string;
  registration12A: string;
  registration80G: string;
  registrationFCRA: string;
  signatoryName: string;
  signatoryDesignation: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_ORG_PROFILE: OrgProfile = {
  organizationName: 'Meghalaya Linguistic Minority Development Forum',
  tagline: 'Registered Society · Registration No. MLRS/2022/00043 of 2022',
  logoUrl: '/assets/aistudio/LOGO_WITH_WHITE_BACKGROUND_315372e6.png',
  registeredAddress:
    'Shri Gurusingh Sabha, Gurudwara Community Hall, Goraline, Laitumkhrah, Shillong – 793003, Meghalaya',
  contactPhone: '',
  officialEmail: '',
  organizationPan: '',
  registration12A: '',
  registration80G: '',
  registrationFCRA: '',
  signatoryName: 'Hon. General Secretary / Treasurer',
  signatoryDesignation: 'Authorized Signatory',
};

export interface AccountingReceipt {
  id: string;
  receiptNo: string;
  date: string; // ISO timestamp
  financialYear: string; // e.g. "2026-27"
  donorName: string;
  phone: string;
  email: string;
  address: string;
  panNumber: string;
  fundCategory: FundCategory;
  amountINR: number;
  currency: string;
  foreignAmount?: number;
  exchangeRate: number;
  paymentMode: ReceiptPaymentMode;
  referenceNo: string;
  gatewayPaymentId: string;
  sourceChannel: SourceChannel;
  remarks: string;
  createdBy: string;
}

export interface FundExpenditure {
  id: string;
  voucherNo: string;
  date: string; // ISO timestamp
  financialYear: string; // e.g. "2026-27"
  payeeName: string;
  category: ExpenseCategory;
  fundCategory: FundCategory;
  amountINR: number;
  paymentMode: ExpenditurePaymentMode;
  billReference: string;
  remarks: string;
  enteredBy: string;
}

export interface FinancialYearCounter {
  id: string; // e.g. "FY2026-27"
  financialYear: string; // e.g. "2026-27"
  lastReceiptNumber: number;
  lastVoucherNumber: number;
  updatedAt?: string;
}

export type AdminPermission =
  | 'view_overview'
  | 'record_receipts'
  | 'record_expenditures'
  | 'view_ledger'
  | 'manage_settings'
  | 'manage_admins';

export const ALL_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  'view_overview',
  'record_receipts',
  'record_expenditures',
  'view_ledger',
  'manage_settings',
  'manage_admins',
] as const;

export const LEGACY_DEFAULT_ADMIN_PERMISSIONS: readonly AdminPermission[] = [
  'view_overview',
  'record_receipts',
  'record_expenditures',
  'view_ledger',
] as const;

export interface AdminPermissionMeta {
  key: AdminPermission;
  label: string;
  description: string;
  routePath: string;
}

export const ADMIN_PERMISSION_META: readonly AdminPermissionMeta[] = [
  {
    key: 'record_receipts',
    label: 'Record Payments & Issue Money Receipts',
    description: 'Enter payments received and auto-generate sequential A4 money receipts.',
    routePath: '/accounts/new-receipt',
  },
  {
    key: 'view_overview',
    label: 'Accounting Dashboard Overview',
    description: 'View KPI totals, fund balances, payment-mode breakdowns, and recent activity.',
    routePath: '/accounts',
  },
  {
    key: 'record_expenditures',
    label: 'Record Expenditures & Vouchers',
    description: 'Log outgoing expenses and auto-generate sequential expenditure vouchers.',
    routePath: '/accounts/new-expenditure',
  },
  {
    key: 'view_ledger',
    label: 'Full Ledger, Daybook & CSV Export',
    description: 'Search/filter combined daybook, receipts, expenditures, and export Excel/Tally CSV.',
    routePath: '/accounts/ledger',
  },
  {
    key: 'manage_settings',
    label: 'Organization & Receipt Settings',
    description: 'Update organization name, logo, address, PAN/12A/80G/FCRA, and signatory.',
    routePath: '/accounts/settings',
  },
  {
    key: 'manage_admins',
    label: 'Admin Access Control (Super Admin)',
    description: 'Add authorized admin emails, assign work-nature rights, edit, or revoke access.',
    routePath: '/accounts/admins',
  },
] as const;

export type AdminRoleKey =
  | 'super_admin'
  | 'treasurer_admin'
  | 'receipt_desk_admin'
  | 'expenditure_admin'
  | 'accounts_auditor'
  | 'custom_admin'
  | 'secretariat_admin';

export interface AdminRolePreset {
  key: Exclude<AdminRoleKey, 'secretariat_admin'>;
  label: string;
  defaultDesignation: string;
  summary: string;
  permissions: AdminPermission[];
}

export const ADMIN_ROLE_PRESETS: readonly AdminRolePreset[] = [
  {
    key: 'receipt_desk_admin',
    label: 'Receipt & Cash Desk Admin',
    defaultDesignation: 'Receipt Desk Officer',
    summary: 'Records incoming payments and generates sequential money receipts.',
    permissions: ['record_receipts', 'view_overview'],
  },
  {
    key: 'expenditure_admin',
    label: 'Expenditure & Voucher Admin',
    defaultDesignation: 'Expenditure Officer',
    summary: 'Records outgoing expenses/vouchers and reviews ledger daybooks.',
    permissions: ['record_expenditures', 'view_overview', 'view_ledger'],
  },
  {
    key: 'accounts_auditor',
    label: 'Accounts & Audit Reviewer (Read-Only)',
    defaultDesignation: 'Internal Auditor',
    summary: 'Views financial overview, searches ledger/daybook, and exports CSV reports.',
    permissions: ['view_overview', 'view_ledger'],
  },
  {
    key: 'treasurer_admin',
    label: 'Full Accounting Admin (Treasurer)',
    defaultDesignation: 'Treasurer',
    summary: 'Full receipts, expenditures, ledger, and organization settings access.',
    permissions: [
      'view_overview',
      'record_receipts',
      'record_expenditures',
      'view_ledger',
      'manage_settings',
    ],
  },
  {
    key: 'super_admin',
    label: 'Super Admin (All Rights + Admin Control)',
    defaultDesignation: 'Super Admin',
    summary: 'Complete access to all accounting panels and admin email authorization.',
    permissions: [
      'view_overview',
      'record_receipts',
      'record_expenditures',
      'view_ledger',
      'manage_settings',
      'manage_admins',
    ],
  },
  {
    key: 'custom_admin',
    label: 'Custom Role (Pick Exact Rights)',
    defaultDesignation: 'Authorized Admin',
    summary: 'Select any custom combination of rights tailored to specific duties.',
    permissions: ['record_receipts'],
  },
] as const;

export interface AdminEmailGrantRecord {
  email: string;
  displayName: string;
  designation: string;
  role: AdminRoleKey;
  permissions: AdminPermission[];
  workScope?: string;
  addedByEmail: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AdminAccessProfile {
  authorized: boolean;
  reason?: 'not_signed_in' | 'email_unverified' | 'not_allowlisted';
  email: string;
  displayName: string;
  designation: string;
  role: AdminRoleKey | 'primary_super_admin' | 'unauthorized';
  isPrimarySuperAdmin: boolean;
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  workScope?: string;
}
