import express, { type NextFunction, type Request, type Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { Server as SocketIOServer } from 'socket.io';
import type {
  AccountStatus,
  AlertResolution,
  AlertStatus,
  AppMode,
  CaseStatus,
  DecisionAction,
  InvestigationReport,
  UserRole,
} from './src/types';
import { getPermissions } from './src/utils/permissions';
import { runDsaSearch, runDsaSummary } from './server/dsaBridge';
import {
  issueOtpChallenge,
  mandatorySecurityRecheckAndSettle,
  processTransfer,
  pushNotification,
  runDemoSimulationTick,
  verifyOtpSubmission,
} from './server/domain';
import { generateSessionToken, hashPassword, verifyPassword } from './server/security';
import {
  appendAuditLog,
  applyPasswordToSeedUsers,
  getModeStore,
  nextAccountNumber,
  nextId,
  resetDemoStore,
  saveStore,
  stripPassword,
  verifyAuditChain,
  type ModeStore,
  type StoredUser,
} from './server/store';

interface SessionInfo {
  token: string;
  userId: string;
  username: string;
  fullName: string;
  role: UserRole;
  activeMode: AppMode;
  expiresAt: number;
}

interface AuthedRequest extends Request {
  session?: SessionInfo;
  appMode?: AppMode;
  modeStore?: ModeStore;
}

const sessions = new Map<string, SessionInfo>();
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const DEMO_ALLOWED_ROLES = new Set<UserRole>(['ADMIN', 'ANALYST', 'SUPERVISOR']);

let simTimer: NodeJS.Timeout | null = null;

function stopSimTimer() {
  if (simTimer) {
    clearInterval(simTimer);
    simTimer = null;
  }
}

async function createServer() {
  const app = express();
  const server = http.createServer(app);

  const io = new SocketIOServer(server, {
    cors: { origin: true, credentials: true },
  });

  // Authenticate Socket.IO connections with the same server session token
  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ||
      (socket.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '');
    const sess = token ? sessions.get(token) : undefined;
    if (!sess || sess.expiresAt < Date.now()) {
      next(new Error('Unauthorized'));
      return;
    }
    socket.data.session = sess;
    next();
  });

  io.on('connection', (socket) => {
    const sess = socket.data.session as SessionInfo;
    socket.join('mode:REAL');
    if (DEMO_ALLOWED_ROLES.has(sess.role)) {
      socket.on('mode:join', (mode: AppMode) => {
        socket.leave('mode:REAL');
        socket.leave('mode:DEMO');
        if (mode === 'DEMO' && DEMO_ALLOWED_ROLES.has(sess.role)) {
          socket.join('mode:DEMO');
        } else {
          socket.join('mode:REAL');
        }
      });
    }
  });

  function emitModeEvent(mode: AppMode, event: string, payload: unknown) {
    io.to(`mode:${mode}`).emit(event, payload);
  }

  function startSimTimer() {
    stopSimTimer();
    simTimer = setInterval(() => {
      const demo = getModeStore('DEMO');
      if (demo.simulation.status !== 'RUNNING') {
        stopSimTimer();
        return;
      }
      const tick = runDemoSimulationTick();
      emitModeEvent('DEMO', 'simulation:tick', tick);
      if (tick.result.alert) emitModeEvent('DEMO', 'alert:created', tick.result.alert);
      if (tick.result.transaction) {
        emitModeEvent('DEMO', 'transaction:updated', tick.result.transaction);
      }
    }, 3500);
  }

  app.use(express.json({ limit: '1mb' }));

  // Auth middleware
  function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    const sess = token ? sessions.get(token) : undefined;
    if (!sess || sess.expiresAt < Date.now()) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const requestedModeHeader = String(req.headers['x-app-mode'] || '').toUpperCase();
    const desiredMode: AppMode = requestedModeHeader === 'DEMO' ? 'DEMO' : 'REAL';
    if (desiredMode === 'DEMO' && !DEMO_ALLOWED_ROLES.has(sess.role)) {
      res.status(403).json({ error: 'Demo Mode is restricted to Admin, Analyst, and Supervisor.' });
      return;
    }

    req.session = sess;
    req.appMode = desiredMode;
    req.modeStore = getModeStore(desiredMode);
    next();
  }

  function requirePerm(check: (p: ReturnType<typeof getPermissions>) => boolean, message?: string) {
    return (req: AuthedRequest, res: Response, next: NextFunction) => {
      const perms = getPermissions(req.session?.role);
      if (!check(perms)) {
        res.status(403).json({ error: message || 'Forbidden for your role.' });
        return;
      }
      next();
    };
  }

  // ---------- PUBLIC AUTH ROUTES ----------
  app.get('/api/auth/setup-status', (_req, res) => {
    const real = getModeStore('REAL');
    const admin = real.users.find((u) => u.role === 'ADMIN');
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const needsSetup = !envConfigured && (!admin || !admin.passwordHash);
    res.json({ needsSetup, envConfigured });
  });

  app.post('/api/auth/setup-admin', (req, res) => {
    const real = getModeStore('REAL');
    const demo = getModeStore('DEMO');
    const envConfigured = Boolean(process.env.ADMIN_PASSCODE?.trim());
    const admin = real.users.find((u) => u.role === 'ADMIN');
    if (envConfigured || (admin && admin.passwordHash)) {
      res.status(409).json({ error: 'Initial setup is already completed.' });
      return;
    }
    const password = String(req.body?.password || '');
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    applyPasswordToSeedUsers(real, password);
    applyPasswordToSeedUsers(demo, password);
    real.adminClaimed = true;
    demo.adminClaimed = true;
    appendAuditLog(real, 'Initial Setup', 'ADMIN_CREDENTIAL_INITIALIZED', 'SYSTEM', 'SETUP');
    saveStore(real);
    saveStore(demo);
    res.json({
      ok: true,
      message: 'Initial credentials configured for Admin and sample staff/customer accounts.',
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const real = getModeStore('REAL');
    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Full name must be at least 2 characters.' });
      return;
    }
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) {
      res.status(400).json({ error: 'Username must be 3–32 lowercase letters, numbers, dots, underscores, or hyphens.' });
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (real.users.some((u) => u.username === username || u.email === email)) {
      res.status(409).json({ error: 'Username or email is already registered.' });
      return;
    }

    const user: StoredUser = {
      id: nextId('USR', real.users.map((u) => u.id)),
      username,
      email,
      fullName,
      passwordHash: hashPassword(password),
      role: 'CUSTOMER',
      active: true,
      activated: false, // Requires Admin activation
      createdAt: new Date().toISOString(),
    };
    real.users.unshift(user);

    const acc = {
      id: nextId('ACC', real.accounts.map((a) => a.id)),
      accountNumber: nextAccountNumber(real),
      holderName: fullName,
      ownerUserId: user.id,
      balance: 0,
      currency: 'PKR' as const,
      dailyLimit: 500000,
      perTxnLimit: 250000,
      status: 'PENDING' as AccountStatus,
    };
    real.accounts.unshift(acc);
    appendAuditLog(real, fullName, 'CUSTOMER_REGISTERED', 'USER', user.id);
    pushNotification(
      real,
      '*',
      'New Customer Registration',
      `${fullName} (${email}) registered and is awaiting Admin activation.`,
      'info'
    );
    saveStore(real);
    emitModeEvent('REAL', 'notification:created', { title: 'New Customer Registration' });
    res.status(201).json({
      ok: true,
      user: stripPassword(user),
      account: acc,
      message: 'Registration submitted. An Admin must activate your account before login.',
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const real = getModeStore('REAL');
    const identifier = String(req.body?.username || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    const user = real.users.find(
      (u) => u.username.toLowerCase() === identifier || u.email.toLowerCase() === identifier
    );
    if (!user || user.role === 'SERVICE') {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }
    if (!user.active) {
      res.status(403).json({ error: 'Your account is disabled. Contact an administrator.' });
      return;
    }
    if (!user.activated) {
      res.status(403).json({ error: 'Account is pending Admin activation.' });
      return;
    }
    if (!user.passwordHash || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const token = generateSessionToken();
    const sess: SessionInfo = {
      token,
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
      activeMode: 'REAL',
      expiresAt: Date.now() + SESSION_TTL_MS,
    };
    sessions.set(token, sess);
    appendAuditLog(real, user.fullName, 'LOGIN', 'USER', user.id);
    saveStore(real);
    res.json({ token, user: stripPassword(user), mode: 'REAL' });
  });

  app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
    if (req.session) {
      const real = getModeStore('REAL');
      appendAuditLog(real, req.session.fullName, 'LOGOUT', 'USER', req.session.userId);
      saveStore(real);
      sessions.delete(req.session.token);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthedRequest, res) => {
    const real = getModeStore('REAL');
    const u = real.users.find((x) => x.id === req.session!.userId);
    if (!u) {
      res.status(401).json({ error: 'User not found.' });
      return;
    }
    res.json({ user: stripPassword(u), mode: req.appMode });
  });

  // ---------- MODE-ISOLATED BOOTSTRAP STATE ----------
  app.get('/api/state', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    const isCustomer = sess.role === 'CUSTOMER';

    const accounts = isCustomer
      ? store.accounts.filter((a) => a.ownerUserId === sess.userId)
      : store.accounts;
    const myAccountNumbers = new Set(accounts.map((a) => a.accountNumber));

    const transactions = isCustomer
      ? store.transactions.filter(
          (t) => myAccountNumbers.has(t.sender) || myAccountNumbers.has(t.receiver)
        )
      : store.transactions;
    const txnIds = new Set(transactions.map((t) => t.id));

    const notifications = isCustomer
      ? store.notifications.filter((n) => n.userId === sess.userId)
      : store.notifications;

    res.json({
      mode: store.mode,
      accounts,
      beneficiaries: isCustomer
        ? store.beneficiaries.filter((b) => b.ownerUserId === sess.userId)
        : store.beneficiaries,
      transactions,
      risks: isCustomer ? store.risks.filter((r) => txnIds.has(r.txnId)) : store.risks,
      alerts: isCustomer ? [] : store.alerts,
      reversals: isCustomer ? [] : store.reversals,
      cases: isCustomer ? [] : store.cases,
      reports: isCustomer ? [] : store.reports,
      reviewRequests: isCustomer
        ? store.reviewRequests.filter((rr) => rr.customerId === sess.userId)
        : store.reviewRequests,
      notifications,
      otpChallenges: store.otpChallenges
        .filter((c) => !isCustomer || c.userId === sess.userId)
        .map((c) => ({
          id: c.id,
          txnId: c.txnId,
          attempts: c.attempts,
          maxAttempts: c.maxAttempts,
          expiresAt: c.expiresAt,
          deliveryStatus: c.deliveryStatus,
          verified: c.verified,
          demoCode: store.mode === 'DEMO' ? c.demoCode : undefined,
        })),
      users: isCustomer ? [] : store.users.map(stripPassword),
      auditLogs: isCustomer ? [] : [...store.auditLogs].reverse(),
      settings: store.settings,
      simulation: store.simulation,
    });
  });

  // ---------- ACCOUNTS ----------
  app.post('/api/accounts', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    if (sess.role !== 'ADMIN' && sess.role !== 'CUSTOMER') {
      res.status(403).json({ error: 'Only Admin or Customer can open accounts.' });
      return;
    }
    const holderName = String(req.body?.holderName || sess.fullName).trim();
    const balance = Math.max(0, Math.round(Number(req.body?.balance || 0)));
    if (holderName.length < 2) {
      res.status(400).json({ error: 'Holder name must be at least 2 characters.' });
      return;
    }
    const acc = {
      id: nextId(store.mode === 'DEMO' ? 'ACC-D' : 'ACC', store.accounts.map((a) => a.id)),
      accountNumber: nextAccountNumber(store),
      holderName,
      ownerUserId: sess.role === 'CUSTOMER' ? sess.userId : req.body?.ownerUserId,
      balance: sess.role === 'CUSTOMER' ? 0 : balance,
      currency: 'PKR' as const,
      dailyLimit: 500000,
      perTxnLimit: 250000,
      status: (sess.role === 'CUSTOMER' ? 'PENDING' : 'ACTIVE') as AccountStatus,
    };
    store.accounts.unshift(acc);
    appendAuditLog(store, sess.fullName, 'ACCOUNT_CREATED', 'ACCOUNT', acc.id);
    saveStore(store);
    res.status(201).json({ account: acc });
  });

  app.patch('/api/accounts/:id/status', requireAuth, requirePerm((p) => p.canRestrictCloseAccounts), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const acc = store.accounts.find((a) => a.id === req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const nextStatus = String(req.body?.status || '').toUpperCase() as AccountStatus;
    if (!['ACTIVE', 'FROZEN', 'RESTRICTED', 'CLOSED'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid account status.' });
      return;
    }
    if (nextStatus === 'CLOSED' && acc.balance !== 0) {
      res.status(400).json({ error: 'Account can only be closed when balance is PKR 0.' });
      return;
    }
    acc.status = nextStatus;
    appendAuditLog(store, req.session!.fullName, `ACCOUNT_${nextStatus}`, 'ACCOUNT', acc.id);
    saveStore(store);
    res.json({ account: acc });
  });

  app.patch('/api/accounts/:id/limits', requireAuth, requirePerm((p) => p.canFinalDecision), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const acc = store.accounts.find((a) => a.id === req.params.id);
    if (!acc) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const dailyLimit = Math.round(Number(req.body?.dailyLimit));
    const perTxnLimit = Math.round(Number(req.body?.perTxnLimit));
    if (!Number.isFinite(dailyLimit) || dailyLimit < 1000 || !Number.isFinite(perTxnLimit) || perTxnLimit < 1000) {
      res.status(400).json({ error: 'Limits must be at least PKR 1,000.' });
      return;
    }
    acc.dailyLimit = dailyLimit;
    acc.perTxnLimit = perTxnLimit;
    appendAuditLog(store, req.session!.fullName, 'ACCOUNT_LIMITS_UPDATED', 'ACCOUNT', acc.id);
    saveStore(store);
    res.json({ account: acc });
  });

  // ---------- BENEFICIARIES ----------
  app.post('/api/beneficiaries', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    if (sess.role !== 'CUSTOMER') {
      res.status(403).json({ error: 'Only customers manage their beneficiaries.' });
      return;
    }
    const accountNumber = String(req.body?.accountNumber || '').trim().toUpperCase();
    const nickname = String(req.body?.nickname || '').trim();
    if (!accountNumber || nickname.length < 2) {
      res.status(400).json({ error: 'Account number and nickname are required.' });
      return;
    }
    const targetAcc = store.accounts.find((a) => a.accountNumber === accountNumber);
    const flagged = targetAcc?.status === 'RESTRICTED' || targetAcc?.status === 'FROZEN';
    const ben = {
      id: nextId(store.mode === 'DEMO' ? 'BEN-D' : 'BEN', store.beneficiaries.map((b) => b.id)),
      ownerUserId: sess.userId,
      accountNumber,
      nickname,
      flagged,
      createdAt: new Date().toISOString(),
    };
    store.beneficiaries.unshift(ben);
    appendAuditLog(store, sess.fullName, 'BENEFICIARY_ADDED', 'BENEFICIARY', ben.id);
    saveStore(store);
    res.status(201).json({ beneficiary: ben });
  });

  app.delete('/api/beneficiaries/:id', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    const idx = store.beneficiaries.findIndex(
      (b) => b.id === req.params.id && b.ownerUserId === sess.userId
    );
    if (idx === -1) {
      res.status(404).json({ error: 'Beneficiary not found.' });
      return;
    }
    const [removed] = store.beneficiaries.splice(idx, 1);
    appendAuditLog(store, sess.fullName, 'BENEFICIARY_REMOVED', 'BENEFICIARY', removed.id);
    saveStore(store);
    res.json({ ok: true });
  });

  // ---------- TRANSACTIONS ----------
  app.post('/api/transactions', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    if (sess.role !== 'CUSTOMER' && !(store.mode === 'DEMO' && DEMO_ALLOWED_ROLES.has(sess.role))) {
      res.status(403).json({ error: 'Only Customers (or authorized staff in Demo Mode) can initiate transfers.' });
      return;
    }
    const sender = String(req.body?.sender || '').trim();
    const senderAcc = store.accounts.find((a) => a.accountNumber === sender);
    if (sess.role === 'CUSTOMER' && (!senderAcc || senderAcc.ownerUserId !== sess.userId)) {
      res.status(403).json({ error: 'You can only transfer from your own account.' });
      return;
    }

    const result = processTransfer(store, {
      sender,
      receiver: String(req.body?.receiver || '').trim(),
      amount: Number(req.body?.amount),
      actorUserId: sess.userId,
      actorName: sess.fullName,
      deviceId: String(req.body?.deviceId || 'web-client'),
      ipAddress: String(req.body?.ipAddress || req.ip || '127.0.0.1'),
      location: String(req.body?.location || ''),
      idempotencyKey: req.body?.idempotencyKey ? String(req.body.idempotencyKey) : undefined,
      forceOtpBurst: Boolean(req.body?.forceOtpBurst),
      forceFailedOtp: Boolean(req.body?.forceFailedOtp),
      forceNewDevice: Boolean(req.body?.forceNewDevice),
      forceSuspiciousIp: Boolean(req.body?.forceSuspiciousIp),
    });

    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    emitModeEvent(store.mode, 'transaction:updated', result.transaction);
    if (result.alert) emitModeEvent(store.mode, 'alert:created', result.alert);
    if (result.notification) emitModeEvent(store.mode, 'notification:created', result.notification);
    res.status(201).json(result);
  });

  // ---------- OTP CHALLENGES ----------
  app.post('/api/otp/request', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    const txnId = String(req.body?.txnId || '').trim();
    const txn = store.transactions.find((t) => t.id === txnId);
    if (!txn) {
      res.status(404).json({ error: 'Transaction not found.' });
      return;
    }
    const owner = store.accounts.find((a) => a.accountNumber === txn.sender)?.ownerUserId;
    if (store.mode === 'REAL' && owner !== sess.userId) {
      res.status(403).json({ error: 'Only the account owner can request this OTP.' });
      return;
    }
    if (txn.status !== 'RECEIVED') {
      res.status(400).json({ error: `No OTP for a ${txn.status} transaction.` });
      return;
    }
    const result = issueOtpChallenge(store, txnId, sess.userId, sess.fullName);
    if (!result.ok || !result.challenge) {
      res.status(429).json({ error: result.error });
      return;
    }
    const c = result.challenge;
    res.status(201).json({
      challenge: {
        id: c.id,
        txnId: c.txnId,
        attempts: c.attempts,
        maxAttempts: c.maxAttempts,
        expiresAt: c.expiresAt,
        deliveryStatus: c.deliveryStatus,
        demoCode: store.mode === 'DEMO' ? c.demoCode : undefined,
      },
    });
  });

  app.post('/api/otp/verify', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    const challengeId = String(req.body?.challengeId || '').trim();
    const code = String(req.body?.code || '').trim();
    const challenge = store.otpChallenges.find((c) => c.id === challengeId);
    if (store.mode === 'REAL' && challenge && challenge.userId !== sess.userId) {
      res.status(403).json({ error: 'This OTP belongs to another user.' });
      return;
    }
    const result = verifyOtpSubmission(store, challengeId, code, sess.fullName);
    if (result.txn) emitModeEvent(store.mode, 'transaction:updated', result.txn);
    if (!result.ok) {
      res.status(result.blocked ? 403 : 400).json(result);
      return;
    }
    res.json(result);
  });

  // ---------- ALERTS & CASES ----------
  app.patch('/api/alerts/:id', requireAuth, requirePerm((p) => p.canManageAlertsAndCases), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const alert = store.alerts.find((a) => a.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }
    if (req.body?.status) alert.status = req.body.status as AlertStatus;
    if (req.body?.assignedTo) alert.assignedTo = String(req.body.assignedTo);
    if (req.body?.resolution !== undefined) alert.resolution = req.body.resolution as AlertResolution | '';
    appendAuditLog(store, req.session!.fullName, 'ALERT_UPDATED', 'ALERT', alert.id);
    saveStore(store);
    emitModeEvent(store.mode, 'alert:created', alert);
    res.json({ alert });
  });

  app.patch('/api/cases/:id', requireAuth, requirePerm((p) => p.canManageAlertsAndCases), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const item = store.cases.find((c) => c.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    if (req.body?.status) item.status = req.body.status as CaseStatus;
    if (req.body?.assignedTo) item.assignedTo = String(req.body.assignedTo);
    if (req.body?.notes !== undefined) item.notes = String(req.body.notes);
    appendAuditLog(store, req.session!.fullName, 'CASE_UPDATED', 'CASE', item.id);
    saveStore(store);
    res.json({ caseRecord: item });
  });

  // ---------- INVESTIGATION REPORTS (VERSIONED!) ----------
  app.post('/api/reports', requireAuth, requirePerm((p) => p.canCreateReports), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    const caseId = String(req.body?.caseId || '').trim();
    const caseRecord = store.cases.find((c) => c.id === caseId);
    if (!caseRecord) {
      res.status(404).json({ error: 'Case not found.' });
      return;
    }
    const txn = store.transactions.find((t) => t.id === caseRecord.txnId);
    const risk = store.risks.find((r) => r.txnId === caseRecord.txnId);
    const indicators: string[] = [];
    if (risk?.otpBurst) indicators.push('OTP burst');
    if (risk?.failedOtpAttempts) indicators.push('Failed OTP attempts');
    if (risk?.newDevice) indicators.push('New device');
    if (risk?.suspiciousIp) indicators.push('Suspicious IP');
    if (risk?.largeAmount) indicators.push('Large amount');
    if (risk?.shortWindowVelocity) indicators.push('Short-window velocity');
    if (risk?.unusualPattern) indicators.push('Unusual pattern');
    if (risk?.flaggedBeneficiary) indicators.push('Flagged beneficiary');

    const parentId = req.body?.parentReportId ? String(req.body.parentReportId) : null;
    const prevVersions = store.reports.filter((r) => r.caseId === caseId);
    const nextVersion = prevVersions.reduce((m, r) => Math.max(m, r.version), 0) + 1;

    const now = new Date().toISOString();
    const report: InvestigationReport = {
      id: nextId(store.mode === 'DEMO' ? 'RPT-D' : 'RPT', store.reports.map((r) => r.id)),
      caseId,
      customerId: caseRecord.customerId,
      txnId: caseRecord.txnId,
      version: nextVersion,
      parentReportId: parentId,
      status: 'DRAFT',
      fraudIndicators: indicators,
      evidence: String(req.body?.evidence || ''),
      riskScore: risk?.score ?? 0,
      riskLevel: risk?.riskLevel ?? 'LOW',
      otpSummary: String(req.body?.otpSummary || 'No OTP failures recorded.'),
      deviceSummary: String(req.body?.deviceSummary || txn?.deviceId || 'Unknown'),
      ipSummary: String(req.body?.ipSummary || `${txn?.ipAddress || 'Unknown'} (${txn?.location || 'N/A'})`),
      transactionHistorySummary: String(req.body?.transactionHistorySummary || 'Checked recent account history.'),
      findings: String(req.body?.findings || ''),
      recommendation: (['APPROVE', 'REJECT', 'KEEP_ON_HOLD'].includes(req.body?.recommendation)
        ? req.body.recommendation
        : 'KEEP_ON_HOLD') as DecisionAction,
      supervisorComments: '',
      supervisorRecommendation: '',
      supervisorReviewedBy: '',
      supervisorReviewedAt: '',
      adminDecision: '',
      adminComments: '',
      adminDecidedBy: '',
      adminDecidedAt: '',
      createdBy: sess.fullName,
      createdAt: now,
      updatedAt: now,
    };
    store.reports.unshift(report);
    appendAuditLog(store, sess.fullName, parentId ? 'REPORT_REVISED' : 'REPORT_CREATED', 'REPORT', report.id);
    saveStore(store);
    res.status(201).json({ report });
  });

  app.patch('/api/reports/:id', requireAuth, requirePerm((p) => p.canCreateReports), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const rpt = store.reports.find((r) => r.id === req.params.id);
    if (!rpt) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    if (rpt.status !== 'DRAFT') {
      res.status(409).json({
        error: 'Submitted reports cannot be edited directly. Create a revised version instead.',
      });
      return;
    }
    if (req.body?.evidence !== undefined) rpt.evidence = String(req.body.evidence);
    if (req.body?.findings !== undefined) rpt.findings = String(req.body.findings);
    if (req.body?.otpSummary !== undefined) rpt.otpSummary = String(req.body.otpSummary);
    if (req.body?.deviceSummary !== undefined) rpt.deviceSummary = String(req.body.deviceSummary);
    if (req.body?.ipSummary !== undefined) rpt.ipSummary = String(req.body.ipSummary);
    if (req.body?.transactionHistorySummary !== undefined) {
      rpt.transactionHistorySummary = String(req.body.transactionHistorySummary);
    }
    if (['APPROVE', 'REJECT', 'KEEP_ON_HOLD'].includes(req.body?.recommendation)) {
      rpt.recommendation = req.body.recommendation as DecisionAction;
    }
    rpt.updatedAt = new Date().toISOString();
    appendAuditLog(store, req.session!.fullName, 'REPORT_DRAFT_SAVED', 'REPORT', rpt.id);
    saveStore(store);
    res.json({ report: rpt });
  });

  app.post('/api/reports/:id/submit', requireAuth, requirePerm((p) => p.canCreateReports), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const rpt = store.reports.find((r) => r.id === req.params.id);
    if (!rpt || rpt.status !== 'DRAFT') {
      res.status(400).json({ error: 'Only DRAFT reports can be submitted.' });
      return;
    }
    if (rpt.findings.trim().length < 5) {
      res.status(400).json({ error: 'Enter investigation findings before submitting.' });
      return;
    }
    rpt.status = 'SUBMITTED';
    rpt.updatedAt = new Date().toISOString();
    appendAuditLog(store, req.session!.fullName, 'REPORT_SUBMITTED_TO_SUPERVISOR', 'REPORT', rpt.id);
    pushNotification(store, '*', 'Report Submitted', `${rpt.id} (v${rpt.version}) submitted for Supervisor review.`, 'info', rpt.txnId);
    saveStore(store);
    emitModeEvent(store.mode, 'notification:created', { title: 'Report Submitted' });
    res.json({ report: rpt });
  });

  app.post('/api/reports/:id/supervisor-review', requireAuth, requirePerm((p) => p.canReviewReports), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const rpt = store.reports.find((r) => r.id === req.params.id);
    if (!rpt || rpt.status !== 'SUBMITTED') {
      res.status(400).json({ error: 'Report must be SUBMITTED before Supervisor review.' });
      return;
    }
    const comments = String(req.body?.comments || '').trim();
    const rec = req.body?.recommendation as DecisionAction;
    if (comments.length < 3 || !['APPROVE', 'REJECT', 'KEEP_ON_HOLD'].includes(rec)) {
      res.status(400).json({ error: 'Provide review comments and a recommendation.' });
      return;
    }
    rpt.supervisorComments = comments;
    rpt.supervisorRecommendation = rec;
    rpt.supervisorReviewedBy = req.session!.fullName;
    rpt.supervisorReviewedAt = new Date().toISOString();
    rpt.status = 'SUPERVISOR_REVIEWED';
    rpt.updatedAt = rpt.supervisorReviewedAt;
    appendAuditLog(store, req.session!.fullName, 'REPORT_SUPERVISOR_REVIEWED', 'REPORT', rpt.id);
    saveStore(store);
    res.json({ report: rpt });
  });

  app.post('/api/reports/:id/admin-decision', requireAuth, requirePerm((p) => p.canFinalDecision), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const rpt = store.reports.find((r) => r.id === req.params.id);
    if (!rpt) {
      res.status(404).json({ error: 'Report not found.' });
      return;
    }
    const decision = req.body?.decision as DecisionAction;
    const comments = String(req.body?.comments || '').trim();
    if (!['APPROVE', 'REJECT', 'KEEP_ON_HOLD'].includes(decision)) {
      res.status(400).json({ error: 'Invalid decision.' });
      return;
    }

    if (decision === 'APPROVE') {
      const check = mandatorySecurityRecheckAndSettle(store, rpt.txnId, req.session!.fullName);
      if (!check.ok) {
        res.status(400).json({ error: check.error });
        return;
      }
      emitModeEvent(store.mode, 'transaction:updated', check.transaction);
    } else if (decision === 'REJECT') {
      const txn = store.transactions.find((t) => t.id === rpt.txnId);
      if (txn && txn.status !== 'COMPLETED') {
        txn.status = 'BLOCKED';
        emitModeEvent(store.mode, 'transaction:updated', txn);
      }
    }

    rpt.adminDecision = decision;
    rpt.adminComments = comments;
    rpt.adminDecidedBy = req.session!.fullName;
    rpt.adminDecidedAt = new Date().toISOString();
    rpt.status = 'FINALIZED';
    rpt.updatedAt = rpt.adminDecidedAt;

    // Sync matching review requests
    for (const rr of store.reviewRequests.filter((r) => r.txnId === rpt.txnId)) {
      rr.status = decision === 'APPROVE' ? 'APPROVED' : decision === 'REJECT' ? 'REJECTED' : 'KEEP_ON_HOLD';
      rr.adminNote = comments;
      rr.decidedBy = req.session!.fullName;
      rr.updatedAt = rpt.adminDecidedAt;
    }

    appendAuditLog(store, req.session!.fullName, `ADMIN_DECISION_${decision}`, 'REPORT', rpt.id);
    saveStore(store);
    res.json({ report: rpt });
  });

  // ---------- FALSE POSITIVE REVIEW REQUESTS ----------
  app.post('/api/review-requests', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const sess = req.session!;
    if (sess.role !== 'CUSTOMER') {
      res.status(403).json({ error: 'Only customers submit false-positive review requests.' });
      return;
    }
    const txnId = String(req.body?.txnId || '').trim();
    const reason = String(req.body?.reason || '').trim();
    const txn = store.transactions.find((t) => t.id === txnId);
    if (!txn || (txn.status !== 'HELD' && txn.status !== 'BLOCKED')) {
      res.status(400).json({ error: 'Select a HELD or BLOCKED transaction to request review.' });
      return;
    }
    if (reason.length < 5) {
      res.status(400).json({ error: 'Provide a clear explanation (at least 5 characters).' });
      return;
    }
    const now = new Date().toISOString();
    const rr = {
      id: nextId(store.mode === 'DEMO' ? 'RR-D' : 'RR', store.reviewRequests.map((r) => r.id)),
      txnId,
      customerId: sess.userId,
      customerName: sess.fullName,
      reason,
      status: 'PENDING' as const,
      adminNote: '',
      decidedBy: '',
      createdAt: now,
      updatedAt: now,
    };
    store.reviewRequests.unshift(rr);
    appendAuditLog(store, sess.fullName, 'REVIEW_REQUEST_SUBMITTED', 'REVIEW_REQUEST', rr.id);
    pushNotification(store, '*', 'False Positive Review Request', `${sess.fullName} requested review on ${txnId}.`, 'warning', txnId);
    saveStore(store);
    emitModeEvent(store.mode, 'notification:created', { title: 'Review Request' });
    res.status(201).json({ reviewRequest: rr });
  });

  // ---------- REVERSALS ----------
  app.post('/api/reversals', requireAuth, requirePerm((p) => p.canRequestReversal), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const txnId = String(req.body?.txnId || '').trim();
    const reason = String(req.body?.reason || '').trim();
    if (!txnId || reason.length < 5) {
      res.status(400).json({ error: 'Transaction and reason (min 5 chars) are required.' });
      return;
    }
    const rev = {
      id: nextId(store.mode === 'DEMO' ? 'REV-D' : 'REV', store.reversals.map((r) => r.id)),
      txnId,
      reason,
      requestedBy: req.session!.fullName,
      decidedBy: '',
      status: 'PENDING' as const,
      createdAt: new Date().toISOString(),
    };
    store.reversals.unshift(rev);
    appendAuditLog(store, req.session!.fullName, 'REVERSAL_REQUESTED', 'REVERSAL', rev.id);
    saveStore(store);
    res.status(201).json({ reversal: rev });
  });

  app.post('/api/reversals/:id/decide', requireAuth, requirePerm((p) => p.canApproveReversal), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const rev = store.reversals.find((r) => r.id === req.params.id);
    if (!rev || rev.status !== 'PENDING') {
      res.status(404).json({ error: 'Pending reversal not found.' });
      return;
    }
    if (rev.requestedBy.toLowerCase() === req.session!.fullName.toLowerCase()) {
      res.status(403).json({ error: 'Requester cannot approve or reject their own reversal.' });
      return;
    }
    const decision = req.body?.decision === 'APPROVED' ? 'APPROVED' : 'REJECTED';
    rev.status = decision;
    rev.decidedBy = req.session!.fullName;
    if (decision === 'APPROVED') {
      const orig = store.transactions.find((t) => t.id === rev.txnId);
      if (orig && orig.status === 'COMPLETED') {
        const sAcc = store.accounts.find((a) => a.accountNumber === orig.sender);
        const rAcc = store.accounts.find((a) => a.accountNumber === orig.receiver);
        if (sAcc) sAcc.balance += orig.amount;
        if (rAcc) rAcc.balance = Math.max(0, rAcc.balance - orig.amount);
        store.transactions.unshift({
          id: nextId(store.mode === 'DEMO' ? 'TXN-D' : 'TXN', store.transactions.map((t) => t.id)),
          type: 'REVERSAL',
          sender: orig.receiver,
          receiver: orig.sender,
          amount: orig.amount,
          status: 'COMPLETED',
          riskScore: 0,
          riskLevel: 'LOW',
          createdAt: new Date().toISOString(),
        });
      }
    }
    appendAuditLog(store, req.session!.fullName, `REVERSAL_${decision}`, 'REVERSAL', rev.id);
    saveStore(store);
    res.json({ reversal: rev });
  });

  // ---------- USERS & CUSTOMER ACTIVATION ----------
  app.post('/api/users', requireAuth, requirePerm((p) => p.canManageUsers), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const fullName = String(req.body?.fullName || '').trim();
    const username = String(req.body?.username || '').trim().toLowerCase();
    const email = String(req.body?.email || `${username}@fraudshield.local`).trim().toLowerCase();
    const role = String(req.body?.role || 'ANALYST').toUpperCase() as UserRole;
    const password = String(req.body?.password || '');

    if (!['CUSTOMER', 'ANALYST', 'SUPERVISOR', 'ADMIN', 'AUDITOR'].includes(role)) {
      res.status(400).json({ error: 'Invalid role. Teller role is not supported.' });
      return;
    }
    if (fullName.length < 2 || !/^[a-z0-9._-]{3,32}$/.test(username) || password.length < 6) {
      res.status(400).json({ error: 'Provide valid full name, username, and password (min 6 chars).' });
      return;
    }
    if (store.users.some((u) => u.username === username)) {
      res.status(409).json({ error: 'Username already exists.' });
      return;
    }
    const user: StoredUser = {
      id: nextId(store.mode === 'DEMO' ? 'USR-D' : 'USR', store.users.map((u) => u.id)),
      username,
      email,
      fullName,
      passwordHash: hashPassword(password),
      role,
      active: true,
      activated: true,
      createdAt: new Date().toISOString(),
    };
    store.users.unshift(user);
    appendAuditLog(store, req.session!.fullName, 'USER_CREATED', 'USER', user.id);
    saveStore(store);
    res.status(201).json({ user: stripPassword(user) });
  });

  app.post('/api/users/:id/activate', requireAuth, requirePerm((p) => p.canActivateCustomers), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const u = store.users.find((x) => x.id === req.params.id);
    if (!u) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    u.activated = true;
    for (const acc of store.accounts.filter((a) => a.ownerUserId === u.id && a.status === 'PENDING')) {
      acc.status = 'ACTIVE';
    }
    appendAuditLog(store, req.session!.fullName, 'CUSTOMER_ACTIVATED', 'USER', u.id);
    saveStore(store);
    res.json({ user: stripPassword(u) });
  });

  app.patch('/api/users/:id', requireAuth, requirePerm((p) => p.canManageUsers), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const u = store.users.find((x) => x.id === req.params.id);
    if (!u || u.role === 'SERVICE') {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    if (req.body?.role && ['CUSTOMER', 'ANALYST', 'SUPERVISOR', 'ADMIN', 'AUDITOR'].includes(req.body.role)) {
      u.role = req.body.role as UserRole;
    }
    if (typeof req.body?.active === 'boolean') {
      u.active = req.body.active;
    }
    appendAuditLog(store, req.session!.fullName, 'USER_UPDATED', 'USER', u.id);
    saveStore(store);
    res.json({ user: stripPassword(u) });
  });

  // ---------- CONFIGURABLE RISK SETTINGS ----------
  app.put('/api/settings', requireAuth, requirePerm((p) => p.canManageSettings), (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    const next = { ...store.settings };
    const keys = [
      'largeAmountThreshold',
      'holdScoreThreshold',
      'blockScoreThreshold',
      'otpBurstWeight',
      'failedOtpWeight',
      'newDeviceWeight',
      'suspiciousIpWeight',
      'largeAmountWeight',
      'shortWindowVelocityWeight',
      'unusualPatternWeight',
      'flaggedBeneficiaryWeight',
      'duplicateWeight',
      'newBeneficiaryWeight',
    ] as const;
    for (const k of keys) {
      if (req.body?.[k] !== undefined) {
        const val = Math.round(Number(req.body[k]));
        if (Number.isFinite(val) && val >= 0) next[k] = val;
      }
    }
    store.settings = next;
    appendAuditLog(store, req.session!.fullName, 'RISK_SETTINGS_UPDATED', 'SETTINGS', 'RISK_RULES');
    saveStore(store);
    res.json({ settings: store.settings });
  });

  // ---------- AUDIT CHAIN VERIFICATION ----------
  app.get('/api/audit-logs/verify', requireAuth, requirePerm((p) => p.canViewAuditLogs), (req: AuthedRequest, res) => {
    res.json(verifyAuditChain(req.modeStore!));
  });

  // ---------- NOTIFICATIONS ----------
  app.post('/api/notifications/read-all', requireAuth, (req: AuthedRequest, res) => {
    const store = req.modeStore!;
    for (const n of store.notifications) {
      if (n.userId === '*' || n.userId === req.session!.userId) n.read = true;
    }
    saveStore(store);
    res.json({ ok: true });
  });

  // ---------- DEMO SIMULATION CONTROLS (STRICTLY DEMO MODE) ----------
  function requireDemoSimulation(req: AuthedRequest, res: Response, next: NextFunction) {
    if (req.appMode !== 'DEMO') {
      res.status(403).json({ error: 'Simulation controls are only available in Demo Mode.' });
      return;
    }
    if (!DEMO_ALLOWED_ROLES.has(req.session!.role)) {
      res.status(403).json({ error: 'Only Admin, Analyst, and Supervisor can run simulations.' });
      return;
    }
    next();
  }

  app.post('/api/simulation/start', requireAuth, requireDemoSimulation, (req: AuthedRequest, res) => {
    const demo = getModeStore('DEMO');
    demo.simulation.status = 'RUNNING';
    appendAuditLog(demo, req.session!.fullName, 'SIMULATION_STARTED', 'SIMULATION', 'DEMO');
    saveStore(demo);
    startSimTimer();
    const firstTick = runDemoSimulationTick();
    emitModeEvent('DEMO', 'simulation:tick', firstTick);
    if (firstTick.result.alert) emitModeEvent('DEMO', 'alert:created', firstTick.result.alert);
    if (firstTick.result.transaction) emitModeEvent('DEMO', 'transaction:updated', firstTick.result.transaction);
    res.json({ simulation: demo.simulation, lastTick: firstTick });
  });

  app.post('/api/simulation/pause', requireAuth, requireDemoSimulation, (_req, res) => {
    stopSimTimer();
    const demo = getModeStore('DEMO');
    demo.simulation.status = 'PAUSED';
    saveStore(demo);
    emitModeEvent('DEMO', 'simulation:state', demo.simulation);
    res.json({ simulation: demo.simulation });
  });

  app.post('/api/simulation/resume', requireAuth, requireDemoSimulation, (_req, res) => {
    const demo = getModeStore('DEMO');
    demo.simulation.status = 'RUNNING';
    saveStore(demo);
    startSimTimer();
    emitModeEvent('DEMO', 'simulation:state', demo.simulation);
    res.json({ simulation: demo.simulation });
  });

  app.post('/api/simulation/scenario', requireAuth, requireDemoSimulation, (req: AuthedRequest, res) => {
    const idx = Number(req.body?.scenarioIndex ?? 0);
    const tick = runDemoSimulationTick(idx);
    emitModeEvent('DEMO', 'simulation:tick', tick);
    if (tick.result.alert) emitModeEvent('DEMO', 'alert:created', tick.result.alert);
    if (tick.result.transaction) emitModeEvent('DEMO', 'transaction:updated', tick.result.transaction);
    res.json(tick);
  });

  app.post('/api/simulation/reset', requireAuth, requireDemoSimulation, (_req, res) => {
    stopSimTimer();
    const fresh = resetDemoStore();
    emitModeEvent('DEMO', 'simulation:state', fresh.simulation);
    res.json({ ok: true, simulation: fresh.simulation });
  });

  // ---------- REAL C++17 DSA ENDPOINTS ----------
  app.get('/api/dsa/summary', requireAuth, requirePerm((p) => p.canViewDsa), async (req: AuthedRequest, res) => {
    try {
      const store = req.modeStore!;
      const sortDb = String(req.query.sort || '') === 'db';
      const result = await runDsaSummary(
        {
          accounts: store.accounts,
          transactions: store.transactions,
          cases: store.cases,
          reversals: store.reversals,
        },
        { sortDb }
      );
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/dsa/search', requireAuth, requirePerm((p) => p.canViewDsa), async (req: AuthedRequest, res) => {
    try {
      const query = String(req.query.q || '').trim();
      if (!query) {
        res.status(400).json({ error: 'Search key q is required.' });
        return;
      }
      const store = req.modeStore!;
      const result = await runDsaSearch(query, {
        accounts: store.accounts,
        transactions: store.transactions,
        cases: store.cases,
        reversals: store.reversals,
      });
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // ---------- VITE DEV / STATIC PROD SERVING ----------
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT || 3000);
  server.listen(PORT, '127.0.0.1', () => {
    console.log(`FraudShield server listening on http://localhost:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Failed to start FraudShield server:', err);
  process.exit(1);
});
