import type { UserRole } from '../types';

export interface RolePermissions {
  canAccessDemoMode: boolean;
  canManageOwnAccounts: boolean;
  canCreateTransfer: boolean;
  canVerifyOtp: boolean;
  canSubmitReviewRequest: boolean;
  canManageBeneficiaries: boolean;
  canActivateCustomers: boolean;
  canRestrictCloseAccounts: boolean;
  canManageAlertsAndCases: boolean;
  canCreateReports: boolean;
  canReviewReports: boolean;
  canFinalDecision: boolean;
  canRequestReversal: boolean;
  canApproveReversal: boolean;
  canManageUsers: boolean;
  canManageSettings: boolean;
  canViewAuditLogs: boolean;
  canExportAuditLogs: boolean;
  canViewDsa: boolean;
  isReadOnly: boolean;
}

const ROLE_MAP: Record<UserRole, RolePermissions> = {
  CUSTOMER: {
    canAccessDemoMode: false,
    canManageOwnAccounts: true,
    canCreateTransfer: true,
    canVerifyOtp: true,
    canSubmitReviewRequest: true,
    canManageBeneficiaries: true,
    canActivateCustomers: false,
    canRestrictCloseAccounts: false,
    canManageAlertsAndCases: false,
    canCreateReports: false,
    canReviewReports: false,
    canFinalDecision: false,
    canRequestReversal: false,
    canApproveReversal: false,
    canManageUsers: false,
    canManageSettings: false,
    canViewAuditLogs: false,
    canExportAuditLogs: false,
    canViewDsa: false,
    isReadOnly: false,
  },
  ANALYST: {
    canAccessDemoMode: true,
    canManageOwnAccounts: false,
    canCreateTransfer: false,
    canVerifyOtp: false,
    canSubmitReviewRequest: false,
    canManageBeneficiaries: false,
    canActivateCustomers: false,
    canRestrictCloseAccounts: false,
    canManageAlertsAndCases: true,
    canCreateReports: true,
    canReviewReports: false,
    canFinalDecision: false,
    canRequestReversal: true,
    canApproveReversal: false,
    canManageUsers: false,
    canManageSettings: false,
    canViewAuditLogs: false,
    canExportAuditLogs: false,
    canViewDsa: true,
    isReadOnly: false,
  },
  SUPERVISOR: {
    canAccessDemoMode: true,
    canManageOwnAccounts: false,
    canCreateTransfer: false,
    canVerifyOtp: false,
    canSubmitReviewRequest: false,
    canManageBeneficiaries: false,
    canActivateCustomers: false,
    canRestrictCloseAccounts: true,
    canManageAlertsAndCases: true,
    canCreateReports: false,
    canReviewReports: true,
    canFinalDecision: false,
    canRequestReversal: true,
    canApproveReversal: true,
    canManageUsers: false,
    canManageSettings: false,
    canViewAuditLogs: false,
    canExportAuditLogs: false,
    canViewDsa: true,
    isReadOnly: false,
  },
  ADMIN: {
    canAccessDemoMode: true,
    canManageOwnAccounts: false,
    canCreateTransfer: false,
    canVerifyOtp: false,
    canSubmitReviewRequest: false,
    canManageBeneficiaries: false,
    canActivateCustomers: true,
    canRestrictCloseAccounts: true,
    canManageAlertsAndCases: true,
    canCreateReports: false,
    canReviewReports: true,
    canFinalDecision: true,
    canRequestReversal: false,
    canApproveReversal: true,
    canManageUsers: true,
    canManageSettings: true,
    canViewAuditLogs: true,
    canExportAuditLogs: true,
    canViewDsa: true,
    isReadOnly: false,
  },
  AUDITOR: {
    canAccessDemoMode: false,
    canManageOwnAccounts: false,
    canCreateTransfer: false,
    canVerifyOtp: false,
    canSubmitReviewRequest: false,
    canManageBeneficiaries: false,
    canActivateCustomers: false,
    canRestrictCloseAccounts: false,
    canManageAlertsAndCases: false,
    canCreateReports: false,
    canReviewReports: false,
    canFinalDecision: false,
    canRequestReversal: false,
    canApproveReversal: false,
    canManageUsers: false,
    canManageSettings: false,
    canViewAuditLogs: true,
    canExportAuditLogs: true,
    canViewDsa: true,
    isReadOnly: true,
  },
  SERVICE: {
    canAccessDemoMode: false,
    canManageOwnAccounts: false,
    canCreateTransfer: false,
    canVerifyOtp: false,
    canSubmitReviewRequest: false,
    canManageBeneficiaries: false,
    canActivateCustomers: false,
    canRestrictCloseAccounts: false,
    canManageAlertsAndCases: false,
    canCreateReports: false,
    canReviewReports: false,
    canFinalDecision: false,
    canRequestReversal: false,
    canApproveReversal: false,
    canManageUsers: false,
    canManageSettings: false,
    canViewAuditLogs: false,
    canExportAuditLogs: false,
    canViewDsa: false,
    isReadOnly: true,
  },
};

export function getPermissions(role?: UserRole): RolePermissions {
  if (!role) return ROLE_MAP.AUDITOR;
  return ROLE_MAP[role] || ROLE_MAP.AUDITOR;
}
