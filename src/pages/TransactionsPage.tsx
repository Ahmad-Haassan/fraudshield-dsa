import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { NewTransferModal } from '../components/NewTransferModal';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { formatDateTime, formatPKR } from '../utils/format';
import type { Transaction } from '../types';

export const TransactionsPage: React.FC = () => {
  const { user, mode, state, canAccessDemoMode, refreshState } = useAuth();
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const isCustomer = user?.role === 'CUSTOMER';

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [riskFilter, setRiskFilter] = useState('ALL');
  const [minDate, setMinDate] = useState('');
  const [maxDate, setMaxDate] = useState('');
  const [selected, setSelected] = useState<Transaction | null>(null);
  const [transferOpen, setTransferOpen] = useState(false);
  const [reviewReason, setReviewReason] = useState('');
  const [reversalReason, setReversalReason] = useState('');

  const riskByTxn = useMemo(() => new Map(state.risks.map((r) => [r.txnId, r])), [state.risks]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.transactions.filter((t) => {
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (riskFilter !== 'ALL' && t.riskLevel !== riskFilter) return false;
      if (minDate && t.createdAt.slice(0, 10) < minDate) return false;
      if (maxDate && t.createdAt.slice(0, 10) > maxDate) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.sender.toLowerCase().includes(q) ||
        t.receiver.toLowerCase().includes(q)
      );
    });
  }, [state.transactions, search, statusFilter, riskFilter, minDate, maxDate]);

  const selectedRisk = selected ? riskByTxn.get(selected.id) : undefined;

  const handleSubmitReview = async () => {
    if (!selected) return;
    try {
      await api.submitReviewRequest(selected.id, reviewReason.trim());
      await refreshState();
      setReviewReason('');
      showToast('False-positive review request submitted.', 'success');
      setSelected(null);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRequestReversal = async () => {
    if (!selected) return;
    try {
      await api.requestReversal(selected.id, reversalReason.trim());
      await refreshState();
      setReversalReason('');
      showToast('Reversal request submitted for approval.', 'success');
      setSelected(null);
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const columns: Column<Transaction>[] = [
    {
      key: 'id',
      header: 'Txn ID',
      sortValue: (t) => t.id,
      render: (t) => <span className="font-mono font-semibold">{t.id}</span>,
    },
    { key: 'type', header: 'Type', render: (t) => <StatusBadge value={t.type} /> },
    {
      key: 'sender',
      header: 'Sender',
      render: (t) => <span className="font-mono text-xs">{t.sender}</span>,
    },
    {
      key: 'receiver',
      header: 'Receiver',
      render: (t) => <span className="font-mono text-xs">{t.receiver}</span>,
    },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      sortValue: (t) => t.amount,
      render: (t) => <span className="tabular-nums font-medium">{formatPKR(t.amount)}</span>,
    },
    {
      key: 'risk',
      header: 'Risk',
      align: 'right',
      sortValue: (t) => t.riskScore,
      render: (t) => (
        <div className="inline-flex items-center gap-1.5">
          <span className="tabular-nums font-semibold">{t.riskScore}</span>
          <StatusBadge value={t.riskLevel} />
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (t) => t.status,
      render: (t) => <StatusBadge value={t.status} />,
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      sortValue: (t) => t.createdAt,
      render: (t) => <span className="text-xs text-[#5F6659]">{formatDateTime(t.createdAt)}</span>,
    },
  ];

  const indicatorRows = selectedRisk
    ? [
        ['OTP burst', selectedRisk.otpBurst],
        ['Failed OTP attempts', selectedRisk.failedOtpAttempts],
        ['New / unrecognized device', selectedRisk.newDevice],
        ['Suspicious IP / location', selectedRisk.suspiciousIp],
        ['Large amount', selectedRisk.largeAmount],
        ['Short-window velocity', selectedRisk.shortWindowVelocity],
        ['Unusual pattern', selectedRisk.unusualPattern],
        ['Flagged beneficiary', selectedRisk.flaggedBeneficiary],
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Transactions</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Search by transaction ID, account, date range, status, or risk level.
          </p>
        </div>
        {(isCustomer || (mode === 'DEMO' && canAccessDemoMode)) && (
          <button
            type="button"
            onClick={() => setTransferOpen(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Transfer
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E4E6E0] rounded-lg p-3 flex flex-wrap items-center gap-2.5">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Txn ID or account..."
          className="h-8 px-3 text-xs border border-[#D3D6CD] rounded-md w-52"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 px-2.5 text-xs border border-[#D3D6CD] rounded-md bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="COMPLETED">Completed</option>
          <option value="HELD">Held</option>
          <option value="BLOCKED">Blocked</option>
          <option value="RECEIVED">Received</option>
        </select>
        <select
          value={riskFilter}
          onChange={(e) => setRiskFilter(e.target.value)}
          className="h-8 px-2.5 text-xs border border-[#D3D6CD] rounded-md bg-white"
        >
          <option value="ALL">All Risk Levels</option>
          <option value="LOW">Low (0–39)</option>
          <option value="MEDIUM">Medium (40–69)</option>
          <option value="HIGH">High (70–100)</option>
        </select>
        <input
          type="date"
          value={minDate}
          onChange={(e) => setMinDate(e.target.value)}
          className="h-8 px-2 text-xs border border-[#D3D6CD] rounded-md"
        />
        <input
          type="date"
          value={maxDate}
          onChange={(e) => setMaxDate(e.target.value)}
          className="h-8 px-2 text-xs border border-[#D3D6CD] rounded-md"
        />
      </div>

      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(t) => t.id}
        onRowClick={(t) => setSelected(t)}
        emptyTitle="No transactions match filters"
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.id} Details` : 'Transaction'}
        subtitle={selected ? `${selected.sender} → ${selected.receiver} · ${formatPKR(selected.amount)}` : ''}
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 bg-[#FAFBF9] border border-[#E4E6E0] rounded-md p-3">
              <div>
                <div className="text-[#838A7C]">Status</div>
                <div className="mt-1"><StatusBadge value={selected.status} /></div>
              </div>
              <div>
                <div className="text-[#838A7C]">Risk Score</div>
                <div className="mt-1 font-semibold tabular-nums">
                  {selected.riskScore} / 100 ({selected.riskLevel})
                </div>
              </div>
              <div>
                <div className="text-[#838A7C]">Device / IP</div>
                <div className="mt-1 truncate">{selected.deviceId || '—'} · {selected.ipAddress || '—'}</div>
              </div>
            </div>

            {selectedRisk && (
              <div>
                <div className="font-semibold text-[#1F241D] mb-2">8-Indicator Fraud Assessment</div>
                <div className="grid grid-cols-2 gap-2">
                  {indicatorRows.map(([label, flagged]) => (
                    <div
                      key={String(label)}
                      className={`px-2.5 py-1.5 border rounded flex items-center justify-between ${
                        flagged
                          ? 'bg-[#FAEDED] border-[#E8CBCB] text-[#8F2F2F]'
                          : 'bg-[#FAFBF9] border-[#E4E6E0] text-[#5F6659]'
                      }`}
                    >
                      <span>{label}</span>
                      <span className="font-semibold">{flagged ? 'FLAG' : 'OK'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isCustomer && (selected.status === 'HELD' || selected.status === 'BLOCKED') && (
              <div className="border border-[#E4E6E0] rounded-md p-3 space-y-2">
                <div className="font-semibold text-[#1F241D]">Request False-Positive Review</div>
                <textarea
                  value={reviewReason}
                  onChange={(e) => setReviewReason(e.target.value)}
                  placeholder="Explain why this transfer is legitimate..."
                  rows={2}
                  className="w-full p-2 border border-[#D3D6CD] rounded-md"
                />
                <button
                  type="button"
                  onClick={handleSubmitReview}
                  className="px-3 py-1.5 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer"
                >
                  Submit Review Request
                </button>
              </div>
            )}

            {(user?.role === 'ANALYST' || user?.role === 'SUPERVISOR') &&
              selected.type === 'TRANSFER' &&
              selected.status === 'COMPLETED' && (
                <div className="border border-[#E4E6E0] rounded-md p-3 space-y-2">
                  <div className="font-semibold text-[#1F241D]">Request Reversal</div>
                  <input
                    type="text"
                    value={reversalReason}
                    onChange={(e) => setReversalReason(e.target.value)}
                    placeholder="Reason for reversal request..."
                    className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md"
                  />
                  <button
                    type="button"
                    onClick={handleRequestReversal}
                    className="px-3 py-1.5 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer"
                  >
                    Submit Reversal Request
                  </button>
                </div>
              )}
          </div>
        )}
      </Modal>

      <NewTransferModal open={transferOpen} onClose={() => setTransferOpen(false)} />
    </div>
  );
};
