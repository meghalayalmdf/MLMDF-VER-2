import type { SourceChannel } from '../types/accounting';

/**
 * Normalizes a date input (including bare "YYYY-MM-DD" HTML date values) into an ISO string.
 * Bare calendar dates are anchored to 12:00:00+05:30 (midday IST) so they never shift across
 * midnight on 31 March / 01 April regardless of client or server timezone.
 */
export function normalizeAccountingDateIso(dateInput?: Date | string): string {
  if (dateInput instanceof Date) {
    return Number.isNaN(dateInput.getTime()) ? new Date().toISOString() : dateInput.toISOString();
  }
  if (typeof dateInput === 'string') {
    const trimmed = dateInput.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
      const anchored = new Date(`${trimmed}T12:00:00+05:30`);
      if (!Number.isNaN(anchored.getTime())) {
        return anchored.toISOString();
      }
    }
    if (trimmed) {
      const parsed = new Date(trimmed);
      if (!Number.isNaN(parsed.getTime())) {
        return parsed.toISOString();
      }
    }
  }
  return new Date().toISOString();
}

/**
 * Computes the Indian Financial Year (01 April to 31 March) in "YYYY-YY" format.
 * Example: 2026-04-01 -> "2026-27", 2027-03-31 -> "2026-27", 2027-04-01 -> "2027-28".
 * Uses IST (Asia/Kolkata) calendar date so midnight transitions match Indian accounting dates.
 */
export function getIndianFinancialYear(dateInput: Date | string = new Date()): string {
  const iso = normalizeAccountingDateIso(dateInput);
  const safeDate = new Date(iso);

  // Convert to IST (+05:30)
  const istOffsetMs = 5.5 * 60 * 60 * 1000;
  const istDate = new Date(safeDate.getTime() + istOffsetMs);
  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth(); // 0 = Jan, 3 = Apr

  const startYear = month >= 3 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

/**
 * Formats an Indian Financial Year code ("2026-27") as "01 Apr 2026 – 31 Mar 2027".
 */
export function formatFinancialYearPeriod(financialYear: string): string {
  const match = financialYear.trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return financialYear;
  const startYear = Number(match[1]);
  const endYear = startYear + 1;
  return `01 Apr ${startYear} – 31 Mar ${endYear}`;
}

export function getCounterDocId(financialYear: string): string {
  return `FY${financialYear}`;
}

export function formatReceiptNo(financialYear: string, serialNumber: number): string {
  const padded = String(serialNumber).padStart(4, '0');
  return `RCPT/${financialYear}/${padded}`;
}

export function formatVoucherNo(financialYear: string, serialNumber: number): string {
  const padded = String(serialNumber).padStart(4, '0');
  return `VCH/${financialYear}/${padded}`;
}

/**
 * Formats an amount in strict Indian numbering system (en-IN): e.g., ₹1,25,000.00
 */
export function formatINR(amount: number, showDecimals = true): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(safe);
}

/**
 * Formats an amount in Indian grouping without currency symbol (useful for CSV/tables).
 */
export function formatIndianNumber(amount: number, decimals = 2): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function convertBelowThousand(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) {
    const t = Math.floor(n / 10);
    const o = n % 10;
    return o ? `${TENS[t]}-${ONES[o]}` : TENS[t];
  }
  const h = Math.floor(n / 100);
  const rem = n % 100;
  return rem ? `${ONES[h]} Hundred ${convertBelowThousand(rem)}` : `${ONES[h]} Hundred`;
}

function convertIntegerToIndianWords(n: number): string {
  if (n === 0) return 'Zero';

  const parts: string[] = [];
  let remaining = Math.floor(n);

  const crores = Math.floor(remaining / 10000000);
  if (crores > 0) {
    parts.push(`${convertIntegerToIndianWords(crores)} Crore`);
    remaining %= 10000000;
  }

  const lakhs = Math.floor(remaining / 100000);
  if (lakhs > 0) {
    parts.push(`${convertBelowThousand(lakhs)} Lakh`);
    remaining %= 100000;
  }

  const thousands = Math.floor(remaining / 1000);
  if (thousands > 0) {
    parts.push(`${convertBelowThousand(thousands)} Thousand`);
    remaining %= 1000;
  }

  if (remaining > 0) {
    parts.push(convertBelowThousand(remaining));
  }

  return parts.join(' ');
}

/**
 * Converts a numeric INR value into formal Indian English words (Lakhs & Crores).
 * Example: 125000 -> "Rupees One Lakh Twenty-Five Thousand Only"
 */
export function numberToIndianWords(amount: number): string {
  const safe = Math.max(0, Number.isFinite(amount) ? amount : 0);
  const totalPaise = Math.round(safe * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;

  if (rupees === 0 && paise === 0) {
    return 'Rupees Zero Only';
  }

  const rupeeWords = rupees > 0 ? `Rupees ${convertIntegerToIndianWords(rupees)}` : '';
  const paiseWords = paise > 0 ? `${convertBelowThousand(paise)} Paise` : '';

  if (rupeeWords && paiseWords) {
    return `${rupeeWords} and ${paiseWords} Only`;
  }
  if (rupeeWords) {
    return `${rupeeWords} Only`;
  }
  return `${paiseWords} Only`;
}

/**
 * Formats an ISO date string into standard Indian display format (DD MMM YYYY).
 */
export function formatIndianDate(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

/**
 * Formats an ISO date string into DD-MM-YYYY for Tally/Excel CSV compatibility.
 */
export function formatDateForCsv(isoDate: string): string {
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return isoDate;
  const parts = new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).formatToParts(date);
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  return `${day}-${month}-${year}`;
}

/**
 * Escapes CSV cell values safely, neutralizing spreadsheet formula injection (=, +, -, @, tab, CR).
 */
export function escapeCsvCell(value: string | number | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const formulaNeutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(formulaNeutralized)) {
    return `"${formulaNeutralized.replace(/"/g, '""')}"`;
  }
  return formulaNeutralized;
}

export function normalizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function isValidIndianMobile(phone: string): boolean {
  const normalized = normalizeIndianPhone(phone);
  return /^[6-9][0-9]{9}$/.test(normalized);
}

export function isValidPanNumber(pan: string): boolean {
  if (!pan.trim()) return true; // Optional
  return /^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan.trim().toUpperCase());
}

/**
 * Client-side mobile vs web channel detection.
 */
export function detectClientSourceChannel(): Extract<SourceChannel, 'web' | 'mobile'> {
  if (typeof window === 'undefined') return 'web';
  const isStandalone =
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  const isSmallViewport = window.innerWidth < 768;
  const isMobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    navigator.userAgent
  );
  return isStandalone || isSmallViewport || isMobileUa ? 'mobile' : 'web';
}

export function getIndianDateKey(input: Date | string = new Date()): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function getIndianYearMonth(input: Date | string = new Date()): string {
  const dateKey = getIndianDateKey(input);
  return dateKey ? dateKey.slice(0, 7) : '';
}

export function getTodayInputDate(): string {
  return getIndianDateKey(new Date());
}

export function roundINR(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  const rounded = Math.round(amount * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function getSafeTimestamp(isoDate: string): number {
  const ts = new Date(isoDate).getTime();
  return Number.isFinite(ts) ? ts : 0;
}

export function isSafeLogoUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (/^\/[^/\s].*$/.test(trimmed)) return true;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}
