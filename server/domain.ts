import crypto from 'node:crypto';
import type {
  AppNotification,
  FraudAlert,
  InvestigationCase,
  RiskLevel,
  RiskRecord,
  Transaction,
  TransactionStatus,
} from '../src/types';
import { generateOtpCode, hashOtp, verifyOtpHash } from './security';
import {
  appendAuditLog,
  getModeStore,
  nextId,
  saveStore,
  type ModeStore,
  type StoredOtpChallenge,
} from './store';

export interface TransferInput {
  sender: string;
  receiver: string;
  amount: number;
  actorUserId: string;
  actorName: string;
  deviceId?: string;
  ipAddress?: string;
  location?: string;
  idempotencyKey?: string;
  // Explicit simulation flags permitted ONLY in DEMO mode
  forceOtpBurst?: boolean;
  forceFailedOtp?: boolean;
  forceNewDevice?: boolean;
  forceSuspiciousIp?: boolean;
}

export function pushNotification(
  store: ModeStore,
  userId: string,
  title: string,
  message: string,
  tone: AppNotification['tone'],
  txnId?: string
): AppNotification {
  const notif: AppNotification = {
    id: nextId(store.mode === 'DEMO' ? 'NTF-D' : 'NTF', store.notifications.map((n) => n.id)),
    userId,
    title,
    message,
    tone,
    read: false,
    txnId,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  if (store.notifications.length > 100) store.notifications.pop();
  return notif;
}

export function getRiskLevel(score: number, holdThreshold = 40, blockThreshold = 70): RiskLevel {
  if (score >= blockThreshold) return 'HIGH';
  if (score >= holdThreshold) return 'MEDIUM';
  return 'LOW';
}

export function evaluateRisk(
  store: ModeStore,
  params: {
    sender: string;
    receiver: string;
    amount: number;
    actorUserId: string;
    deviceId: string;
    ipAddress: string;
    forceOtpBurst?: boolean;
    forceFailedOtp?: boolean;
    forceNewDevice?: boolean;
    forceSuspiciousIp?: boolean;
  }
): RiskRecord {
  const { settings } = store;
  const nowMs = Date.now();
  const TWO_MIN = 2 * 60 * 1000;

  // 1. OTP burst (3+ OTP requests in last 2 min or forced in DEMO)
  const recentOtpReqs = (store.otpRequestTimestamps[params.actorUserId] || []).filter(
    (ts) => nowMs - ts <= TWO_MIN
  );
  const otpBurst = Boolean((store.mode === 'DEMO' && params.forceOtpBurst) || recentOtpReqs.length >= 3);

  // 2. Failed OTP attempts
  const hasFailedOtp = store.otpChallenges.some(
    (c) => c.userId === params.actorUserId && c.attempts >= 2 && nowMs - new Date(c.createdAt).getTime() <= 10 * 60 * 1000
  );
  const failedOtpAttempts = Boolean((store.mode === 'DEMO' && params.forceFailedOtp) || hasFailedOtp);

  // 3. New or unrecognized device
  const knownDevs = store.knownDevices[params.actorUserId] || [];
  const newDevice = Boolean(
    (store.mode === 'DEMO' && params.forceNewDevice) ||
      (params.deviceId && knownDevs.length > 0 && !knownDevs.includes(params.deviceId))
  );

  // 4. Suspicious IP address
  const knownIpList = store.knownIps[params.actorUserId] || [];
  const suspiciousIp = Boolean(
    (store.mode === 'DEMO' && params.forceSuspiciousIp) ||
      params.ipAddress.startsWith('185.220.') ||
      params.ipAddress.startsWith('198.51.100.') ||
      (params.ipAddress && knownIpList.length > 0 && !knownIpList.includes(params.ipAddress))
  );

  // 5. Large amount
  const largeAmount = params.amount >= settings.largeAmountThreshold;

  // 6. Short-window velocity / duplicate within 2 minutes
  const shortWindowVelocity = store.transactions.some((t) => {
    const dt = Math.abs(nowMs - new Date(t.createdAt).getTime());
    return (
      dt <= TWO_MIN &&
      t.sender === params.sender &&
      (t.receiver === params.receiver || t.amount === params.amount)
    );
  });

  // 7. Unusual transaction pattern (amount >= 2.5x historical sender average when >= 2 txns exist)
  const senderHistory = store.transactions.filter((t) => t.sender === params.sender && t.type === 'TRANSFER');
  const avgAmount = senderHistory.length
    ? senderHistory.reduce((sum, t) => sum + t.amount, 0) / senderHistory.length
    : 0;
  const unusualPattern = senderHistory.length >= 2 && avgAmount > 0 && params.amount >= avgAmount * 2.5;

  // 8. Previously flagged beneficiary
  const receiverAcc = store.accounts.find((a) => a.accountNumber === params.receiver);
  const flaggedBeneficiary =
    store.beneficiaries.some((b) => b.accountNumber === params.receiver && b.flagged) ||
    receiverAcc?.status === 'RESTRICTED' ||
    receiverAcc?.status === 'FROZEN';

  const newBeneficiary = !store.transactions.some(
    (t) => t.sender === params.sender && t.receiver === params.receiver
  );

  let score = 0;
  if (otpBurst) score += settings.otpBurstWeight;
  if (failedOtpAttempts) score += settings.failedOtpWeight;
  if (newDevice) score += settings.newDeviceWeight;
  if (suspiciousIp) score += settings.suspiciousIpWeight;
  if (largeAmount) score += settings.largeAmountWeight;
  if (shortWindowVelocity) score += settings.shortWindowVelocityWeight;
  if (unusualPattern) score += settings.unusualPatternWeight;
  if (flaggedBeneficiary) score += settings.flaggedBeneficiaryWeight;
  if (newBeneficiary && !flaggedBeneficiary) score += settings.newBeneficiaryWeight;
  score = Math.min(100, score);

  const riskLevel = getRiskLevel(score, settings.holdScoreThreshold, settings.blockScoreThreshold);
  const recommended =
    riskLevel === 'HIGH' ? 'BLOCK' : riskLevel === 'MEDIUM' ? 'HOLD' : 'COMPLETE';

  return {
    txnId: '',
    score,
    riskLevel,
    otpBurst,
    failedOtpAttempts,
    newDevice,
    suspiciousIp,
    largeAmount,
    shortWindowVelocity,
    unusualPattern,
    flaggedBeneficiary,
    duplicate: shortWindowVelocity,
    newBeneficiary,
    recommended,
  };
}

export function processTransfer(
  store: ModeStore,
  input: TransferInput
): {
  ok: boolean;
  error?: string;
  transaction?: Transaction;
  risk?: RiskRecord;
  alert?: FraudAlert;
  caseRecord?: InvestigationCase;
  notification?: AppNotification;
} {
  const amount = Math.round(Number(input.amount));
  if (!input.sender || !input.receiver) {
    return { ok: false, error: 'Both sender and receiver accounts are required.' };
  }
  if (input.sender === input.receiver) {
    return { ok: false, error: 'Sender and receiver must be different accounts.' };
  }
  if (!Number.isFinite(amount) || amount <= 0) {
    return { ok: false, error: 'Transfer amount must be greater than PKR 0.' };
  }
  if (input.idempotencyKey) {
    const existing = store.transactions.find((t) => t.idempotencyKey === input.idempotencyKey);
    if (existing) {
      return {
        ok: false,
        error: `Duplicate submission rejected (idempotency key already processed as ${existing.id}).`,
      };
    }
  }

  const senderAcc = store.accounts.find((a) => a.accountNumber === input.sender);
  const receiverAcc = store.accounts.find((a) => a.accountNumber === input.receiver);
  if (!senderAcc || senderAcc.status !== 'ACTIVE') {
    return { ok: false, error: 'Sender account must be ACTIVE.' };
  }
  if (!receiverAcc || (receiverAcc.status !== 'ACTIVE' && !(store.mode === 'DEMO' && input.forceOtpBurst))) {
    if (!receiverAcc) return { ok: false, error: 'Receiver account not found.' };
    if (receiverAcc.status === 'CLOSED') return { ok: false, error: 'Cannot transfer to a CLOSED account.' };
  }
  if (amount > senderAcc.perTxnLimit) {
    return { ok: false, error: `Amount exceeds per-transaction limit of PKR ${senderAcc.perTxnLimit.toLocaleString()}.` };
  }

  const today = new Date().toISOString().slice(0, 10);
  const dailySent = store.transactions
    .filter(
      (t) =>
        t.sender === input.sender &&
        t.type === 'TRANSFER' &&
        t.status === 'COMPLETED' &&
        t.createdAt.startsWith(today)
    )
    .reduce((sum, t) => sum + t.amount, 0);
  if (dailySent + amount > senderAcc.dailyLimit) {
    return { ok: false, error: `Transfer exceeds daily limit of PKR ${senderAcc.dailyLimit.toLocaleString()}.` };
  }

  if (amount > senderAcc.balance) {
    return { ok: false, error: 'Insufficient sender balance. Overdraft is not permitted.' };
  }

  const deviceId = input.deviceId || 'web-browser-default';
  const ipAddress = input.ipAddress || '127.0.0.1';
  const location = input.location || (store.mode === 'DEMO' ? 'Simulated' : 'Local');

  const risk = evaluateRisk(store, {
    sender: input.sender,
    receiver: input.receiver,
    amount,
    actorUserId: input.actorUserId,
    deviceId,
    ipAddress,
    forceOtpBurst: input.forceOtpBurst,
    forceFailedOtp: input.forceFailedOtp,
    forceNewDevice: input.forceNewDevice,
    forceSuspiciousIp: input.forceSuspiciousIp,
  });

  const status: TransactionStatus =
    risk.recommended === 'BLOCK'
      ? 'BLOCKED'
      : risk.recommended === 'HOLD'
      ? 'HELD'
      : store.mode === 'REAL'
      ? 'RECEIVED'
      : 'COMPLETED';

  const txn: Transaction = {
    id: nextId(store.mode === 'DEMO' ? 'TXN-D' : 'TXN', store.transactions.map((t) => t.id)),
    type: 'TRANSFER',
    sender: input.sender,
    receiver: input.receiver,
    amount,
    status,
    riskScore: risk.score,
    riskLevel: risk.riskLevel,
    deviceId,
    ipAddress,
    location,
    idempotencyKey: input.idempotencyKey || crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  };
  risk.txnId = txn.id;

  // CRITICAL: NEVER deduct money from sender while HOLD or BLOCKED
  if (status === 'COMPLETED') {
    senderAcc.balance -= amount;
    receiverAcc.balance += amount;
  }

  store.transactions.unshift(txn);
  store.risks.unshift(risk);
  appendAuditLog(store, input.actorName, `TRANSFER_${status}`, 'TRANSACTION', txn.id);

  let alert: FraudAlert | undefined;
  let caseRecord: InvestigationCase | undefined;

  if (status === 'HELD' || status === 'BLOCKED') {
    alert = {
      id: nextId(store.mode === 'DEMO' ? 'ALT-D' : 'ALT', store.alerts.map((a) => a.id)),
      txnId: txn.id,
      severity: status === 'BLOCKED' ? 'HIGH' : 'MEDIUM',
      status: 'OPEN',
      assignedTo: 'Ayesha Khan',
      resolution: '',
      createdAt: txn.createdAt,
    };
    store.alerts.unshift(alert);
    appendAuditLog(store, 'Internal Service Engine', 'ALERT_CREATED', 'ALERT', alert.id);

    caseRecord = {
      id: nextId(store.mode === 'DEMO' ? 'CASE-D' : 'CASE', store.cases.map((c) => c.id)),
      accountId: senderAcc.id,
      customerId: senderAcc.ownerUserId || '',
      txnId: txn.id,
      alertId: alert.id,
      assignedTo: 'Ayesha Khan',
      status: 'OPEN',
      notes: `Escalated automatically (risk score ${risk.score}/100, level ${risk.riskLevel}). Funds NOT deducted.`,
      createdAt: txn.createdAt,
    };
    store.cases.unshift(caseRecord);
    appendAuditLog(store, 'Internal Service Engine', 'CASE_CREATED', 'CASE', caseRecord.id);
  }

  const tone = status === 'COMPLETED' ? 'success' : status === 'HELD' ? 'warning' : 'error';
  const msg =
    status === 'COMPLETED'
      ? `${txn.id} for PKR ${amount.toLocaleString()} completed (risk ${risk.score}).`
      : status === 'RECEIVED'
      ? `${txn.id} for PKR ${amount.toLocaleString()} is waiting for OTP verification. No money deducted yet.`
      : `${txn.id} for PKR ${amount.toLocaleString()} was ${status} (risk ${risk.score}). No money deducted.`;
  const notification = pushNotification(
    store,
    senderAcc.ownerUserId || '*',
    `Transaction ${status}`,
    msg,
    tone,
    txn.id
  );
  if (senderAcc.ownerUserId && (status === 'HELD' || status === 'BLOCKED')) {
    pushNotification(store, '*', `Fraud Alert: ${txn.id}`, msg, tone, txn.id);
  }

  saveStore(store);
  return { ok: true, transaction: txn, risk, alert, caseRecord, notification };
}

export function mandatorySecurityRecheckAndSettle(
  store: ModeStore,
  txnId: string,
  actorName: string
): { ok: boolean; error?: string; transaction?: Transaction } {
  const txn = store.transactions.find((t) => t.id === txnId);
  if (!txn) return { ok: false, error: 'Transaction not found.' };
  if (txn.status === 'COMPLETED') return { ok: true, transaction: txn };
  if (txn.status === 'BLOCKED') return { ok: false, error: 'A blocked transaction cannot be completed.' };

  const senderAcc = store.accounts.find((a) => a.accountNumber === txn.sender);
  const receiverAcc = store.accounts.find((a) => a.accountNumber === txn.receiver);
  if (!senderAcc || senderAcc.status !== 'ACTIVE') {
    return { ok: false, error: 'Security re-check failed: sender account is not ACTIVE.' };
  }
  if (!receiverAcc || receiverAcc.status !== 'ACTIVE') {
    return { ok: false, error: 'Security re-check failed: receiver account is not ACTIVE.' };
  }
  if (txn.amount > senderAcc.balance) {
    return { ok: false, error: 'Security re-check failed: insufficient sender balance.' };
  }
  if (txn.amount > senderAcc.perTxnLimit) {
    return { ok: false, error: 'Security re-check failed: exceeds per-transaction limit.' };
  }

  // Atomic settlement
  senderAcc.balance -= txn.amount;
  receiverAcc.balance += txn.amount;
  txn.status = 'COMPLETED';
  appendAuditLog(store, actorName, 'TRANSACTION_RECHECK_APPROVED_COMPLETED', 'TRANSACTION', txn.id);
  pushNotification(
    store,
    senderAcc.ownerUserId || '*',
    'Transaction Approved & Completed',
    `${txn.id} passed security re-check and settled for PKR ${txn.amount.toLocaleString()}.`,
    'success',
    txn.id
  );
  saveStore(store);
  return { ok: true, transaction: txn };
}

export function issueOtpChallenge(
  store: ModeStore,
  txnId: string,
  userId: string,
  actorName: string
): { ok: boolean; error?: string; challenge?: StoredOtpChallenge } {
  const now = Date.now();
  const COOLDOWN_MS = 10 * 1000;
  const list = (store.otpRequestTimestamps[userId] || []).filter((t) => now - t <= 2 * 60 * 1000);
  const lastReq = list[list.length - 1];
  if (store.mode === 'REAL' && lastReq && now - lastReq < COOLDOWN_MS) {
    return { ok: false, error: 'Please wait a few seconds before requesting another OTP.' };
  }
  list.push(now);
  store.otpRequestTimestamps[userId] = list;

  const code = generateOtpCode();
  const { hash, salt } = hashOtp(code);
  if (store.mode === 'REAL') console.log(`[LOCAL TEST OTP, no email is sent] ${txnId}: ${code}`);

  const challenge: StoredOtpChallenge = {
    id: nextId(store.mode === 'DEMO' ? 'OTP-D' : 'OTP', store.otpChallenges.map((c) => c.id)),
    userId,
    txnId,
    codeHash: hash,
    salt,
    attempts: 0,
    maxAttempts: 3,
    expiresAt: new Date(now + 120 * 1000).toISOString(),
    verified: false,
    deliveryStatus:
      store.mode === 'DEMO' ? 'SIMULATED_DEMO' : 'SMTP_NOT_CONFIGURED',
    demoCode: store.mode === 'DEMO' ? code : undefined,
    createdAt: new Date(now).toISOString(),
  };

  store.otpChallenges.unshift(challenge);
  appendAuditLog(
    store,
    actorName,
    list.length >= 3 ? 'OTP_BURST_DETECTED' : 'OTP_ISSUED',
    'OTP',
    challenge.id
  );
  saveStore(store);
  return { ok: true, challenge };
}

export function verifyOtpSubmission(
  store: ModeStore,
  challengeId: string,
  code: string,
  actorName: string
): { ok: boolean; blocked?: boolean; attemptsLeft?: number; error?: string; txn?: Transaction } {
  const ch = store.otpChallenges.find((c) => c.id === challengeId);
  if (!ch) return { ok: false, error: 'OTP challenge not found.' };
  if (ch.verified) return { ok: false, error: 'OTP challenge already verified.' };
  const txn = store.transactions.find((t) => t.id === ch.txnId);
  if (!txn) return { ok: false, error: 'Linked transaction not found.' };
  if (txn.status !== 'RECEIVED') return { ok: false, error: `OTP cannot change a ${txn.status} transaction.` };

  if (Date.now() > new Date(ch.expiresAt).getTime()) {
    txn.status = 'BLOCKED';
    appendAuditLog(store, actorName, 'OTP_EXPIRED_TXN_BLOCKED', 'TRANSACTION', txn.id);
    saveStore(store);
    return { ok: false, blocked: true, attemptsLeft: 0, error: 'OTP expired. Transaction BLOCKED.', txn };
  }

  if (ch.attempts >= ch.maxAttempts) {
    txn.status = 'BLOCKED';
    appendAuditLog(store, actorName, 'OTP_MAX_ATTEMPTS_BLOCKED', 'TRANSACTION', txn.id);
    saveStore(store);
    return { ok: false, blocked: true, attemptsLeft: 0, error: 'Maximum OTP attempts exceeded. Transaction BLOCKED.', txn };
  }

  if (!verifyOtpHash(code.trim(), ch.salt, ch.codeHash)) {
    ch.attempts += 1;
    const left = Math.max(0, ch.maxAttempts - ch.attempts);
    if (left === 0) {
      txn.status = 'BLOCKED';
      appendAuditLog(store, actorName, 'OTP_FAILED_TXN_BLOCKED', 'TRANSACTION', txn.id);
      pushNotification(
        store,
        '*',
        'OTP Failed — Blocked',
        `${txn.id} blocked after 3 failed OTP attempts.`,
        'error',
        txn.id
      );
      saveStore(store);
      return { ok: false, blocked: true, attemptsLeft: 0, error: '3 failed OTP attempts. Transaction BLOCKED.', txn };
    }
    appendAuditLog(store, actorName, 'OTP_VERIFY_FAILED', 'OTP', ch.id);
    saveStore(store);
    return { ok: false, attemptsLeft: left, error: `Invalid OTP. ${left} attempt(s) remaining.` };
  }

  ch.verified = true;
  const settled = mandatorySecurityRecheckAndSettle(store, txn.id, actorName);
  if (!settled.ok) {
    return { ok: false, error: settled.error };
  }
  appendAuditLog(store, actorName, 'OTP_VERIFIED_COMPLETED', 'OTP', ch.id);
  saveStore(store);
  return { ok: true, txn: settled.transaction };
}

const DEMO_SCENARIOS = [
  { name: 'Normal Transfer', sender: 'FD0000002001', receiver: 'FD0000002002', amount: 45000, forceOtpBurst: false, forceFailedOtp: false, forceNewDevice: false, forceSuspiciousIp: false },
  { name: 'OTP Burst Attack', sender: 'FD0000002002', receiver: 'FD0000002003', amount: 95000, forceOtpBurst: true, forceFailedOtp: false, forceNewDevice: false, forceSuspiciousIp: false },
  { name: 'New Device + Large Amount', sender: 'FD0000002001', receiver: 'FD0000002003', amount: 155000, forceOtpBurst: false, forceFailedOtp: false, forceNewDevice: true, forceSuspiciousIp: false },
  { name: 'Suspicious IP + Failed OTP', sender: 'FD0000002005', receiver: 'FD0000002004', amount: 185000, forceOtpBurst: true, forceFailedOtp: true, forceNewDevice: true, forceSuspiciousIp: true },
  { name: 'Routine Vendor Payment', sender: 'FD0000002002', receiver: 'FD0000002005', amount: 72000, forceOtpBurst: false, forceFailedOtp: false, forceNewDevice: false, forceSuspiciousIp: false },
];

export function runDemoSimulationTick(forcedScenarioIndex?: number) {
  const store = getModeStore('DEMO');
  const idx =
    forcedScenarioIndex !== undefined
      ? forcedScenarioIndex % DEMO_SCENARIOS.length
      : store.simulation.tickCount % DEMO_SCENARIOS.length;
  const sc = DEMO_SCENARIOS[idx];

  const result = processTransfer(store, {
    sender: sc.sender,
    receiver: sc.receiver,
    amount: sc.amount,
    actorUserId: 'USR-D05',
    actorName: 'Demo Simulation Engine',
    deviceId: sc.forceNewDevice ? `sim-device-${Date.now()}` : 'dev-imran-laptop',
    ipAddress: sc.forceSuspiciousIp ? '198.51.100.77' : '10.10.2.15',
    location: sc.forceSuspiciousIp ? 'Anonymous Proxy' : 'Lahore (Simulated)',
    forceOtpBurst: sc.forceOtpBurst,
    forceFailedOtp: sc.forceFailedOtp,
    forceNewDevice: sc.forceNewDevice,
    forceSuspiciousIp: sc.forceSuspiciousIp,
  });

  store.simulation.tickCount += 1;
  store.simulation.lastScenario = sc.name;
  store.simulation.lastEventAt = new Date().toISOString();
  saveStore(store);

  return {
    scenario: sc.name,
    scenarioName: sc.name,
    description: `${sc.sender} -> ${sc.receiver} (PKR ${sc.amount.toLocaleString()})`,
    result,
    simulation: store.simulation,
  };
}
