import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './components/AuthContext';
import { ToastProvider } from './components/Toast';
import { Layout } from './components/Layout';
import { getPermissions } from './utils/permissions';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/DashboardPage';
import { AccountsPage } from './pages/AccountsPage';
import { TransactionsPage } from './pages/TransactionsPage';
import { BeneficiariesPage } from './pages/BeneficiariesPage';
import { FraudDetectionPage } from './pages/FraudDetectionPage';
import { OtpVerificationPage } from './pages/OtpVerificationPage';
import { ReviewRequestsPage } from './pages/ReviewRequestsPage';
import { ReportsPage } from './pages/ReportsPage';
import { CasesPage } from './pages/CasesPage';
import { ReversalsPage } from './pages/ReversalsPage';
import { SimulationPage } from './pages/SimulationPage';
import { DsaPage } from './pages/DsaPage';
import { AuditLogsPage } from './pages/AuditLogsPage';
import { UsersPage } from './pages/UsersPage';
import { SettingsPage } from './pages/SettingsPage';

const RequireAuth: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
};

const RequireRole: React.FC<{ allowed: boolean; children: React.ReactNode }> = ({
  allowed,
  children,
}) => {
  if (!allowed) return <Navigate to="/" replace />;
  return <>{children}</>;
};

const AppRoutes: React.FC = () => {
  const { user, canAccessDemoMode } = useAuth();
  const perms = getPermissions(user?.role);
  const isCustomer = user?.role === 'CUSTOMER';

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <LoginPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <DashboardPage />
          </RequireAuth>
        }
      />
      <Route
        path="/accounts"
        element={
          <RequireAuth>
            <AccountsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/transactions"
        element={
          <RequireAuth>
            <TransactionsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/beneficiaries"
        element={
          <RequireAuth>
            <RequireRole allowed={isCustomer}>
              <BeneficiariesPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/fraud-detection"
        element={
          <RequireAuth>
            <RequireRole allowed={!isCustomer}>
              <FraudDetectionPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/otp-verification"
        element={
          <RequireAuth>
            <OtpVerificationPage />
          </RequireAuth>
        }
      />
      <Route
        path="/review-requests"
        element={
          <RequireAuth>
            <ReviewRequestsPage />
          </RequireAuth>
        }
      />
      <Route
        path="/reports"
        element={
          <RequireAuth>
            <RequireRole allowed={!isCustomer}>
              <ReportsPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/cases"
        element={
          <RequireAuth>
            <RequireRole allowed={!isCustomer}>
              <CasesPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/reversals"
        element={
          <RequireAuth>
            <RequireRole allowed={!isCustomer}>
              <ReversalsPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/simulation"
        element={
          <RequireAuth>
            <RequireRole allowed={canAccessDemoMode}>
              <SimulationPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/dsa"
        element={
          <RequireAuth>
            <RequireRole allowed={perms.canViewDsa}>
              <DsaPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/audit-logs"
        element={
          <RequireAuth>
            <RequireRole allowed={perms.canViewAuditLogs}>
              <AuditLogsPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/users"
        element={
          <RequireAuth>
            <RequireRole allowed={perms.canManageUsers}>
              <UsersPage />
            </RequireRole>
          </RequireAuth>
        }
      />
      <Route
        path="/settings"
        element={
          <RequireAuth>
            <SettingsPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to={user ? '/' : '/login'} replace />} />
    </Routes>
  );
};

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}
