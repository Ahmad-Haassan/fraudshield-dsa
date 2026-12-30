import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { formatDateTime, formatPKR } from '../utils/format';
import type { AlertResolution, AlertStatus, FraudAlert } from '../types';

export const FraudDetectionPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();
  const [levelFilter, setLevelFilter] = useState('ALL');

  const txnById = useMemo(() => new Map(state.transactions.map((t) => [t.id, t])), [state.transactions]);

  const distribution = useMemo(() => {
    const bins = [
      { range: '0–19', count: 0 },
      { range: '20–39', count: 0 },
      { range: '40–59', count: 0 },
      { range: '60–69', count: 0 },
      { range: '70–100', count: 0 },
    ];
    for (const r of state.risks) {
      if (r.score < 20) bins[0].count += 1;
      else if (r.score < 40) bins[1].count += 1;
      else if (r.score < 60) bins[2].count += 1;
      else if (r.score < 70) bins[3].count += 1;
      else bins[4].count += 1;
    }
    return bins;
  }, [state.risks]);

  const flaggedRows = useMemo(() => {
    return state.risks
      .filter((r) => (levelFilter === 'ALL' ? r.score >= 40 : r.riskLevel === levelFilter))
      .map((r) => ({ ...r, txn: txnById.get(r.txnId) }))
      .filter((x) => Boolean(x.txn));
  }, [state.risks, levelFilter, txnById]);

  const handleAlertUpdate = async (
    alert: FraudAlert,
    payload: { status?: AlertStatus; resolution?: AlertResolution | '' }
  ) => {
    if (!perms.canManageAlertsAndCases) return;
    try {
      await api.updateAlert(alert.id, payload);
      await refreshState();
      showToast(`Alert ${alert.id} updated.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const alertCols: Column<FraudAlert>[] = [
    {
      key: 'id',
      header: 'Alert ID',
      render: (a) => <span className="font-mono font-semibold">{a.id}</span>,
    },
    {
      key: 'txnId',
      header: 'Txn ID',
      render: (a) => <span className="font-mono">{a.txnId}</span>,
    },
    { key: 'severity', header: 'Severity', render: (a) => <StatusBadge value={a.severity} /> },
    { key: 'status', header: 'Status', render: (a) => <StatusBadge value={a.status} /> },
    { key: 'assignedTo', header: 'Assigned To', render: (a) => a.assignedTo },
    {
      key: 'resolution',
      header: 'Resolution',
      render: (a) => (a.resolution ? <StatusBadge value={a.resolution} /> : <span className="text-[#838A7C]">—</span>),
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (a) => <span className="text-xs text-[#5F6659]">{formatDateTime(a.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (a) =>
        perms.canManageAlertsAndCases && a.status !== 'CLOSED' ? (
          <div className="inline-flex gap-1.5">
            <button
              type="button"
              onClick={() => handleAlertUpdate(a, { status: 'IN_REVIEW' })}
              className="px-2 py-1 text-[11px] bg-white border border-[#D3D6CD] rounded hover:bg-[#F4F5F2] cursor-pointer"
            >
              Review
            </button>
            <button
              type="button"
              onClick={() => handleAlertUpdate(a, { status: 'CLOSED', resolution: 'FRAUD' })}
              className="px-2 py-1 text-[11px] bg-[#FAEDED] border border-[#E8CBCB] text-[#8F2F2F] rounded cursor-pointer"
            >
              Mark Fraud
            </button>
            <button
              type="button"
              onClick={() => handleAlertUpdate(a, { status: 'CLOSED', resolution: 'FALSE_POSITIVE' })}
              className="px-2 py-1 text-[11px] bg-[#EEF2E4] border border-[#D5DDBF] text-[#465126] rounded cursor-pointer"
            >
              False +
            </button>
          </div>
        ) : (
          <span className="text-[11px] text-[#838A7C]">View only</span>
        ),
    },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#1F241D]">Fraud Detection</h1>
        <p className="text-xs text-[#5F6659] mt-0.5">
          Risk-score distribution across all screened transactions and active alert triage.
        </p>
      </div>

      <div className="bg-white border border-[#E4E6E0] rounded-lg p-5">
        <h2 className="text-sm font-semibold text-[#1F241D] mb-1">Risk Score Distribution</h2>
        <p className="text-[11px] text-[#838A7C] mb-4">
          0–39 Low (auto-complete) · 40–69 Medium (HOLD) · 70–100 High (BLOCK)
        </p>
        <div className="h-[220px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={distribution}>
              <CartesianGrid stroke="#ECEEE9" strokeDasharray="3 3" />
              <XAxis dataKey="range" tick={{ fontSize: 11, fill: '#5F6659' }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5F6659' }} />
              <Tooltip contentStyle={{ fontSize: 12, borderColor: '#E4E6E0', borderRadius: 6 }} />
              <Bar dataKey="count" fill="#6B7A3A" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[#1F241D]">Screened Transactions by Risk</h2>
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="h-8 px-2.5 text-xs bg-white border border-[#D3D6CD] rounded-md"
          >
            <option value="ALL">Flagged (40+)</option>
            <option value="LOW">Low (0–39)</option>
            <option value="MEDIUM">Medium (40–69)</option>
            <option value="HIGH">High (70–100)</option>
          </select>
        </div>
        <DataTable
          rows={flaggedRows}
          rowKey={(r) => r.txnId}
          columns={[
            { key: 'txnId', header: 'Txn ID', render: (r) => <span className="font-mono font-semibold">{r.txnId}</span> },
            { key: 'amount', header: 'Amount', align: 'right', render: (r) => <span className="tabular-nums">{formatPKR(r.txn?.amount || 0)}</span> },
            { key: 'score', header: 'Score', align: 'right', sortValue: (r) => r.score, render: (r) => <span className="tabular-nums font-semibold">{r.score}</span> },
            { key: 'level', header: 'Risk Level', render: (r) => <StatusBadge value={r.riskLevel} /> },
            { key: 'status', header: 'Txn Status', render: (r) => <StatusBadge value={r.txn?.status || ''} /> },
            { key: 'rec', header: 'Recommended', render: (r) => <StatusBadge value={r.recommended} /> },
          ]}
          emptyTitle="No transactions in selected risk bucket"
        />
      </div>

      <div className="space-y-2.5">
        <h2 className="text-sm font-semibold text-[#1F241D]">Fraud Alerts Queue</h2>
        <DataTable rows={state.alerts} columns={alertCols} rowKey={(a) => a.id} emptyTitle="No alerts recorded" />
      </div>
    </div>
  );
};
