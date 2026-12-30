import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { jsPDF } from 'jspdf';
import { Download, GitBranch, Plus } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { formatDateTime } from '../utils/format';
import type { DecisionAction, InvestigationReport } from '../types';

export const ReportsPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();
  const filterCaseId = searchParams.get('caseId') || '';

  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<InvestigationReport | null>(null);
  const [parentReportId, setParentReportId] = useState<string | null>(null);

  // Create / draft form
  const [caseId, setCaseId] = useState(filterCaseId);
  const [evidence, setEvidence] = useState('');
  const [otpSummary, setOtpSummary] = useState('');
  const [deviceSummary, setDeviceSummary] = useState('');
  const [ipSummary, setIpSummary] = useState('');
  const [txHistorySummary, setTxHistorySummary] = useState('');
  const [findings, setFindings] = useState('');
  const [recommendation, setRecommendation] = useState<DecisionAction>('KEEP_ON_HOLD');

  // Supervisor / Admin review inputs
  const [supComments, setSupComments] = useState('');
  const [supRec, setSupRec] = useState<DecisionAction>('KEEP_ON_HOLD');
  const [adminComments, setAdminComments] = useState('');
  const [adminDecision, setAdminDecision] = useState<DecisionAction>('KEEP_ON_HOLD');

  const visibleReports = useMemo(() => {
    if (!filterCaseId) return state.reports;
    return state.reports.filter((r) => r.caseId === filterCaseId);
  }, [state.reports, filterCaseId]);

  const versionHistory = useMemo(() => {
    if (!selected) return [];
    return state.reports
      .filter((r) => r.caseId === selected.caseId)
      .sort((a, b) => b.version - a.version);
  }, [selected, state.reports]);

  const openNewDraft = (defaultCase?: string, parent?: InvestigationReport) => {
    setParentReportId(parent ? parent.id : null);
    setCaseId(parent?.caseId || defaultCase || state.cases[0]?.id || '');
    setEvidence(parent?.evidence || '');
    setOtpSummary(parent?.otpSummary || '');
    setDeviceSummary(parent?.deviceSummary || '');
    setIpSummary(parent?.ipSummary || '');
    setTxHistorySummary(parent?.transactionHistorySummary || '');
    setFindings(parent?.findings || '');
    setRecommendation(parent?.recommendation || 'KEEP_ON_HOLD');
    setCreateOpen(true);
  };

  const handleCreateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createReport({
        caseId: caseId || state.cases[0]?.id || '',
        parentReportId,
        evidence,
        otpSummary,
        deviceSummary,
        ipSummary,
        transactionHistorySummary: txHistorySummary,
        findings,
        recommendation,
      });
      await refreshState();
      setCreateOpen(false);
      setSelected(res.report);
      showToast(
        parentReportId
          ? `Created revised draft ${res.report.id} (v${res.report.version}).`
          : `Created draft report ${res.report.id}.`,
        'success'
      );
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveDraft = async () => {
    if (!selected) return;
    try {
      const res = await api.updateReportDraft(selected.id, {
        evidence: selected.evidence,
        otpSummary: selected.otpSummary,
        deviceSummary: selected.deviceSummary,
        ipSummary: selected.ipSummary,
        transactionHistorySummary: selected.transactionHistorySummary,
        findings: selected.findings,
        recommendation: selected.recommendation,
      });
      await refreshState();
      setSelected(res.report);
      showToast('Draft saved.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSubmitReport = async () => {
    if (!selected) return;
    try {
      const res = await api.submitReport(selected.id);
      await refreshState();
      setSelected(res.report);
      showToast(`${res.report.id} submitted to Supervisor.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSupervisorReview = async () => {
    if (!selected) return;
    try {
      const res = await api.supervisorReviewReport(selected.id, supComments, supRec);
      await refreshState();
      setSelected(res.report);
      setSupComments('');
      showToast('Supervisor review recorded.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleAdminDecision = async () => {
    if (!selected) return;
    try {
      const res = await api.adminDecideReport(selected.id, adminDecision, adminComments);
      await refreshState();
      setSelected(res.report);
      setAdminComments('');
      showToast(`Admin final decision (${adminDecision}) recorded.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const exportPdf = (rpt: InvestigationReport) => {
    const doc = new jsPDF();
    doc.setFontSize(16);
    doc.text(`FraudShield Investigation Report`, 14, 18);
    doc.setFontSize(10);
    doc.text(`Report ID: ${rpt.id}  |  Version: v${rpt.version}  |  Status: ${rpt.status}`, 14, 26);
    doc.text(`Case ID: ${rpt.caseId}  |  Transaction: ${rpt.txnId}  |  Risk: ${rpt.riskScore} (${rpt.riskLevel})`, 14, 33);
    doc.text(`Created By: ${rpt.createdBy}  |  Updated: ${formatDateTime(rpt.updatedAt)}`, 14, 40);

    let y = 52;
    const writeSection = (title: string, body: string) => {
      doc.setFontSize(11);
      doc.text(title, 14, y);
      y += 6;
      doc.setFontSize(9.5);
      const lines = doc.splitTextToSize(body || '—', 180);
      doc.text(lines, 14, y);
      y += lines.length * 5 + 5;
      if (y > 265) {
        doc.addPage();
        y = 18;
      }
    };

    writeSection('Fraud Indicators', rpt.fraudIndicators.join(', ') || 'None');
    writeSection('Evidence', rpt.evidence);
    writeSection('OTP Summary', rpt.otpSummary);
    writeSection('Device Summary', rpt.deviceSummary);
    writeSection('IP / Location Summary', rpt.ipSummary);
    writeSection('Transaction History Summary', rpt.transactionHistorySummary);
    writeSection('Analyst Findings', rpt.findings);
    writeSection('Analyst Recommendation', rpt.recommendation);
    writeSection(
      'Supervisor Review',
      rpt.supervisorReviewedBy
        ? `${rpt.supervisorReviewedBy} (${rpt.supervisorRecommendation}): ${rpt.supervisorComments}`
        : 'Pending'
    );
    writeSection(
      'Admin Final Decision',
      rpt.adminDecidedBy
        ? `${rpt.adminDecidedBy} (${rpt.adminDecision}): ${rpt.adminComments}`
        : 'Pending'
    );

    doc.save(`${rpt.id}-v${rpt.version}.pdf`);
    showToast(`Exported ${rpt.id}-v${rpt.version}.pdf.`, 'success');
  };

  const columns: Column<InvestigationReport>[] = [
    { key: 'id', header: 'Report ID', render: (r) => <span className="font-mono font-semibold">{r.id}</span> },
    { key: 'caseId', header: 'Case', render: (r) => <span className="font-mono">{r.caseId}</span> },
    { key: 'txnId', header: 'Txn', render: (r) => <span className="font-mono">{r.txnId}</span> },
    { key: 'version', header: 'Version', render: (r) => <span className="font-mono text-xs">v{r.version}</span> },
    { key: 'risk', header: 'Risk', render: (r) => <StatusBadge value={r.riskLevel} /> },
    { key: 'recommendation', header: 'Analyst Rec', render: (r) => <StatusBadge value={r.recommendation} /> },
    { key: 'status', header: 'Status', render: (r) => <StatusBadge value={r.status} /> },
    {
      key: 'pdf',
      header: 'PDF',
      align: 'right',
      render: (r) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            exportPdf(r);
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#596630] hover:underline cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> PDF
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Investigation Reports</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Versioned Analyst reports reviewed by Supervisor and finalized by Admin with PDF export.
          </p>
        </div>
        {perms.canCreateReports && (
          <button
            type="button"
            onClick={() => openNewDraft(filterCaseId)}
            disabled={state.cases.length === 0}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> New Report Draft
          </button>
        )}
      </div>

      <DataTable
        rows={visibleReports}
        columns={columns}
        rowKey={(r) => r.id}
        onRowClick={(r) => {
          setSelected(r);
          setSupRec(r.recommendation);
          setAdminDecision(r.supervisorRecommendation || r.recommendation);
        }}
        emptyTitle="No investigation reports yet"
      />

      {/* Report Detail Modal */}
      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.id} (v${selected.version})` : 'Report'}
        subtitle={selected ? `Case ${selected.caseId} · Txn ${selected.txnId} · Risk ${selected.riskScore} (${selected.riskLevel})` : ''}
        size="lg"
        footer={
          selected && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportPdf(selected)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white border border-[#D3D6CD] rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export PDF
              </button>
              {perms.canCreateReports && selected.status !== 'DRAFT' && (
                <button
                  type="button"
                  onClick={() => {
                    const prev = selected;
                    setSelected(null);
                    openNewDraft(prev.caseId, prev);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#EEF2E4] border border-[#D5DDBF] text-[#465126] rounded-md cursor-pointer"
                >
                  <GitBranch className="w-3.5 h-3.5" /> Revise (Create v{selected.version + 1})
                </button>
              )}
              {perms.canCreateReports && selected.status === 'DRAFT' && (
                <>
                  <button
                    type="button"
                    onClick={handleSaveDraft}
                    className="px-3 py-2 text-xs font-medium bg-white border border-[#D3D6CD] rounded-md cursor-pointer"
                  >
                    Save Draft
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitReport}
                    className="px-3.5 py-2 text-xs font-semibold bg-[#6B7A3A] text-white rounded-md cursor-pointer"
                  >
                    Submit to Supervisor
                  </button>
                </>
              )}
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge value={selected.status} />
              <StatusBadge value={selected.riskLevel} />
              <StatusBadge value={selected.recommendation} />
              <span className="text-[#838A7C]">Indicators: {selected.fraudIndicators.join(', ') || 'None'}</span>
            </div>

            {perms.canCreateReports && selected.status === 'DRAFT' ? (
              <div className="space-y-3">
                <div>
                  <label className="block font-medium mb-1">Evidence</label>
                  <textarea value={selected.evidence} onChange={(e) => setSelected({ ...selected, evidence: e.target.value })} rows={2} className="w-full p-2 border border-[#D3D6CD] rounded-md" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium mb-1">OTP Summary</label>
                    <input type="text" value={selected.otpSummary} onChange={(e) => setSelected({ ...selected, otpSummary: e.target.value })} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Device Summary</label>
                    <input type="text" value={selected.deviceSummary} onChange={(e) => setSelected({ ...selected, deviceSummary: e.target.value })} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">IP / Location Summary</label>
                    <input type="text" value={selected.ipSummary} onChange={(e) => setSelected({ ...selected, ipSummary: e.target.value })} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md" />
                  </div>
                  <div>
                    <label className="block font-medium mb-1">Recommendation</label>
                    <select value={selected.recommendation} onChange={(e) => setSelected({ ...selected, recommendation: e.target.value as DecisionAction })} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md bg-white">
                      <option value="APPROVE">APPROVE</option>
                      <option value="REJECT">REJECT</option>
                      <option value="KEEP_ON_HOLD">KEEP_ON_HOLD</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block font-medium mb-1">Findings</label>
                  <textarea value={selected.findings} onChange={(e) => setSelected({ ...selected, findings: e.target.value })} rows={3} className="w-full p-2 border border-[#D3D6CD] rounded-md" />
                </div>
              </div>
            ) : (
              <div className="bg-[#FAFBF9] border border-[#E4E6E0] rounded-md p-3.5 space-y-2">
                <div><strong>Evidence:</strong> {selected.evidence || '—'}</div>
                <div><strong>OTP:</strong> {selected.otpSummary}</div>
                <div><strong>Device:</strong> {selected.deviceSummary}</div>
                <div><strong>IP/Location:</strong> {selected.ipSummary}</div>
                <div><strong>History:</strong> {selected.transactionHistorySummary}</div>
                <div><strong>Findings:</strong> {selected.findings}</div>
              </div>
            )}

            {selected.supervisorReviewedBy && (
              <div className="bg-[#EEF2E4]/60 border border-[#D5DDBF] rounded-md p-3">
                <div className="font-semibold text-[#465126]">
                  Supervisor Review ({selected.supervisorRecommendation}) — {selected.supervisorReviewedBy}
                </div>
                <p className="mt-1 text-[#3F463A]">{selected.supervisorComments}</p>
              </div>
            )}

            {selected.adminDecidedBy && (
              <div className="bg-[#EEF2E4] border border-[#C5D1A5] rounded-md p-3">
                <div className="font-semibold text-[#3B461F]">
                  Admin Final Decision ({selected.adminDecision}) — {selected.adminDecidedBy}
                </div>
                <p className="mt-1 text-[#3F463A]">{selected.adminComments || 'No remarks.'}</p>
              </div>
            )}

            {perms.canReviewReports && selected.status === 'SUBMITTED' && (
              <div className="border border-[#E4E6E0] rounded-md p-3 space-y-2">
                <div className="font-semibold text-[#1F241D]">Supervisor Review</div>
                <select value={supRec} onChange={(e) => setSupRec(e.target.value as DecisionAction)} className="h-8 px-2.5 border border-[#D3D6CD] rounded-md bg-white">
                  <option value="APPROVE">Recommend APPROVE</option>
                  <option value="REJECT">Recommend REJECT</option>
                  <option value="KEEP_ON_HOLD">Recommend KEEP_ON_HOLD</option>
                </select>
                <textarea value={supComments} onChange={(e) => setSupComments(e.target.value)} placeholder="Supervisor review comments..." rows={2} className="w-full p-2 border border-[#D3D6CD] rounded-md" />
                <button type="button" onClick={handleSupervisorReview} className="px-3 py-1.5 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">
                  Submit Supervisor Review
                </button>
              </div>
            )}

            {perms.canFinalDecision && selected.status !== 'FINALIZED' && (
              <div className="border border-[#D5DDBF] bg-[#F8FAF3] rounded-md p-3 space-y-2">
                <div className="font-semibold text-[#1F241D]">
                  Admin Final Decision (Approve re-runs mandatory security checks)
                </div>
                <select value={adminDecision} onChange={(e) => setAdminDecision(e.target.value as DecisionAction)} className="h-8 px-2.5 border border-[#D3D6CD] rounded-md bg-white">
                  <option value="APPROVE">APPROVE (Re-verify &amp; Settle)</option>
                  <option value="REJECT">REJECT (Block)</option>
                  <option value="KEEP_ON_HOLD">KEEP_ON_HOLD</option>
                </select>
                <textarea value={adminComments} onChange={(e) => setAdminComments(e.target.value)} placeholder="Final decision remarks..." rows={2} className="w-full p-2 border border-[#D3D6CD] rounded-md" />
                <button type="button" onClick={handleAdminDecision} className="px-3 py-1.5 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">
                  Record Final Decision
                </button>
              </div>
            )}

            {versionHistory.length > 1 && (
              <div className="pt-2 border-t border-[#E4E6E0]">
                <div className="font-semibold text-[#1F241D] mb-2">Version History for {selected.caseId}</div>
                <div className="space-y-1.5">
                  {versionHistory.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSelected(v)}
                      className={`w-full text-left px-3 py-2 border rounded-md flex items-center justify-between cursor-pointer ${
                        v.id === selected.id ? 'border-[#6B7A3A] bg-[#EEF2E4]/50' : 'border-[#E4E6E0] hover:bg-[#FAFBF9]'
                      }`}
                    >
                      <span className="font-mono">{v.id} · v{v.version}</span>
                      <StatusBadge value={v.status} />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* New / Revised Report Draft Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={parentReportId ? 'Create Revised Investigation Report' : 'New Investigation Report Draft'}
      >
        <form onSubmit={handleCreateReport} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Linked Case</label>
            <select value={caseId || state.cases[0]?.id || ''} onChange={(e) => setCaseId(e.target.value)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md bg-white" disabled={Boolean(parentReportId)}>
              {state.cases.map((c) => (
                <option key={c.id} value={c.id}>{c.id} — {c.txnId} ({c.status})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-medium mb-1">Evidence</label>
            <textarea value={evidence} onChange={(e) => setEvidence(e.target.value)} rows={2} className="w-full p-2 border border-[#D3D6CD] rounded-md" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">OTP Summary</label>
              <input type="text" value={otpSummary} onChange={(e) => setOtpSummary(e.target.value)} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md" />
            </div>
            <div>
              <label className="block font-medium mb-1">Device Summary</label>
              <input type="text" value={deviceSummary} onChange={(e) => setDeviceSummary(e.target.value)} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md" />
            </div>
          </div>
          <div>
            <label className="block font-medium mb-1">IP / Location Summary</label>
            <input type="text" value={ipSummary} onChange={(e) => setIpSummary(e.target.value)} className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md" />
          </div>
          <div>
            <label className="block font-medium mb-1">Findings</label>
            <textarea value={findings} onChange={(e) => setFindings(e.target.value)} rows={3} className="w-full p-2 border border-[#D3D6CD] rounded-md" required />
          </div>
          <div>
            <label className="block font-medium mb-1">Recommendation</label>
            <select value={recommendation} onChange={(e) => setRecommendation(e.target.value as DecisionAction)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md bg-white">
              <option value="APPROVE">APPROVE</option>
              <option value="REJECT">REJECT</option>
              <option value="KEEP_ON_HOLD">KEEP_ON_HOLD</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="px-3 py-2 border border-[#D3D6CD] rounded-md cursor-pointer">Cancel</button>
            <button type="submit" className="px-3.5 py-2 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">Create Draft</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
