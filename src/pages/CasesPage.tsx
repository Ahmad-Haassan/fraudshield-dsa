import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { formatDateTime } from '../utils/format';
import type { CaseStatus, InvestigationCase } from '../types';

export const CasesPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [selected, setSelected] = useState<InvestigationCase | null>(null);
  const [status, setStatus] = useState<CaseStatus>('OPEN');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');

  const openDetails = (c: InvestigationCase) => {
    setSelected(c);
    setStatus(c.status);
    setAssignedTo(c.assignedTo);
    setNotes(c.notes);
  };

  const handleSave = async () => {
    if (!selected) return;
    try {
      const res = await api.updateCase(selected.id, { status, assignedTo, notes });
      await refreshState();
      setSelected(res.caseRecord);
      showToast(`Case ${selected.id} updated.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const columns: Column<InvestigationCase>[] = [
    { key: 'id', header: 'Case ID', render: (c) => <span className="font-mono font-semibold">{c.id}</span> },
    { key: 'txnId', header: 'Txn ID', render: (c) => <span className="font-mono">{c.txnId}</span> },
    { key: 'alertId', header: 'Alert ID', render: (c) => <span className="font-mono">{c.alertId}</span> },
    { key: 'assignedTo', header: 'Assigned To', render: (c) => c.assignedTo },
    { key: 'status', header: 'Status', render: (c) => <StatusBadge value={c.status} /> },
    { key: 'createdAt', header: 'Opened', render: (c) => <span className="text-xs text-[#5F6659]">{formatDateTime(c.createdAt)}</span> },
    {
      key: 'report',
      header: 'Report',
      align: 'right',
      render: (c) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/reports?caseId=${encodeURIComponent(c.id)}`);
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#596630] hover:underline cursor-pointer"
        >
          <FileText className="w-3.5 h-3.5" /> Open Report
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-xl font-semibold text-[#1F241D]">Investigation Cases</h1>
        <p className="text-xs text-[#5F6659] mt-0.5">
          Automatically linked to flagged transactions, alerts, accounts, and investigation reports.
        </p>
      </div>

      <DataTable
        rows={state.cases}
        columns={columns}
        rowKey={(c) => c.id}
        onRowClick={openDetails}
        emptyTitle="No investigation cases yet"
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Case ${selected.id}` : 'Case'}
        subtitle={selected ? `Transaction ${selected.txnId} · Alert ${selected.alertId}` : ''}
        footer={
          selected && perms.canManageAlertsAndCases ? (
            <button
              type="button"
              onClick={handleSave}
              className="px-4 py-2 bg-[#6B7A3A] text-white text-xs font-semibold rounded-md cursor-pointer"
            >
              Save Case
            </button>
          ) : undefined
        }
      >
        {selected && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-medium text-[#3F463A] mb-1">Status</label>
                <select
                  disabled={!perms.canManageAlertsAndCases}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as CaseStatus)}
                  className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md bg-white"
                >
                  <option value="OPEN">OPEN</option>
                  <option value="IN_PROGRESS">IN_PROGRESS</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>
              <div>
                <label className="block font-medium text-[#3F463A] mb-1">Assigned Analyst</label>
                <input
                  type="text"
                  disabled={!perms.canManageAlertsAndCases}
                  value={assignedTo}
                  onChange={(e) => setAssignedTo(e.target.value)}
                  className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium text-[#3F463A] mb-1">Investigation Notes</label>
              <textarea
                disabled={!perms.canManageAlertsAndCases}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={4}
                className="w-full p-2.5 border border-[#D3D6CD] rounded-md"
              />
            </div>
            <button
              type="button"
              onClick={() => navigate(`/reports?caseId=${encodeURIComponent(selected.id)}`)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#596630] hover:underline cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" /> Go to Investigation Reports for {selected.id}
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
};
