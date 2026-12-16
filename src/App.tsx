import { Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { PublicHomePage } from './pages/PublicHomePage';
import { PublicContributePage } from './pages/PublicContributePage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { ReceiptViewPage } from './pages/ReceiptViewPage';
import { VoucherViewPage } from './pages/VoucherViewPage';
import { DocumentPreviewPage } from './pages/DocumentPreviewPage';
import { VerifyReceiptPage } from './pages/VerifyReceiptPage';
import {
  AccountsIndexRoute,
  AccountsLayout,
  RequireAdminPermission,
} from './pages/AccountsLayout';
import { ManualReceiptPage } from './pages/ManualReceiptPage';
import { ExpenditureEntryPage } from './pages/ExpenditureEntryPage';
import { LedgerPage } from './pages/LedgerPage';
import { OrgSettingsPage } from './pages/OrgSettingsPage';
import { AdminAccessPage } from './pages/AdminAccessPage';

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<PublicHomePage />} />
        <Route path="/contribute" element={<PublicContributePage />} />
        <Route path="/admin-login" element={<AdminLoginPage />} />
        <Route path="/verify" element={<VerifyReceiptPage />} />
        <Route path="/preview" element={<DocumentPreviewPage />} />
        <Route path="/receipt/*" element={<ReceiptViewPage />} />
        <Route path="/voucher/*" element={<VoucherViewPage />} />

        <Route path="/accounts" element={<AccountsLayout />}>
          <Route index element={<AccountsIndexRoute />} />
          <Route
            path="new-receipt"
            element={
              <RequireAdminPermission permission="record_receipts">
                <ManualReceiptPage />
              </RequireAdminPermission>
            }
          />
          <Route
            path="new-expenditure"
            element={
              <RequireAdminPermission permission="record_expenditures">
                <ExpenditureEntryPage />
              </RequireAdminPermission>
            }
          />
          <Route
            path="ledger"
            element={
              <RequireAdminPermission permission="view_ledger">
                <LedgerPage />
              </RequireAdminPermission>
            }
          />
          <Route
            path="settings"
            element={
              <RequireAdminPermission permission="manage_settings">
                <OrgSettingsPage />
              </RequireAdminPermission>
            }
          />
          <Route
            path="admins"
            element={
              <RequireAdminPermission permission="manage_admins">
                <AdminAccessPage />
              </RequireAdminPermission>
            }
          />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
