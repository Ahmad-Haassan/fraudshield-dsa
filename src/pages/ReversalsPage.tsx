import React, { useMemo, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { formatDateTime } from '../utils/format';
import type { Reversal } from '../types';

export const ReversalsPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();

  const [openModal, setOpenModal] = useState(false);
  const [txnId, setTxnId] = useState('');
  const [reason, setReason] = useState('');

  const eligibleTxns = useMemo(
    () => state.transactions.filter((t) => t.type === 'TRANSFER' && t.status === 'COMPLETED'),
    [state.transactions]
  );

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.requestReversal(txnId || eligibleTxns[0]?.id || '', reason.trim());
      await refreshState();
      setOpenModal(false);
      setReason('');
      showToast('Reversal request submitted.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDecide = async (rev: Reversal, decision: 'APPROVED' | 'REJECTED') => {
    try {
      await api.decideReversal(rev.id, decision);
      await refreshState();
      showToast(`Reversal ${rev.id} ${decision.toLowerCase()}.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const columns: Column<Reversal>[] = [
    { key: 'id', header: 'Reversal ID', render: (r) => <span className="font-mono font-semibold">{r.id}</span> },
    { key: 'txnId', header: 'Transaction', render: (r) => <span className="font-mono">{r.txnId}</span> },
    { key: 'reason', header: 'Reason', render: (r) => <span className="truncate max-w-xs block">{r.reason}</span> },
    { key: 'requestedBy', header: 'Requested By', render: (r) => r.requestedBy },
    { key: 'decidedBy', header: 'Decided By', render: (r) => r.decidedBy || '—' },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'createdAt', header: 'Created', render: (r) => <span className="text-xs text-[#5F6659]">{formatDateTime(r.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Decision',
      align: 'right',
      render: (r) => {
        if (!perms.canApproveReversal || r.status !== 'PENDING') return <span className="text-[11px] text-[#838A7C]">—</span>;
        const isSelf = r.requestedBy.toLowerCase() === (user?.fullName || '').toLowerCase();
        if (isSelf) return <span className="text-[11px] text-[#8C5B15]">Requester cannot decide</span>;
        return (
          <div className="inline-flex gap-1.5">
            <button
              type="button"
              onClick={() => handleDecide(r, 'APPROVED')}
              className="px-2 py-1 text-[11px] bg-[#EEF2E4] border border-[#D5DDBF] text-[#465126] rounded cursor-pointer"
            >
              Approve
            </button>
            <button
              type="button"
              onClick={() => handleDecide(r, 'REJECTED')}
              className="px-2 py-1 text-[11px] bg-[#FAEDED] border border-[#E8CBCB] text-[#8F2F2F] rounded cursor-pointer"
            >
              Reject
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Reversals</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Segregation of duties enforced server-side: requesters cannot approve their own reversal.
          </p>
        </div>
        {perms.canRequestReversal && (
          <button
            type="button"
            onClick={() => setOpenModal(true)}
            className="h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            Request Reversal
          </button>
        )}
      </div>

      <DataTable rows={state.reversals} columns={columns} rowKey={(r) => r.id} emptyTitle="No reversal requests" />

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Request Reversal" size="sm">
        <form onSubmit={handleRequest} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-[#3F463A] mb-1">Completed Transfer</label>
            <select
              value={txnId || eligibleTxns[0]?.id || ''}
              onChange={(e) => setTxnId(e.target.value)}
              className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md bg-white"
            >
              {eligibleTxns.length === 0 && <option value="">No eligible transfers</option>}
              {eligibleTxns.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — {t.sender} → {t.receiver} (PKR {t.amount.toLocaleString()})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium text-[#3F463A] mb-1">Reason</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Explain why funds must be reversed..."
              className="w-full p-2.5 border border-[#D3D6CD] rounded-md"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenModal(false)} className="px-3 py-2 border border-[#D3D6CD] rounded-md cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-3.5 py-2 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">
              Submit Request
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
