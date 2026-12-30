import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, FlaskConical, Plus } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { StatCard } from '../components/StatCard';
import { StatusBadge } from '../components/StatusBadge';
import { NewTransferModal } from '../components/NewTransferModal';
import { useToast } from '../components/Toast';
import { formatDateShort, formatDateTime, formatPKR, formatPKRCompact } from '../utils/format';

const DONUT_COLORS: Record<string, string> = {
  COMPLETED: '#6B7A3A',
  HELD: '#C68A2B',
  BLOCKED: '#A64646',
  RECEIVED: '#8C9485',
};

export const DashboardPage: React.FC = () => {
  const { user, mode, state, canAccessDemoMode, switchMode } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const isCustomer = user?.role === 'CUSTOMER';

  const [transferOpen, setTransferOpen] = useState(false);

  const metrics = useMemo(() => {
    const completed = state.transactions.filter((t) => t.status === 'COMPLETED').length;
    const held = state.transactions.filter((t) => t.status === 'HELD').length;
    const blocked = state.transactions.filter((t) => t.status === 'BLOCKED').length;
    const openAlerts = state.alerts.filter((a) => a.status !== 'CLOSED').length;
    const totalVolume = state.transactions
      .filter((t) => t.status === 'COMPLETED')
      .reduce((sum, t) => sum + t.amount, 0);
    const totalBalance = state.accounts.reduce((sum, a) => sum + a.balance, 0);
    return { completed, held, blocked, openAlerts, totalVolume, totalBalance };
  }, [state.transactions, state.alerts, state.accounts]);

  const activityData = useMemo(() => {
    const buckets = new Map<string, { day: string; volume: number; count: number }>();
    for (const t of [...state.transactions].reverse()) {
      const label = formatDateShort(t.createdAt);
      const entry = buckets.get(label) || { day: label, volume: 0, count: 0 };
      entry.volume += t.amount;
      entry.count += 1;
      buckets.set(label, entry);
    }
    return Array.from(buckets.values()).slice(-10);
  }, [state.transactions]);

  const statusData = useMemo(() => {
    const statuses = ['COMPLETED', 'HELD', 'BLOCKED', 'RECEIVED'] as const;
    return statuses
      .map((name) => ({
        name,
        value: state.transactions.filter((t) => t.status === name).length,
      }))
      .filter((d) => d.value > 0);
  }, [state.transactions]);

  const handleOpenDemo = async () => {
    try {
      await switchMode('DEMO');
      showToast('Switched to Demo Mode simulation environment.', 'info');
      navigate('/simulation');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">
            {isCustomer ? 'Customer Dashboard' : 'Operations Dashboard'}
          </h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            {mode === 'DEMO'
              ? 'Viewing isolated Demo Mode sample activity.'
              : 'Live monitoring of Real Mode accounts, transfers, and fraud alerts.'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {canAccessDemoMode && mode === 'REAL' && (
            <button
              type="button"
              onClick={handleOpenDemo}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md border border-[#D5DDBF] bg-[#EEF2E4] hover:bg-[#E2E9D1] text-[#465126] text-xs font-semibold cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Demo Mode
            </button>
          )}
          {(isCustomer || (mode === 'DEMO' && canAccessDemoMode)) && (
            <button
              type="button"
              onClick={() => setTransferOpen(true)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-md bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              New Transfer
            </button>
          )}
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3.5">
        <StatCard
          label="Accounts"
          value={state.accounts.length}
          helper={isCustomer ? formatPKRCompact(metrics.totalBalance) : `${state.accounts.filter((a) => a.status === 'PENDING').length} pending`}
          onClick={() => navigate('/accounts')}
        />
        <StatCard
          label="Transactions"
          value={state.transactions.length}
          helper="All recorded"
          onClick={() => navigate('/transactions')}
        />
        <StatCard
          label="Completed"
          value={metrics.completed}
          accent="olive"
          helper="Low risk settled"
          onClick={() => navigate('/transactions')}
        />
        <StatCard
          label="Held"
          value={metrics.held}
          accent="amber"
          helper="No debit applied"
          onClick={() => navigate(isCustomer ? '/review-requests' : '/fraud-detection')}
        />
        <StatCard
          label="Blocked"
          value={metrics.blocked}
          accent="crimson"
          helper="Escalated"
          onClick={() => navigate(isCustomer ? '/review-requests' : '/fraud-detection')}
        />
        <StatCard
          label={isCustomer ? 'Total Balance' : 'Open Alerts'}
          value={isCustomer ? formatPKRCompact(metrics.totalBalance) : metrics.openAlerts}
          accent={isCustomer ? 'olive' : 'crimson'}
          helper={isCustomer ? 'Across active accounts' : `${formatPKRCompact(metrics.totalVolume)} settled`}
          onClick={() => navigate(isCustomer ? '/accounts' : '/fraud-detection')}
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-8 bg-white border border-[#E4E6E0] rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-[#1F241D]">Transaction Volume Trend</h2>
              <p className="text-[11px] text-[#838A7C]">Daily transfer amount in PKR</p>
            </div>
            <span className="text-xs font-medium text-[#465126] tabular-nums">
              {formatPKR(metrics.totalVolume)} settled
            </span>
          </div>
          <div className="h-[240px]">
            {activityData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#838A7C]">
                No transaction activity yet.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={activityData}>
                  <CartesianGrid stroke="#ECEEE9" strokeDasharray="3 3" />
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#5F6659' }} />
                  <YAxis
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                    tick={{ fontSize: 11, fill: '#5F6659' }}
                  />
                  <Tooltip
                    formatter={(val) => [formatPKR(Number(val)), 'Volume']}
                    contentStyle={{ fontSize: 12, borderColor: '#E4E6E0', borderRadius: 6 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="volume"
                    stroke="#6B7A3A"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#6B7A3A' }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-[#E4E6E0] rounded-lg p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-[#1F241D]">Status Breakdown</h2>
          <p className="text-[11px] text-[#838A7C] mb-3">Transactions by decision outcome</p>
          <div className="h-[190px] flex-1">
            {statusData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#838A7C]">
                No transactions to summarize.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={statusData}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={74}
                    paddingAngle={2}
                  >
                    {statusData.map((d) => (
                      <Cell key={d.name} fill={DONUT_COLORS[d.name] || '#838A7C'} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ fontSize: 12, borderColor: '#E4E6E0', borderRadius: 6 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#EFF0EC] text-[11px]">
            {statusData.map((d) => (
              <div key={d.name} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-[#5F6659]">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: DONUT_COLORS[d.name] || '#838A7C' }}
                  />
                  {d.name}
                </span>
                <span className="font-semibold tabular-nums text-[#1F241D]">{d.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom tables */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white border border-[#E4E6E0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4E6E0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1F241D]">Recent Transactions</h2>
            <button
              type="button"
              onClick={() => navigate('/transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#596630] hover:underline cursor-pointer"
            >
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-[#EFF0EC]">
            {state.transactions.slice(0, 6).map((t) => (
              <div key={t.id} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-[#1F241D]">{t.id}</div>
                  <div className="text-[11px] text-[#838A7C] truncate">
                    {t.sender} → {t.receiver}
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="tabular-nums font-medium text-[#1F241D]">
                    {formatPKR(t.amount)}
                  </span>
                  <span className="tabular-nums text-[11px] text-[#5F6659] w-8 text-right">
                    {t.riskScore}
                  </span>
                  <StatusBadge value={t.status} />
                </div>
              </div>
            ))}
            {state.transactions.length === 0 && (
              <div className="px-4 py-8 text-center text-xs text-[#838A7C]">
                No transactions recorded yet.
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E4E6E0] rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E4E6E0] flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#1F241D]">
              {isCustomer ? 'Review Requests' : 'Recent Fraud Alerts'}
            </h2>
            <button
              type="button"
              onClick={() => navigate(isCustomer ? '/review-requests' : '/fraud-detection')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#596630] hover:underline cursor-pointer"
            >
              View all <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <div className="divide-y divide-[#EFF0EC]">
            {isCustomer ? (
              state.reviewRequests.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-[#838A7C]">
                  No false-positive review requests submitted.
                </div>
              ) : (
                state.reviewRequests.slice(0, 5).map((rr) => (
                  <div key={rr.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-mono font-medium text-[#1F241D]">{rr.txnId}</div>
                      <div className="text-[11px] text-[#838A7C] truncate">{rr.reason}</div>
                    </div>
                    <StatusBadge value={rr.status} />
                  </div>
                ))
              )
            ) : state.alerts.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#838A7C]">
                No active fraud alerts.
              </div>
            ) : (
              state.alerts.slice(0, 5).map((a) => (
                <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-mono font-semibold text-[#1F241D]">{a.id} · {a.txnId}</div>
                    <div className="text-[11px] text-[#838A7C] truncate">
                      {a.assignedTo} · {formatDateTime(a.createdAt)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge value={a.severity} />
                    <StatusBadge value={a.status} />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <NewTransferModal open={transferOpen} onClose={() => setTransferOpen(false)} />
    </div>
  );
};
