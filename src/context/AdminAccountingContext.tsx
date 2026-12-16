import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { User } from 'firebase/auth';
import type {
  AccountingReceipt,
  AdminAccessProfile,
  AdminPermission,
  FinancialYearCounter,
  FundExpenditure,
} from '../types/accounting';
import { fetchAdminOverviewApi } from '../lib/apiClient';
import { formatUserFriendlyError } from '../lib/firebase';
import { getIndianFinancialYear } from '../lib/indianFormat';
import { useOrgProfile } from './OrgProfileContext';

interface AdminAccountingContextValue {
  user: User;
  adminProfile: AdminAccessProfile;
  hasPermission: (permission: AdminPermission) => boolean;
  receipts: AccountingReceipt[];
  expenditures: FundExpenditure[];
  counters: FinancialYearCounter[];
  currentFinancialYear: string;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  appendReceipt: (receipt: AccountingReceipt) => void;
  appendExpenditure: (expenditure: FundExpenditure) => void;
}

const AdminAccountingContext = createContext<AdminAccountingContextValue | null>(null);

export function AdminAccountingProvider({
  user,
  adminProfile,
  children,
}: {
  user: User;
  adminProfile: AdminAccessProfile;
  children: ReactNode;
}) {
  const { setOrgProfile } = useOrgProfile();
  const [receipts, setReceipts] = useState<AccountingReceipt[]>([]);
  const [expenditures, setExpenditures] = useState<FundExpenditure[]>([]);
  const [counters, setCounters] = useState<FinancialYearCounter[]>([]);
  const [currentFinancialYear, setCurrentFinancialYear] = useState<string>(
    getIndianFinancialYear()
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const hasPermission = useCallback(
    (permission: AdminPermission) =>
      adminProfile.isPrimarySuperAdmin || adminProfile.permissions.includes(permission),
    [adminProfile.isPrimarySuperAdmin, adminProfile.permissions]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchAdminOverviewApi(adminProfile.permissions);
      setReceipts(data.receipts);
      setExpenditures(data.expenditures);
      setCounters(data.counters);
      setCurrentFinancialYear(data.currentFinancialYear);
      setOrgProfile(data.orgProfile);
    } catch (err) {
      setError(formatUserFriendlyError(err, 'Failed to load fund accounting data.'));
    } finally {
      setLoading(false);
    }
  }, [adminProfile.permissions, setOrgProfile]);

  useEffect(() => {
    void refresh();
  }, [refresh, user.uid]);

  const appendReceipt = useCallback((receipt: AccountingReceipt) => {
    setReceipts((prev) => [receipt, ...prev.filter((r) => r.id !== receipt.id)]);
    setCounters((prev) => {
      const counterId = `FY${receipt.financialYear}`;
      const match = receipt.receiptNo.match(/\/(\d+)$/);
      const serial = match ? Number(match[1]) : 0;
      const existing = prev.find((c) => c.id === counterId);
      if (existing) {
        return prev.map((c) =>
          c.id === counterId
            ? { ...c, lastReceiptNumber: Math.max(c.lastReceiptNumber, serial) }
            : c
        );
      }
      return [
        ...prev,
        {
          id: counterId,
          financialYear: receipt.financialYear,
          lastReceiptNumber: serial || 1,
          lastVoucherNumber: 0,
          updatedAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  const appendExpenditure = useCallback((expenditure: FundExpenditure) => {
    setExpenditures((prev) => [expenditure, ...prev.filter((e) => e.id !== expenditure.id)]);
    setCounters((prev) => {
      const counterId = `FY${expenditure.financialYear}`;
      const match = expenditure.voucherNo.match(/\/(\d+)$/);
      const serial = match ? Number(match[1]) : 0;
      const existing = prev.find((c) => c.id === counterId);
      if (existing) {
        return prev.map((c) =>
          c.id === counterId
            ? { ...c, lastVoucherNumber: Math.max(c.lastVoucherNumber, serial) }
            : c
        );
      }
      return [
        ...prev,
        {
          id: counterId,
          financialYear: expenditure.financialYear,
          lastReceiptNumber: 0,
          lastVoucherNumber: serial || 1,
          updatedAt: new Date().toISOString(),
        },
      ];
    });
  }, []);

  return (
    <AdminAccountingContext.Provider
      value={{
        user,
        adminProfile,
        hasPermission,
        receipts,
        expenditures,
        counters,
        currentFinancialYear,
        loading,
        error,
        refresh,
        appendReceipt,
        appendExpenditure,
      }}
    >
      {children}
    </AdminAccountingContext.Provider>
  );
}

export function useAdminAccounting(): AdminAccountingContextValue {
  const ctx = useContext(AdminAccountingContext);
  if (!ctx) {
    throw new Error('useAdminAccounting must be used within AdminAccountingProvider');
  }
  return ctx;
}
