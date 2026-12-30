export type AppMode = 'REAL' | 'DEMO';
export type AccountStatus = 'PENDING' | 'ACTIVE' | 'FROZEN' | 'RESTRICTED' | 'CLOSED';
export type TransactionType = 'TRANSFER' | 'REVERSAL';
export type TransactionStatus = 'RECEIVED' | 'HELD' | 'COMPLETED' | 'BLOCKED';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';
export type RiskRecommendation = 'COMPLETE' | 'HOLD' | 'BLOCK';
export type AlertSeverity = 'MEDIUM' | 'HIGH';
export type AlertStatus = 'OPEN' | 'IN_REVIEW' | 'CLOSED';
export type AlertResolution = 'FRAUD' | 'FALSE_POSITIVE';
export type ReversalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type CaseStatus = 'OPEN' | 'IN_PROGRESS' | 'CLOSED';
export type DecisionAction = 'APPROVE' | 'REJECT' | 'KEEP_ON_HOLD';
export type ReportStatus = 'DRAFT' | 'SUBMITTED' | 'SUPERVISOR_REVIEWED' | 'FINALIZED';
export type ReviewRequestStatus = 'PENDING' | 'IN_REVIEW' | 'APPROVED' | 'REJECTED' | 'KEEP_ON_HOLD';

// TELLER role removed completely per specification
export type UserRole = 'CUSTOMER' | 'ANALYST' | 'SUPERVISOR' | 'ADMIN' | 'AUDITOR' | 'SERVICE';

export interface Account {
  id: string;
  accountNumber: string;
  holderName: string;
  ownerUserId?: string;
  balance: number;
  currency: 'PKR';
  dailyLimit: number;
  perTxnLimit: number;
  status: AccountStatus;
}

export interface Beneficiary {
  id: string;
  ownerUserId: string;
  accountNumber: string;
  nickname: string;
  flagged: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  sender: string;
  receiver: string;
  amount: number;
  status: TransactionStatus;
  riskScore: number;
  riskLevel: RiskLevel;
  deviceId?: string;
  ipAddress?: string;
  location?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface RiskRecord {
  txnId: string;
  score: number;
  riskLevel: RiskLevel;
  otpBurst: boolean;
  failedOtpAttempts: boolean;
  newDevice: boolean;
  suspiciousIp: boolean;
  largeAmount: boolean;
  shortWindowVelocity: boolean;
  unusualPattern: boolean;
  flaggedBeneficiary: boolean;
  // Aliases kept compatible for UI clarity
  duplicate: boolean;
  newBeneficiary: boolean;
  recommended: RiskRecommendation;
}

export interface FraudAlert {
  id: string;
  txnId: string;
  severity: AlertSeverity;
  status: AlertStatus;
  assignedTo: string;
  resolution: AlertResolution | '';
  createdAt: string;
}

export interface Reversal {
  id: string;
  txnId: string;
  reason: string;
  requestedBy: string;
  decidedBy: string;
  status: ReversalStatus;
  createdAt: string;
}

export interface InvestigationCase {
  id: string;
  accountId: string;
  customerId: string;
  txnId: string;
  alertId: string;
  assignedTo: string;
  status: CaseStatus;
  notes: string;
  createdAt: string;
}

export interface InvestigationReport {
  id: string;
  caseId: string;
  customerId: string;
  txnId: string;
  version: number;
  parentReportId: string | null;
  status: ReportStatus;
  fraudIndicators: string[];
  evidence: string;
  riskScore: number;
  riskLevel: RiskLevel;
  otpSummary: string;
  deviceSummary: string;
  ipSummary: string;
  transactionHistorySummary: string;
  findings: string;
  recommendation: DecisionAction;
  supervisorComments: string;
  supervisorRecommendation: DecisionAction | '';
  supervisorReviewedBy: string;
  supervisorReviewedAt: string;
  adminDecision: DecisionAction | '';
  adminComments: string;
  adminDecidedBy: string;
  adminDecidedAt: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReviewRequest {
  id: string;
  txnId: string;
  customerId: string;
  customerName: string;
  reason: string;
  status: ReviewRequestStatus;
  adminNote: string;
  decidedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string; // '*' for staff broadcast
  title: string;
  message: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  read: boolean;
  txnId?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  mode: AppMode;
  user: string;
  action: string;
  entityType: string;
  entityId: string;
  prevHash: string;
  hash: string;
  createdAt: string;
}

export interface AppUser {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: UserRole;
  active: boolean;
  activated: boolean;
  createdAt: string;
}

export interface RiskSettings {
  largeAmountThreshold: number;
  holdScoreThreshold: number;
  blockScoreThreshold: number;
  otpBurstWeight: number;
  failedOtpWeight: number;
  newDeviceWeight: number;
  suspiciousIpWeight: number;
  largeAmountWeight: number;
  shortWindowVelocityWeight: number;
  unusualPatternWeight: number;
  flaggedBeneficiaryWeight: number;
  duplicateWeight: number;
  newBeneficiaryWeight: number;
}

export interface SimulationState {
  status: 'IDLE' | 'RUNNING' | 'PAUSED';
  tickCount: number;
  lastScenario: string;
  lastEventAt: string | null;
}

export interface OtpChallengeView {
  id: string;
  txnId: string;
  attempts: number;
  maxAttempts: number;
  expiresAt: string;
  deliveryStatus: 'SIMULATED_DEMO' | 'EMAIL_SENT' | 'SMTP_NOT_CONFIGURED';
  demoCode?: string; // populated ONLY in DEMO mode
}

export interface DsaDbNode {
  nodeId: string;
  prevNodeId: string;
  nextNodeId: string;
  table: 'ACC' | 'TXN' | 'CASE' | 'REV' | string;
  key: string;
  label: string;
  value: number;
  meta: string;
}

export interface DsaBstNode {
  key: string;
  label: string;
  value: number;
  leftKey: string;
  rightKey: string;
  depth: number;
}

export interface DsaHeapNode {
  index: number;
  parentIndex: number;
  leftIndex: number;
  rightIndex: number;
  id: string;
  label: string;
  riskScore: number;
  amount: number;
  status: string;
}

export interface DsaHashNode {
  key: string;
  table: string;
  label: string;
  value: number;
}

export interface DsaGraphNode {
  id: string;
  inDegree: number;
  outDegree: number;
  totalSent: number;
  totalReceived: number;
}

export interface DsaGraphEdge {
  from: string;
  to: string;
  amount: number;
  txnId: string;
}

export interface DsaSummary {
  executionMode: 'CPP17_NATIVE' | 'TS_FALLBACK';
  engine: string;
  databaseLinkedList: {
    size: number;
    headId: string;
    tailId: string;
    sorted: boolean;
    nodes: DsaDbNode[];
  };
  bst: {
    nodes: number;
    height: number;
    rootKey: string;
    treeNodes: DsaBstNode[];
  };
  queue: {
    size: number;
    items: { nodeId: string; nextNodeId: string; id: string; info: string }[];
  };
  stack: {
    size: number;
    items: { nodeId: string; nextNodeId: string; id: string; info: string }[];
  };
  maxHeap: {
    size: number;
    nodes: DsaHeapNode[];
  };
  hashTable: {
    bucketCount: number;
    size: number;
    collisions: number;
    loadFactor: number;
    buckets: { index: number; chain: DsaHashNode[] }[];
  };
  graph: {
    nodes: number;
    edges: number;
    nodeList: DsaGraphNode[];
    edgeList: DsaGraphEdge[];
    reciprocalPairs: { from: string; to: string }[];
  };
  linkedList: {
    size: number;
    headItems: {
      nodeId: string;
      nextNodeId: string;
      id: string;
      sender: string;
      receiver: string;
      amount: number;
      status: string;
    }[];
  };
}

export interface DsaSearchResult {
  executionMode: 'CPP17_NATIVE' | 'TS_FALLBACK';
  engine: string;
  query: string;
  found: boolean;
  comparisons: number;
  bstSize: number;
  bstHeight: number;
  key: string;
  label: string;
  value: number;
  visitedPath: string[];
  reachableAccounts: string[];
}
