import React, { useMemo, useState } from 'react';
import { Download, ShieldCheck } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { api, type AuditChainVerification } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { downloadCSV, formatDateTime } from '../utils/format';
import type { AuditLog } from '../types';

export const AuditLogsPage: React.FC = () => {
  const { user, state } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();

  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState('ALL');
  const [selected, setSelected] = useState<AuditLog | null>(null);
  const [chainResult, setChainResult] = useState<AuditChainVerification | null>(null);

  const entities = useMemo(
    () => Array.from(new Set(state.auditLogs.map((l) => l.entityType))).sort(),
    [state.auditLogs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.auditLogs.filter((l) => {
      if (entityFilter !== 'ALL' && l.entityType !== entityFilter) return false;
      if (!q) return true;
      return (
        l.user.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.entityId.toLowerCase().includes(q) ||
        l.hash.toLowerCase().includes(q)
      );
    });
  }, [state.auditLogs, search, entityFilter]);

  const handleVerifyChain = async () => {
    try {
      const res = await api.verifyAuditChain();
      setChainResult(res);
      showToast(
        res.valid
          ? `Audit chain verified (${res.total} immutable entries intact).`
          : `Audit chain broken at ${res.brokenAtId}.`,
        res.valid ? 'success' : 'error'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleExport = () => {
    downloadCSV(
      `fraudshield-audit-${state.mode.toLowerCase()}.csv`,
      ['ID', 'Mode', 'User', 'Action', 'Entity Type', 'Entity ID', 'Prev Hash', 'Hash', 'Created At'],
      filtered.map((l) => [
        l.id,
        l.mode,
        l.user,
        l.action,
        l.entityType,
        l.entityId,
        l.prevHash,
        l.hash,
        l.createdAt,
      ])
    );
    showToast('Audit log CSV exported.', 'success');
  };

  const columns: Column<AuditLog>[] = [
    { key: 'id', header: 'Log ID', render: (l) => <span className="font-mono text-xs">{l.id}</span> },
    { key: 'user', header: 'Actor', render: (l) => l.user },
    { key: 'action', header: 'Action', render: (l) => <span className="font-mono text-xs font-medium">{l.action}</span> },
    { key: 'entity', header: 'Entity', render: (l) => <span className="text-xs">{l.entityType} · {l.entityId}</span> },
    { key: 'hash', header: 'SHA-256 Hash', render: (l) => <span className="font-mono text-[11px] text-[#5F6659]">{l.hash.slice(0, 14)}…</span> },
    { key: 'createdAt', header: 'Timestamp', render: (l) => <span className="text-xs text-[#5F6659]">{formatDateTime(l.createdAt)}</span> },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Audit Logs</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Read-only SHA-256 hash-chained log of all actions in {state.mode} Mode.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleVerifyChain}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#EEF2E4] border border-[#D5DDBF] text-[#465126] text-xs font-semibold rounded-md cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5" /> Verify Audit Chain
          </button>
          {perms.canExportAuditLogs && (
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-white border border-[#D3D6CD] text-[#3F463A] text-xs font-semibold rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV
            </button>
          )}
        </div>
      </div>

      {chainResult && (
        <div
          className={`px-4 py-2.5 text-xs rounded-md border ${
            chainResult.valid
              ? 'bg-[#EEF2E4] border-[#D5DDBF] text-[#465126]'
              : 'bg-[#FAEDED] border-[#E8CBCB] text-[#8F2F2F]'
          }`}
        >
          {chainResult.valid
            ? `Hash chain intact across ${chainResult.total} audit entries. No tampering detected.`
            : `Hash chain mismatch detected at entry ${chainResult.brokenAtId}.`}
        </div>
      )}

      <div className="bg-white border border-[#E4E6E0] rounded-lg p-3 flex flex-wrap gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search actor, action, entity, or hash..."
          className="h-8 px-3 text-xs border border-[#D3D6CD] rounded-md w-72"
        />
        <select
          value={entityFilter}
          onChange={(e) => setEntityFilter(e.target.value)}
          className="h-8 px-2.5 text-xs border border-[#D3D6CD] rounded-md bg-white"
        >
          <option value="ALL">All Entities</option>
          {entities.map((e) => (
            <option key={e} value={e}>{e}</option>
          ))}
        </select>
      </div>

      <DataTable rows={filtered} columns={columns} rowKey={(l) => l.id} onRowClick={(l) => setSelected(l)} />

      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `Audit Entry ${selected.id}` : 'Audit Entry'}>
        {selected && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div><span className="text-[#838A7C]">Mode:</span> <strong>{selected.mode}</strong></div>
              <div><span className="text-[#838A7C]">Actor:</span> <strong>{selected.user}</strong></div>
              <div><span className="text-[#838A7C]">Action:</span> <span className="font-mono">{selected.action}</span></div>
              <div><span className="text-[#838A7C]">Entity:</span> {selected.entityType} ({selected.entityId})</div>
            </div>
            <div className="bg-[#FAFBF9] border border-[#E4E6E0] rounded-md p-3 space-y-2">
              <div>
                <div className="text-[11px] text-[#838A7C]">Previous Entry Hash</div>
                <div className="font-mono text-[11px] break-all mt-0.5">{selected.prevHash}</div>
              </div>
              <div>
                <div className="text-[11px] text-[#838A7C]">Current SHA-256 Hash</div>
                <div className="font-mono text-[11px] break-all mt-0.5">{selected.hash}</div>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
