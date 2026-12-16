import type { Timestamp } from 'firebase/firestore';

export const OFFICIAL_REG_NO = 'Registration No. MLRS/2022/00043 of 2022';
export const OFFICIAL_ADDRESS =
  'Shri Gurusingh Sabha, Gurudwara Community Hall, Goraline, Laitumkhrah, Shillong – 793003, Meghalaya';
export const MLMDF_LOGO_URL = '/assets/aistudio/LOGO_WITH_WHITE_BACKGROUND_315372e6.png';
export const MLMDF_UPI_QR_URL = '/assets/aistudio/mlmdf-upi-qr.jpg';
export const MLMDF_SAMPLE_PDF_URL = '/assets/aistudio/MLMDF_MEMBERSHIP_FORM-1_621c5e5c.pdf';
export const ANNUAL_AUTOPAY_AMOUNT = 300;
export const ANNUAL_AUTOPAY_SCHEDULE = '1st January every year';

export type MembershipType = 'YEARLY_300' | 'LIFETIME_10000' | 'ORDINARY_100';
export type SelectableMembershipType = 'YEARLY_300' | 'LIFETIME_10000';
export type CwcStatus = 'pending_cwc_approval' | 'approved';
export type MembershipStatus = 'active' | 'suspended';
export type PaymentMethod = 'UPI_AUTOPAY' | 'ENACH_BANK' | 'CARD_SI';
export type PaymentMode =
  | 'UPI'
  | 'UPI_QR'
  | 'UPI_AUTOPAY'
  | 'ENACH_BANK'
  | 'NET_BANKING'
  | 'CARD_SI'
  | 'CASH'
  | 'CHEQUE';
export type DonationPaymentMode = 'UPI_QR' | 'UPI' | 'NET_BANKING' | 'CASH' | 'CHEQUE';
export type MandateStatus = 'active' | 'paused' | 'cancelled';
export type ReceiptPurpose =
  | 'INITIAL_MEMBERSHIP'
  | 'YEARLY_MEMBERSHIP'
  | 'LIFETIME_MEMBERSHIP'
  | 'ANNUAL_AUTO_RENEWAL'
  | 'VOLUNTARY_DONATION'
  | 'CASH_DONATION';
export type DonationCause =
  | 'GENERAL_FUND'
  | 'EDUCATION_SCHOLARSHIP'
  | 'LEGAL_AID_ADVOCACY'
  | 'CULTURAL_HERITAGE'
  | 'COMMUNITY_RELIEF';
export type ReceiptStatus = 'ISSUED' | 'VOIDED';

export interface MembershipTierInfo {
  type: MembershipType;
  label: string;
  shortLabel: string;
  admissionFee: number;
  subscriptionFee: number;
  totalPayable: number;
  amountInWords: string;
  purpose: ReceiptPurpose;
  description: string;
}

export const MEMBERSHIP_TIERS: Record<MembershipType, MembershipTierInfo> = {
  YEARLY_300: {
    type: 'YEARLY_300',
    label: 'Annual Membership — Rs. 300/- (with Automatic ₹300 AutoPay on 1st January)',
    shortLabel: 'Annual Member (₹300/yr)',
    admissionFee: 0,
    subscriptionFee: 300,
    totalPayable: 300,
    amountInWords: 'Rupees Three Hundred Only',
    purpose: 'YEARLY_MEMBERSHIP',
    description:
      'Rs. 300/- today plus automatic Rs. 300/- annual AutoPay deducted on 1st January every year.',
  },
  LIFETIME_10000: {
    type: 'LIFETIME_10000',
    label: 'Lifetime Membership — Rs. 10,000/- (One-Time)',
    shortLabel: 'Lifetime Member (₹10,000)',
    admissionFee: 0,
    subscriptionFee: 10000,
    totalPayable: 10000,
    amountInWords: 'Rupees Ten Thousand Only',
    purpose: 'LIFETIME_MEMBERSHIP',
    description: 'One-time Lifetime Membership subscription of Rs. 10,000/- with no annual dues.',
  },
  ORDINARY_100: {
    type: 'ORDINARY_100',
    label: 'Legacy Ordinary Membership',
    shortLabel: 'Ordinary Member',
    admissionFee: 100,
    subscriptionFee: 0,
    totalPayable: 100,
    amountInWords: 'Rupees One Hundred Only',
    purpose: 'INITIAL_MEMBERSHIP',
    description: 'Legacy admission record.',
  },
};

export interface Membership {
  userId: string;
  membershipNumber: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  occupation: string;
  address: string;
  district: string;
  pincode: string;
  linguisticCommunity: string;
  epicNumber: string;
  epicCopyAttached: boolean;
  photoAttached: boolean;
  membershipType: MembershipType;
  admissionFeeInr: number;
  subscriptionFeeInr: number;
  place: string;
  signatureName: string;
  cwcStatus: CwcStatus;
  status: MembershipStatus;
  autoRenewEnabled: boolean;
  joinedDate: string;
  validUntil: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AutoDeductMandate {
  mandateId: string;
  userId: string;
  memberId: string;
  membershipNumber: string;
  memberName: string;
  amountInr: number;
  frequency: 'ANNUAL';
  paymentMethod: PaymentMethod;
  paymentIdentifier: string;
  bankOrAppName: string;
  umrn: string;
  status: MandateStatus;
  nextDebitDate: string;
  lastDebitDate: string;
  totalCyclesCompleted: number;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface MoneyReceipt {
  receiptId: string;
  receiptNumber: string;
  userId: string;
  memberId: string;
  membershipNumber: string;
  memberName: string;
  memberEmail: string;
  memberPhone: string;
  district: string;
  linguisticCommunity: string;
  amountInr: number;
  amountInWords: string;
  purpose: ReceiptPurpose;
  financialYear: string;
  paymentMode: PaymentMode;
  transactionRef: string;
  mandateUmrn: string;
  status: ReceiptStatus;
  validFrom: string;
  validUntil: string;
  issuedAt: Timestamp | null;
  // Optional fields populated for serially numbered Donation Money Receipts
  receiptKind?: 'MEMBERSHIP' | 'DONATION';
  serialNumber?: number;
  donorAddress?: string;
  donorPan?: string;
  donationCauseLabel?: string;
  issuedByRole?: 'SELF_ONLINE' | 'ADMIN_CASH_DESK';
  issuedByEmail?: string;
  remarks?: string;
}

export interface DonationReceipt {
  donationId: string;
  serialNumber: number;
  receiptNumber: string;
  userId: string;
  donorName: string;
  donorEmail: string;
  donorPhone: string;
  donorAddress: string;
  district: string;
  donorPan: string;
  amountInr: number;
  amountInWords: string;
  donationCause: DonationCause;
  paymentMode: DonationPaymentMode;
  transactionRef: string;
  financialYear: string;
  donationDate: string;
  issuedByRole: 'SELF_ONLINE' | 'ADMIN_CASH_DESK';
  issuedByEmail: string;
  remarks: string;
  status: ReceiptStatus;
  createdAt: Timestamp | null;
}

export interface ReceiptVerification {
  receiptId: string;
  receiptNumber: string;
  userId: string;
  maskedMemberName: string;
  membershipNumber: string;
  amountInr: number;
  purpose: ReceiptPurpose;
  financialYear: string;
  issuedDate: string;
  status: ReceiptStatus;
  createdAt: Timestamp | null;
}

export type NotificationMandateState = 'active' | 'paused' | 'missing';
export type NotificationChannel = 'IN_APP_AUTO' | 'ADMIN_DISPATCH';
export type NotificationStatus = 'unread' | 'acknowledged' | 'resolved';

export interface MembershipNotification {
  notificationId: string;
  userId: string;
  memberId: string;
  membershipNumber: string;
  memberName: string;
  memberEmail: string;
  validUntil: string;
  daysUntilExpiry: number;
  mandateStatus: NotificationMandateState;
  title: string;
  message: string;
  channel: NotificationChannel;
  status: NotificationStatus;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface AdminEmailGrant {
  email: string;
  displayName: string;
  designation: string;
  role: 'secretariat_admin';
  addedByEmail: string;
  createdAt: Timestamp | null;
}

export type AnnouncementCategory =
  | 'ANNOUNCEMENT'
  | 'NEWSLETTER'
  | 'EVENT_NOTICE'
  | 'RENEWAL_CIRCULAR';

export type EmailDeliveryMode = 'BCC_BATCH' | 'INDIVIDUAL_PERSONALIZED';

export interface EmailAnnouncement {
  announcementId: string;
  subject: string;
  category: AnnouncementCategory;
  messagePreview: string;
  audienceLabel: string;
  districtFilter: string;
  deliveryMode: EmailDeliveryMode;
  recipientCount: number;
  sentCount: number;
  failedCount: number;
  senderUid: string;
  senderEmail: string;
  createdAt: Timestamp | null;
}

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  ANNOUNCEMENT: 'Official Announcement',
  NEWSLETTER: 'Forum Newsletter',
  EVENT_NOTICE: 'Meeting / Event Notice',
  RENEWAL_CIRCULAR: 'Membership & AutoPay Circular',
};

export const MEGHALAYA_DISTRICTS: readonly string[] = [
  'East Khasi Hills',
  'West Khasi Hills',
  'South West Khasi Hills',
  'Eastern West Khasi Hills',
  'Ri-Bhoi',
  'West Jaintia Hills',
  'East Jaintia Hills',
  'West Garo Hills',
  'East Garo Hills',
  'North Garo Hills',
  'South Garo Hills',
  'South West Garo Hills',
];

export const LINGUISTIC_COMMUNITIES: readonly string[] = [
  'Bengali',
  'Nepali',
  'Hindi',
  'Assamese',
  'Bihari / Bhojpuri / Maithili',
  'Marwari / Rajasthani',
  'Punjabi',
  'Manipuri / Meitei',
  'Bodo',
  'Koch',
  'Hajong',
  'Rabha',
];

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  UPI_AUTOPAY: 'UPI AutoPay Mandate',
  ENACH_BANK: 'e-NACH Bank Account Mandate',
  CARD_SI: 'Card Standing Instruction',
};

export const PAYMENT_MODE_LABELS: Record<PaymentMode, string> = {
  UPI_QR: 'Official MLMDF UPI QR (Bank of Baroda)',
  UPI: 'UPI Instant Payment',
  UPI_AUTOPAY: 'UPI AutoPay (1st Jan Annual)',
  ENACH_BANK: 'e-NACH Bank Auto-Debit (1st Jan)',
  NET_BANKING: 'Net Banking / NEFT / IMPS',
  CARD_SI: 'Card Standing Instruction (1st Jan)',
  CASH: 'Cash Payment (MLMDF Secretariat Counter)',
  CHEQUE: 'Account Payee Cheque / Demand Draft',
};

export const RECEIPT_PURPOSE_LABELS: Record<ReceiptPurpose, string> = {
  INITIAL_MEMBERSHIP: 'Annual Membership Subscription (Rs. 300/-)',
  YEARLY_MEMBERSHIP: 'Annual Membership Subscription (Rs. 300/-)',
  LIFETIME_MEMBERSHIP: 'Lifetime Membership Subscription (Rs. 10,000/-)',
  ANNUAL_AUTO_RENEWAL: 'Annual 1st January AutoPay Contribution (Rs. 300/-)',
  VOLUNTARY_DONATION: 'Voluntary Donation to MLMDF Welfare Fund',
  CASH_DONATION: 'Cash Donation to MLMDF Welfare Fund (Secretariat Counter)',
};

export const DONATION_CAUSE_LABELS: Record<DonationCause, string> = {
  GENERAL_FUND: 'General Forum Development Fund',
  EDUCATION_SCHOLARSHIP: 'Mother-Tongue Education & Student Scholarships',
  LEGAL_AID_ADVOCACY: 'Constitutional Safeguards & Legal Aid Cell',
  CULTURAL_HERITAGE: 'Linguistic & Cultural Heritage Preservation',
  COMMUNITY_RELIEF: 'Community Welfare & Emergency Relief Fund',
};
