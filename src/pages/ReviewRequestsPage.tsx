import React, { useMemo, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import type { ReviewRequest } from '../types';

export const ReviewRequestsPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const { showToast } = useToast();
  const isCustomer = user?.role === 'CUSTOMER';

  const [openModal, setOpenModal] = useState(false);
  const [txnId, setTxnId] = useState('');
  const [reason, setReason] = useState('');

  const flaggedTxns = useMemo(
    () => state.transactions.filter((t) => t.status === 'HELD' || t.status === 'BLOCKED'),
    [state.transactions]
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.submitReviewRequest(txnId || flaggedTxns[0]?.id || '', reason.trim());
      await refreshState();
      setOpenModal(false);
      setReason('');
      showToast('False-positive review request submitted.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const columns: Column<ReviewRequest>[] = [
    { key: 'id', header: 'Request ID', render: (r) => <span className="font-mono font-semibold">{r.id}</span> },
    { key: 'txnId', header: 'Transaction', render: (r) => <span className="font-mono">{r.txnId}</span> },
    { key: 'customer', header: 'Customer', render: (r) => r.customerName },
    { key: 'reason', header: 'Reason', render: (r) => <span className="truncate max-w-xs block">{r.reason}</span> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    { key: 'adminNote', header: 'Decision Note', render: (r) => r.adminNote || '—' },
    { key: 'updatedAt', header: 'Updated', render: (r) => <span className="text-xs text-[#5F6659]">{formatDateTime(r.updatedAt)}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">False-Positive Review Requests</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Track disputes raised on HELD or BLOCKED transactions through Analyst investigation and Admin decision.
          </p>
        </div>
        {isCustomer && (
          <button
            type="button"
            disabled={flaggedTxns.length === 0}
            onClick={() => setOpenModal(true)}
            className="h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
          >
            Submit Review Request
          </button>
        )}
      </div>

      <DataTable
        rows={state.reviewRequests}
        columns={columns}
        rowKey={(r) => r.id}
        emptyTitle="No review requests yet"
      />

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Submit False-Positive Review Request" size="sm">
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">HELD / BLOCKED Transaction</label>
            <select
              value={txnId || flaggedTxns[0]?.id || ''}
              onChange={(e) => setTxnId(e.target.value)}
              className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md bg-white"
            >
              {flaggedTxns.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.id} — PKR {t.amount.toLocaleString()} ({t.status})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Explanation</label>
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              placeholder="Explain why this transaction was legitimate..."
              className="w-full p-2.5 border border-[#D3D6CD] rounded-md"
              required
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenModal(false)} className="px-3 py-2 border border-[#D3D6CD] rounded-md cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-3.5 py-2 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">
              Submit
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
