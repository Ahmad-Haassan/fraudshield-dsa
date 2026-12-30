import fs from 'node:fs';
import path from 'node:path';
import type {
  Account,
  AppMode,
  AppNotification,
  AppUser,
  AuditLog,
  Beneficiary,
  FraudAlert,
  InvestigationCase,
  InvestigationReport,
  Reversal,
  ReviewRequest,
  RiskRecord,
  RiskSettings,
  SimulationState,
  Transaction,
} from '../src/types';
import { computeAuditHash, GENESIS_HASH, hashPassword } from './security';

export interface StoredUser extends AppUser {
  passwordHash: string;
}

export interface StoredOtpChallenge {
  id: string;
  userId: string;
  txnId: string;
  codeHash: string;
  salt: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  verified: boolean;
  deliveryStatus: 'SIMULATED_DEMO' | 'EMAIL_SENT' | 'SMTP_NOT_CONFIGURED';
  demoCode?: string; // stored ONLY in DEMO mode
  createdAt: string;
}

export interface ModeStore {
  mode: AppMode;
  users: StoredUser[];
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
  otpChallenges: StoredOtpChallenge[];
  otpRequestTimestamps: Record<string, number[]>; // userId -> epoch ms list
  knownDevices: Record<string, string[]>; // userId -> deviceIds
  knownIps: Record<string, string[]>; // userId -> ip list
  auditLogs: AuditLog[];
  settings: RiskSettings;
  simulation: SimulationState;
  adminClaimed: boolean;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const REAL_FILE = path.join(DATA_DIR, 'real-store.json');
const DEMO_FILE = path.join(DATA_DIR, 'demo-store.json');

export const defaultSettings: RiskSettings = {
  largeAmountThreshold: 100000,
  holdScoreThreshold: 40,
  blockScoreThreshold: 70,
  otpBurstWeight: 40,
  failedOtpWeight: 25,
  newDeviceWeight: 15,
  suspiciousIpWeight: 20,
  largeAmountWeight: 20,
  shortWindowVelocityWeight: 40,
  unusualPatternWeight: 15,
  flaggedBeneficiaryWeight: 30,
  duplicateWeight: 40,
  newBeneficiaryWeight: 15,
};

function makeSeedAudit(mode: AppMode, raw: Omit<AuditLog, 'prevHash' | 'hash' | 'mode'>[]): AuditLog[] {
  const out: AuditLog[] = [];
  let prev = GENESIS_HASH;
  for (const item of raw) {
    const hash = computeAuditHash({
      prevHash: prev,
      id: item.id,
      mode,
      user: item.user,
      action: item.action,
      entityType: item.entityType,
      entityId: item.entityId,
      createdAt: item.createdAt,
    });
    out.push({ ...item, mode, prevHash: prev, hash });
    prev = hash;
  }
  return out;
}

export function buildEmptyStore(mode: AppMode): ModeStore {
  const now = new Date().toISOString();
  const isDemo = mode === 'DEMO';
  const placeholderHash = ''; // Admin bootstrap / passcode fills this cleanly

  const baseUsers: StoredUser[] = isDemo
    ? [
        { id: 'USR-D01', username: 'admin', email: 'admin@demo.fraudshield.local', fullName: 'Omar Farooq', role: 'ADMIN', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:00:00Z' },
        { id: 'USR-D02', username: 'analyst', email: 'analyst@demo.fraudshield.local', fullName: 'Ayesha Khan', role: 'ANALYST', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:05:00Z' },
        { id: 'USR-D03', username: 'supervisor', email: 'supervisor@demo.fraudshield.local', fullName: 'Bilal Ahmed', role: 'SUPERVISOR', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:10:00Z' },
        { id: 'USR-D04', username: 'auditor', email: 'auditor@demo.fraudshield.local', fullName: 'Hina Tariq', role: 'AUDITOR', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:15:00Z' },
        { id: 'USR-D05', username: 'imran.cust', email: 'imran@demo.fraudshield.local', fullName: 'Muhammad Imran Siddiqui', role: 'CUSTOMER', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-02T10:00:00Z' },
        { id: 'USR-D06', username: 'fatima.cust', email: 'fatima@demo.fraudshield.local', fullName: 'Fatima Noor', role: 'CUSTOMER', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-02T10:15:00Z' },
        { id: 'USR-D07', username: 'service', email: 'service@internal.local', fullName: 'Internal Service Engine', role: 'SERVICE', active: true, activated: true, passwordHash: '', createdAt: '2026-12-01T08:00:00Z' },
      ]
    : [
        { id: 'USR-001', username: 'admin', email: 'admin@fraudshield.local', fullName: 'Omar Farooq', role: 'ADMIN', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:00:00Z' },
        { id: 'USR-002', username: 'analyst', email: 'analyst@fraudshield.local', fullName: 'Ayesha Khan', role: 'ANALYST', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:05:00Z' },
        { id: 'USR-003', username: 'supervisor', email: 'supervisor@fraudshield.local', fullName: 'Bilal Ahmed', role: 'SUPERVISOR', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:10:00Z' },
        { id: 'USR-004', username: 'auditor', email: 'auditor@fraudshield.local', fullName: 'Hina Tariq', role: 'AUDITOR', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-01T09:15:00Z' },
        { id: 'USR-005', username: 'imran.cust', email: 'imran@fraudshield.local', fullName: 'Muhammad Imran Siddiqui', role: 'CUSTOMER', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-02T10:00:00Z' },
        { id: 'USR-006', username: 'mehreen.cust', email: 'mehreen@fraudshield.local', fullName: 'Mehreen Altaf', role: 'CUSTOMER', active: true, activated: true, passwordHash: placeholderHash, createdAt: '2026-12-02T10:20:00Z' },
        { id: 'USR-007', username: 'service', email: 'service@internal.local', fullName: 'Internal Service Engine', role: 'SERVICE', active: true, activated: true, passwordHash: '', createdAt: '2026-12-01T08:00:00Z' },
      ];

  const accounts: Account[] = isDemo
    ? [
        { id: 'ACC-D01', accountNumber: 'FD0000002001', holderName: 'Muhammad Imran Siddiqui (Sample)', ownerUserId: 'USR-D05', balance: 4250000, currency: 'PKR', dailyLimit: 500000, perTxnLimit: 250000, status: 'ACTIVE' },
        { id: 'ACC-D02', accountNumber: 'FD0000002002', holderName: 'Fatima Noor Trading (Sample)', ownerUserId: 'USR-D06', balance: 8900000, currency: 'PKR', dailyLimit: 1000000, perTxnLimit: 500000, status: 'ACTIVE' },
        { id: 'ACC-D03', accountNumber: 'FD0000002003', holderName: 'Indus Supplies (Sample)', balance: 1620000, currency: 'PKR', dailyLimit: 500000, perTxnLimit: 250000, status: 'ACTIVE' },
        { id: 'ACC-D04', accountNumber: 'FD0000002004', holderName: 'Watchlist Mule Account (Sample)', balance: 240000, currency: 'PKR', dailyLimit: 250000, perTxnLimit: 100000, status: 'RESTRICTED' },
        { id: 'ACC-D05', accountNumber: 'FD0000002005', holderName: 'Crescent Logistics (Sample)', balance: 5100000, currency: 'PKR', dailyLimit: 800000, perTxnLimit: 400000, status: 'ACTIVE' },
        { id: 'ACC-D06', accountNumber: 'FD0000002006', holderName: 'Closed Sample Account', balance: 0, currency: 'PKR', dailyLimit: 200000, perTxnLimit: 100000, status: 'CLOSED' },
      ]
    : [
        { id: 'ACC-001', accountNumber: 'FS0000001001', holderName: 'Muhammad Imran Siddiqui', ownerUserId: 'USR-005', balance: 4850000, currency: 'PKR', dailyLimit: 500000, perTxnLimit: 250000, status: 'ACTIVE' },
        { id: 'ACC-002', accountNumber: 'FS0000001002', holderName: 'Mehreen Altaf', ownerUserId: 'USR-006', balance: 2180500, currency: 'PKR', dailyLimit: 500000, perTxnLimit: 250000, status: 'ACTIVE' },
        { id: 'ACC-003', accountNumber: 'FS0000001003', holderName: 'Crescent Textiles Ltd', balance: 12450000, currency: 'PKR', dailyLimit: 2000000, perTxnLimit: 1000000, status: 'ACTIVE' },
        { id: 'ACC-004', accountNumber: 'FS0000001004', holderName: 'Hamza Tariq Qureshi', balance: 620000, currency: 'PKR', dailyLimit: 300000, perTxnLimit: 150000, status: 'FROZEN' },
        { id: 'ACC-005', accountNumber: 'FS0000001005', holderName: 'Al-Rehman Traders', balance: 9125000, currency: 'PKR', dailyLimit: 1000000, perTxnLimit: 500000, status: 'ACTIVE' },
        { id: 'ACC-006', accountNumber: 'FS0000001006', holderName: 'Saad Mahmood', balance: 145000, currency: 'PKR', dailyLimit: 200000, perTxnLimit: 100000, status: 'RESTRICTED' },
        { id: 'ACC-007', accountNumber: 'FS0000001007', holderName: 'Daniyal Akram', balance: 0, currency: 'PKR', dailyLimit: 200000, perTxnLimit: 100000, status: 'CLOSED' },
      ];

  const beneficiaries: Beneficiary[] = isDemo
    ? [
        { id: 'BEN-D01', ownerUserId: 'USR-D05', accountNumber: 'FD0000002002', nickname: 'Fatima Noor Trading', flagged: false, createdAt: '2026-12-05T10:00:00Z' },
        { id: 'BEN-D02', ownerUserId: 'USR-D05', accountNumber: 'FD0000002004', nickname: 'Unknown External Vendor', flagged: true, createdAt: '2026-12-10T12:00:00Z' },
      ]
    : [
        { id: 'BEN-001', ownerUserId: 'USR-005', accountNumber: 'FS0000001002', nickname: 'Mehreen Altaf', flagged: false, createdAt: '2026-12-03T10:00:00Z' },
        { id: 'BEN-002', ownerUserId: 'USR-005', accountNumber: 'FS0000001006', nickname: 'Saad Mahmood', flagged: true, createdAt: '2026-12-08T14:00:00Z' },
      ];

  const transactions: Transaction[] = isDemo
    ? [
        { id: 'TXN-D901', type: 'TRANSFER', sender: 'FD0000002001', receiver: 'FD0000002002', amount: 85000, status: 'COMPLETED', riskScore: 0, riskLevel: 'LOW', deviceId: 'dev-imran-laptop', ipAddress: '10.10.2.15', location: 'Lahore', createdAt: '2026-12-20T09:15:00Z' },
        { id: 'TXN-D902', type: 'TRANSFER', sender: 'FD0000002002', receiver: 'FD0000002003', amount: 165000, status: 'HELD', riskScore: 55, riskLevel: 'MEDIUM', deviceId: 'dev-unknown-99', ipAddress: '185.220.101.4', location: 'Unknown', createdAt: '2026-12-24T14:10:00Z' },
        { id: 'TXN-D903', type: 'TRANSFER', sender: 'FD0000002001', receiver: 'FD0000002004', amount: 220000, status: 'BLOCKED', riskScore: 90, riskLevel: 'HIGH', deviceId: 'dev-new-77', ipAddress: '198.51.100.22', location: 'Proxy Exit', createdAt: '2026-12-26T17:30:00Z' },
      ]
    : [
        { id: 'TXN-9040', type: 'TRANSFER', sender: 'FS0000001003', receiver: 'FS0000001005', amount: 185000, status: 'COMPLETED', riskScore: 20, riskLevel: 'LOW', deviceId: 'dev-crescent-01', ipAddress: '10.20.1.10', location: 'Karachi', createdAt: '2026-12-18T09:15:00Z' },
        { id: 'TXN-9041', type: 'TRANSFER', sender: 'FS0000001001', receiver: 'FS0000001002', amount: 65000, status: 'COMPLETED', riskScore: 0, riskLevel: 'LOW', deviceId: 'dev-imran-01', ipAddress: '10.20.2.12', location: 'Lahore', createdAt: '2026-12-19T14:32:00Z' },
        { id: 'TXN-9042', type: 'TRANSFER', sender: 'FS0000001002', receiver: 'FS0000001001', amount: 45000, status: 'COMPLETED', riskScore: 15, riskLevel: 'LOW', deviceId: 'dev-mehreen-01', ipAddress: '10.20.3.21', location: 'Islamabad', createdAt: '2026-12-20T11:05:00Z' },
        { id: 'TXN-9043', type: 'TRANSFER', sender: 'FS0000001001', receiver: 'FS0000001005', amount: 190000, status: 'HELD', riskScore: 55, riskLevel: 'MEDIUM', deviceId: 'dev-new-08', ipAddress: '203.0.113.45', location: 'Multan', createdAt: '2026-12-23T16:48:00Z' },
        { id: 'TXN-9044', type: 'TRANSFER', sender: 'FS0000001004', receiver: 'FS0000001006', amount: 240000, status: 'BLOCKED', riskScore: 90, riskLevel: 'HIGH', deviceId: 'dev-unknown-41', ipAddress: '198.51.100.88', location: 'External VPN', createdAt: '2026-12-25T19:12:00Z' },
        { id: 'TXN-9045', type: 'TRANSFER', sender: 'FS0000001005', receiver: 'FS0000001003', amount: 140000, status: 'COMPLETED', riskScore: 20, riskLevel: 'LOW', deviceId: 'dev-alrehman-01', ipAddress: '10.20.4.18', location: 'Karachi', createdAt: '2026-12-26T10:20:00Z' },
        { id: 'TXN-9046', type: 'TRANSFER', sender: 'FS0000001001', receiver: 'FS0000001006', amount: 175000, status: 'HELD', riskScore: 65, riskLevel: 'MEDIUM', deviceId: 'dev-imran-01', ipAddress: '10.20.2.12', location: 'Lahore', createdAt: '2026-12-27T11:35:00Z' },
        { id: 'TXN-9047', type: 'TRANSFER', sender: 'FS0000001002', receiver: 'FS0000001003', amount: 120000, status: 'HELD', riskScore: 55, riskLevel: 'MEDIUM', deviceId: 'dev-mehreen-02', ipAddress: '192.0.2.91', location: 'Rawalpindi', createdAt: '2026-12-28T09:10:00Z' },
      ];

  const risks: RiskRecord[] = transactions.map((t) => {
    const recommended = t.status === 'BLOCKED' ? 'BLOCK' : t.status === 'HELD' ? 'HOLD' : 'COMPLETE';
    return {
      txnId: t.id,
      score: t.riskScore,
      riskLevel: t.riskLevel,
      otpBurst: t.riskScore >= 70,
      failedOtpAttempts: t.riskScore >= 85,
      newDevice: t.riskScore >= 55,
      suspiciousIp: t.riskScore >= 55,
      largeAmount: t.amount >= 100000,
      shortWindowVelocity: t.riskScore >= 60,
      unusualPattern: t.riskScore >= 65,
      flaggedBeneficiary: t.receiver.endsWith('006') || t.receiver.endsWith('004'),
      duplicate: false,
      newBeneficiary: t.riskScore >= 15 && t.riskScore < 50,
      recommended,
    };
  });

  const alerts: FraudAlert[] = transactions
    .filter((t) => t.status === 'HELD' || t.status === 'BLOCKED')
    .map((t, i) => ({
      id: `${isDemo ? 'ALT-D' : 'ALT-'}${301 + i}`,
      txnId: t.id,
      severity: t.status === 'BLOCKED' ? 'HIGH' : 'MEDIUM',
      status: i === 0 ? 'IN_REVIEW' : 'OPEN',
      assignedTo: 'Ayesha Khan',
      resolution: '',
      createdAt: t.createdAt,
    }));

  const cases: InvestigationCase[] = alerts.map((al, i) => {
    const txn = transactions.find((t) => t.id === al.txnId)!;
    const acc = accounts.find((a) => a.accountNumber === txn.sender) || accounts[0];
    return {
      id: `${isDemo ? 'CASE-D' : 'CASE-'}${501 + i}`,
      accountId: acc.id,
      customerId: acc.ownerUserId || (isDemo ? 'USR-D05' : 'USR-005'),
      txnId: txn.id,
      alertId: al.id,
      assignedTo: 'Ayesha Khan',
      status: i === 0 ? 'IN_PROGRESS' : 'OPEN',
      notes: `Auto-escalated from alert ${al.id} (${al.severity}) on ${txn.id}.`,
      createdAt: txn.createdAt,
    };
  });

  const reversals: Reversal[] = isDemo
    ? [
        { id: 'REV-D201', txnId: 'TXN-D901', reason: 'Sample duplicate settlement check', requestedBy: 'Ayesha Khan', decidedBy: '', status: 'PENDING', createdAt: '2026-12-25T10:00:00Z' },
      ]
    : [
        { id: 'REV-201', txnId: 'TXN-9041', reason: 'Customer reported accidental duplicate transfer submission', requestedBy: 'Ayesha Khan', decidedBy: 'Bilal Ahmed', status: 'APPROVED', createdAt: '2026-12-20T08:50:00Z' },
        { id: 'REV-202', txnId: 'TXN-9044', reason: 'Blocked unauthorized transfer pending clawback confirmation', requestedBy: 'Ayesha Khan', decidedBy: '', status: 'PENDING', createdAt: '2026-12-26T09:05:00Z' },
      ];

  const reports: InvestigationReport[] =
    !isDemo && cases[0]
      ? [
          {
            id: 'RPT-701',
            caseId: cases[0].id,
            customerId: cases[0].customerId,
            txnId: cases[0].txnId,
            version: 1,
            parentReportId: null,
            status: 'SUBMITTED',
            fraudIndicators: ['New device', 'Suspicious IP', 'Large amount'],
            evidence: 'Transfer initiated from dev-new-08 on IP 203.0.113.45 outside normal Lahore subnet.',
            riskScore: 55,
            riskLevel: 'MEDIUM',
            otpSummary: 'No failed OTP attempts recorded; pending step-up confirmation.',
            deviceSummary: 'dev-new-08 (first seen today)',
            ipSummary: '203.0.113.45 (Multan)',
            transactionHistorySummary: 'Previous 30-day average PKR 65,000; current transfer PKR 190,000.',
            findings: 'Customer contacted branch to confirm invoice payment. Evidence awaiting supervisor comment.',
            recommendation: 'APPROVE',
            supervisorComments: '',
            supervisorRecommendation: '',
            supervisorReviewedBy: '',
            supervisorReviewedAt: '',
            adminDecision: '',
            adminComments: '',
            adminDecidedBy: '',
            adminDecidedAt: '',
            createdBy: 'Ayesha Khan',
            createdAt: '2026-12-24T12:00:00Z',
            updatedAt: '2026-12-24T13:15:00Z',
          },
        ]
      : [];

  const reviewRequests: ReviewRequest[] = !isDemo
    ? [
        {
          id: 'RR-401',
          txnId: 'TXN-9043',
          customerId: 'USR-005',
          customerName: 'Muhammad Imran Siddiqui',
          reason: 'This PKR 190,000 payment to Al-Rehman Traders is a legitimate supplier invoice while traveling in Multan.',
          status: 'IN_REVIEW',
          adminNote: '',
          decidedBy: '',
          createdAt: '2026-12-24T10:30:00Z',
          updatedAt: '2026-12-24T12:05:00Z',
        },
      ]
    : [];

  const notifications: AppNotification[] = [
    {
      id: isDemo ? 'NTF-D01' : 'NTF-001',
      userId: '*',
      title: isDemo ? 'Demo Environment Ready' : 'Fraud Alert Escalated',
      message: isDemo
        ? 'Demo Mode is isolated from Real Mode. Start the simulation when ready.'
        : 'TXN-9044 (PKR 240,000) was BLOCKED with risk score 90/100.',
      tone: isDemo ? 'info' : 'error',
      read: false,
      txnId: isDemo ? undefined : 'TXN-9044',
      createdAt: now,
    },
  ];

  const auditLogs = makeSeedAudit(mode, [
    { id: isDemo ? 'AUD-D001' : 'AUD-001', user: 'Internal Service Engine', action: 'SYSTEM_INITIALIZED', entityType: 'SYSTEM', entityId: mode, createdAt: '2026-12-01T08:00:00Z' },
    { id: isDemo ? 'AUD-D002' : 'AUD-002', user: 'Bilal Ahmed', action: 'ACCOUNT_FROZEN', entityType: 'ACCOUNT', entityId: isDemo ? 'ACC-D04' : 'ACC-004', createdAt: '2026-12-25T19:20:00Z' },
  ]);

  const knownDevices: Record<string, string[]> = isDemo
    ? { 'USR-D05': ['dev-imran-laptop'], 'USR-D06': ['dev-fatima-laptop'] }
    : { 'USR-005': ['dev-imran-01'], 'USR-006': ['dev-mehreen-01'] };

  const knownIps: Record<string, string[]> = isDemo
    ? { 'USR-D05': ['10.10.2.15'], 'USR-D06': ['10.10.3.10'] }
    : { 'USR-005': ['10.20.2.12'], 'USR-006': ['10.20.3.21'] };

  return {
    mode,
    users: baseUsers,
    accounts,
    beneficiaries,
    transactions,
    risks,
    alerts,
    reversals,
    cases,
    reports,
    reviewRequests,
    notifications,
    otpChallenges: [],
    otpRequestTimestamps: {},
    knownDevices,
    knownIps,
    auditLogs,
    settings: { ...defaultSettings },
    simulation: {
      status: 'IDLE',
      tickCount: 0,
      lastScenario: 'Ready',
      lastEventAt: null,
    },
    adminClaimed: false,
  };
}

function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadStoreFromFile(file: string, mode: AppMode): ModeStore {
  ensureDataDir();
  if (fs.existsSync(file)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf-8')) as ModeStore;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.accounts)) {
        return parsed;
      }
    } catch {
      // Fall back to clean seed
    }
  }
  const fresh = buildEmptyStore(mode);
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    applyPasswordToSeedUsers(fresh, envPass);
    fresh.adminClaimed = true;
  }
  fs.writeFileSync(file, JSON.stringify(fresh, null, 2), 'utf-8');
  return fresh;
}

export function applyPasswordToSeedUsers(store: ModeStore, password: string): void {
  const hash = hashPassword(password);
  for (const u of store.users) {
    if (u.role !== 'SERVICE' && !u.passwordHash) {
      u.passwordHash = hash;
    }
  }
}

const realStore: ModeStore = loadStoreFromFile(REAL_FILE, 'REAL');
const demoStore: ModeStore = loadStoreFromFile(DEMO_FILE, 'DEMO');

// Keep env ADMIN_PASSCODE synced as authoritative override for primary Admin account on boot
const bootEnvPass = process.env.ADMIN_PASSCODE?.trim();
if (bootEnvPass) {
  const adminReal = realStore.users.find((u) => u.role === 'ADMIN');
  if (adminReal) adminReal.passwordHash = hashPassword(bootEnvPass);
  const adminDemo = demoStore.users.find((u) => u.role === 'ADMIN');
  if (adminDemo) adminDemo.passwordHash = hashPassword(bootEnvPass);
  applyPasswordToSeedUsers(realStore, bootEnvPass);
  applyPasswordToSeedUsers(demoStore, bootEnvPass);
  realStore.adminClaimed = true;
  demoStore.adminClaimed = true;
  saveStore(realStore);
  saveStore(demoStore);
}

export function getModeStore(mode: AppMode): ModeStore {
  return mode === 'DEMO' ? demoStore : realStore;
}

export function saveStore(store: ModeStore): void {
  ensureDataDir();
  const target = store.mode === 'DEMO' ? DEMO_FILE : REAL_FILE;
  fs.writeFileSync(target, JSON.stringify(store, null, 2), 'utf-8');
}

export function resetDemoStore(): ModeStore {
  const fresh = buildEmptyStore('DEMO');
  const existingAdminHash = realStore.users.find((u) => u.role === 'ADMIN')?.passwordHash;
  if (existingAdminHash) {
    for (const u of fresh.users) {
      if (u.role !== 'SERVICE') u.passwordHash = existingAdminHash;
    }
    fresh.adminClaimed = true;
  }
  Object.assign(demoStore, fresh);
  saveStore(demoStore);
  return demoStore;
}

export function appendAuditLog(
  store: ModeStore,
  user: string,
  action: string,
  entityType: string,
  entityId: string
): AuditLog {
  const last = store.auditLogs[store.auditLogs.length - 1];
  const prevHash = last ? last.hash : GENESIS_HASH;
  const id = nextId(store.mode === 'DEMO' ? 'AUD-D' : 'AUD', store.auditLogs.map((l) => l.id));
  const createdAt = new Date().toISOString();
  const hash = computeAuditHash({
    prevHash,
    id,
    mode: store.mode,
    user,
    action,
    entityType,
    entityId,
    createdAt,
  });
  const entry: AuditLog = {
    id,
    mode: store.mode,
    user,
    action,
    entityType,
    entityId,
    prevHash,
    hash,
    createdAt,
  };
  store.auditLogs.push(entry);
  return entry;
}

export function verifyAuditChain(store: ModeStore): {
  valid: boolean;
  total: number;
  brokenAtId?: string;
} {
  let prev = GENESIS_HASH;
  for (const log of store.auditLogs) {
    if (log.prevHash !== prev) {
      return { valid: false, total: store.auditLogs.length, brokenAtId: log.id };
    }
    const expected = computeAuditHash({
      prevHash: log.prevHash,
      id: log.id,
      mode: log.mode,
      user: log.user,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId,
      createdAt: log.createdAt,
    });
    if (log.hash !== expected) {
      return { valid: false, total: store.auditLogs.length, brokenAtId: log.id };
    }
    prev = log.hash;
  }
  return { valid: true, total: store.auditLogs.length };
}

export function nextId(prefix: string, existingIds: string[]): string {
  let max = 0;
  for (const id of existingIds) {
    const m = id.match(/(\d+)$/);
    if (m) {
      const n = parseInt(m[1], 10);
      if (n > max) max = n;
    }
  }
  return `${prefix}-${max + 1}`;
}

export function nextAccountNumber(store: ModeStore): string {
  const prefix = store.mode === 'DEMO' ? 'FD' : 'FS';
  let max = store.mode === 'DEMO' ? 2000 : 1000;
  for (const a of store.accounts) {
    const num = parseInt(a.accountNumber.replace(/^F[SD]/, ''), 10);
    if (!Number.isNaN(num) && num > max) max = num;
  }
  return `${prefix}${String(max + 1).padStart(10, '0')}`;
}

export function stripPassword(u: StoredUser): AppUser {
  const { passwordHash: _ignored, ...safe } = u;
  return safe;
}
