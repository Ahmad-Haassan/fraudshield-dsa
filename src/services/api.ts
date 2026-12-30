import type {
  Account,
  AccountStatus,
  AlertResolution,
  AlertStatus,
  AppMode,
  AppNotification,
  AppUser,
  AuditLog,
  Beneficiary,
  CaseStatus,
  DecisionAction,
  DsaSearchResult,
  DsaSummary,
  FraudAlert,
  InvestigationCase,
  InvestigationReport,
  OtpChallengeView,
  Reversal,
  ReviewRequest,
  RiskRecord,
  RiskSettings,
  SimulationState,
  Transaction,
  UserRole,
} from '../types';

export interface OtpChallengeState extends OtpChallengeView {
  verified?: boolean;
}

export interface AppSnapshot {
  mode: AppMode;
  accounts: Account[];
  beneficiaries: Beneficiary[];
  transactions: Transaction[];
  risks: RiskRecord[];
  alerts: FraudAlert[];
  reversals: Reversal[];
  cases: InvestigationCase[];
  reports: InvestigationReport[];
  reviewRequests: ReviewRequest[];
  notifications: AppNotification[];
  otpChallenges: OtpChallengeState[];
  users: AppUser[];
  auditLogs: AuditLog[];
  settings: RiskSettings;
  simulation: SimulationState;
}

export interface AuditChainVerification {
  valid: boolean;
  total: number;
  brokenAtId?: string;
}

export interface TransferPayload {
  sender: string;
  receiver: string;
  amount: number;
  deviceId?: string;
  ipAddress?: string;
  location?: string;
  idempotencyKey?: string;
  forceOtpBurst?: boolean;
  forceFailedOtp?: boolean;
  forceNewDevice?: boolean;
  forceSuspiciousIp?: boolean;
}

export interface TransferResponse {
  ok: boolean;
  transaction: Transaction;
  risk: RiskRecord;
  alert: FraudAlert | null;
  caseRecord: InvestigationCase | null;
  notification: AppNotification | null;
  idempotentReplay?: boolean;
}

export interface SimulationTickResponse {
  scenarioName: string;
  description: string;
  simulation: SimulationState;
  result: TransferResponse;
}

let memoryToken = '';
let memoryMode: AppMode = 'REAL';

export function setApiSession(token: string, mode: AppMode) {
  memoryToken = token;
  memoryMode = mode;
}

export function clearApiSession() {
  memoryToken = '';
  memoryMode = 'REAL';
}

async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type') && init.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  headers.set('X-App-Mode', memoryMode);

  const res = await fetch(path, { ...init, headers });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string'
        ? data.error
        : '') || `Request failed (${res.status})`;
    const err = new Error(message) as Error & { status?: number; payload?: unknown };
    err.status = res.status;
    err.payload = data;
    throw err;
  }
  return data as T;
}

export const api = {
  getSetupStatus: () =>
    apiRequest<{ needsSetup: boolean; envConfigured: boolean }>('/api/auth/setup-status'),

  setupAdmin: (password: string) =>
    apiRequest<{ ok: boolean; message: string }>('/api/auth/setup-admin', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),

  login: (username: string, password: string) =>
    apiRequest<{ token: string; user: AppUser; mode: AppMode }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  register: (payload: { fullName: string; username: string; email: string; password: string }) =>
    apiRequest<{ ok: boolean; user: AppUser; account: Account; message: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  logout: () => apiRequest<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),

  getState: () => apiRequest<AppSnapshot>('/api/state'),

  openAccount: (payload: { holderName: string; balance?: number; ownerUserId?: string }) =>
    apiRequest<{ account: Account }>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateAccountStatus: (id: string, status: AccountStatus) =>
    apiRequest<{ account: Account }>(`/api/accounts/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  updateAccountLimits: (id: string, dailyLimit: number, perTxnLimit: number) =>
    apiRequest<{ account: Account }>(`/api/accounts/${encodeURIComponent(id)}/limits`, {
      method: 'PATCH',
      body: JSON.stringify({ dailyLimit, perTxnLimit }),
    }),

  addBeneficiary: (accountNumber: string, nickname: string) =>
    apiRequest<{ beneficiary: Beneficiary }>('/api/beneficiaries', {
      method: 'POST',
      body: JSON.stringify({ accountNumber, nickname }),
    }),

  removeBeneficiary: (id: string) =>
    apiRequest<{ ok: boolean }>(`/api/beneficiaries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),

  createTransfer: (payload: TransferPayload) =>
    apiRequest<TransferResponse>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  requestOtp: (txnId: string) =>
    apiRequest<{ challenge: OtpChallengeState }>('/api/otp/request', {
      method: 'POST',
      body: JSON.stringify({ txnId }),
    }),

  verifyOtp: (challengeId: string, code: string) =>
    apiRequest<{ ok: boolean; error?: string; blocked?: boolean; attemptsLeft?: number; txn?: Transaction }>(
      '/api/otp/verify',
      {
        method: 'POST',
        body: JSON.stringify({ challengeId, code }),
      }
    ),

  updateAlert: (
    id: string,
    payload: { status?: AlertStatus; assignedTo?: string; resolution?: AlertResolution | '' }
  ) =>
    apiRequest<{ alert: FraudAlert }>(`/api/alerts/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateCase: (
    id: string,
    payload: { status?: CaseStatus; assignedTo?: string; notes?: string }
  ) =>
    apiRequest<{ caseRecord: InvestigationCase }>(`/api/cases/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  createReport: (payload: {
    caseId: string;
    parentReportId?: string | null;
    evidence: string;
    otpSummary: string;
    deviceSummary: string;
    ipSummary: string;
    transactionHistorySummary: string;
    findings: string;
    recommendation: DecisionAction;
  }) =>
    apiRequest<{ report: InvestigationReport }>('/api/reports', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateReportDraft: (
    id: string,
    payload: Partial<{
      evidence: string;
      otpSummary: string;
      deviceSummary: string;
      ipSummary: string;
      transactionHistorySummary: string;
      findings: string;
      recommendation: DecisionAction;
    }>
  ) =>
    apiRequest<{ report: InvestigationReport }>(`/api/reports/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  submitReport: (id: string) =>
    apiRequest<{ report: InvestigationReport }>(`/api/reports/${encodeURIComponent(id)}/submit`, {
      method: 'POST',
    }),

  supervisorReviewReport: (id: string, comments: string, recommendation: DecisionAction) =>
    apiRequest<{ report: InvestigationReport }>(
      `/api/reports/${encodeURIComponent(id)}/supervisor-review`,
      {
        method: 'POST',
        body: JSON.stringify({ comments, recommendation }),
      }
    ),

  adminDecideReport: (id: string, decision: DecisionAction, comments: string) =>
    apiRequest<{ report: InvestigationReport }>(
      `/api/reports/${encodeURIComponent(id)}/admin-decision`,
      {
        method: 'POST',
        body: JSON.stringify({ decision, comments }),
      }
    ),

  submitReviewRequest: (txnId: string, reason: string) =>
    apiRequest<{ reviewRequest: ReviewRequest }>('/api/review-requests', {
      method: 'POST',
      body: JSON.stringify({ txnId, reason }),
    }),

  requestReversal: (txnId: string, reason: string) =>
    apiRequest<{ reversal: Reversal }>('/api/reversals', {
      method: 'POST',
      body: JSON.stringify({ txnId, reason }),
    }),

  decideReversal: (id: string, decision: 'APPROVED' | 'REJECTED') =>
    apiRequest<{ reversal: Reversal }>(`/api/reversals/${encodeURIComponent(id)}/decide`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    }),

  createUser: (payload: {
    fullName: string;
    username: string;
    email: string;
    role: UserRole;
    password: string;
  }) =>
    apiRequest<{ user: AppUser }>('/api/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  activateUser: (id: string) =>
    apiRequest<{ user: AppUser }>(`/api/users/${encodeURIComponent(id)}/activate`, {
      method: 'POST',
    }),

  updateUser: (id: string, payload: { role?: UserRole; active?: boolean }) =>
    apiRequest<{ user: AppUser }>(`/api/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  updateSettings: (payload: Partial<RiskSettings>) =>
    apiRequest<{ settings: RiskSettings }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  verifyAuditChain: () => apiRequest<AuditChainVerification>('/api/audit-logs/verify'),

  markNotificationsRead: () =>
    apiRequest<{ ok: boolean }>('/api/notifications/read-all', { method: 'POST' }),

  simStart: () =>
    apiRequest<{ simulation: SimulationState; lastTick: SimulationTickResponse }>(
      '/api/simulation/start',
      { method: 'POST' }
    ),

  simPause: () =>
    apiRequest<{ simulation: SimulationState }>('/api/simulation/pause', { method: 'POST' }),

  simResume: () =>
    apiRequest<{ simulation: SimulationState }>('/api/simulation/resume', { method: 'POST' }),

  simScenario: (scenarioIndex: number) =>
    apiRequest<SimulationTickResponse>('/api/simulation/scenario', {
      method: 'POST',
      body: JSON.stringify({ scenarioIndex }),
    }),

  simReset: () =>
    apiRequest<{ ok: boolean; simulation: SimulationState }>('/api/simulation/reset', {
      method: 'POST',
    }),

  getDsaSummary: (sortDb = false) =>
    apiRequest<DsaSummary>(sortDb ? '/api/dsa/summary?sort=db' : '/api/dsa/summary'),

  searchDsa: (q: string) =>
    apiRequest<DsaSearchResult>(`/api/dsa/search?q=${encodeURIComponent(q)}`),
};
