import React from 'react';

const STYLE_MAP: Record<string, { label: string; className: string }> = {
  ACTIVE: { label: 'Active', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  ACTIVATED: { label: 'Activated', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  FROZEN: { label: 'Frozen', className: 'bg-[#F8EFE2] text-[#845516] border-[#E7D4B6]' },
  RESTRICTED: { label: 'Restricted', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  CLOSED: { label: 'Closed', className: 'bg-[#F1F2EF] text-[#565D51] border-[#DDE0D9]' },
  RECEIVED: { label: 'Received', className: 'bg-[#F1F2EF] text-[#52594D] border-[#DCDFD8]' },
  HELD: { label: 'Held', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  COMPLETED: { label: 'Completed', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  COMPLETE: { label: 'Complete', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  HOLD: { label: 'Hold', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  KEEP_ON_HOLD: { label: 'Keep on Hold', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  BLOCKED: { label: 'Blocked', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  BLOCK: { label: 'Block', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  LOW: { label: 'Low', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  MEDIUM: { label: 'Medium', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  HIGH: { label: 'High', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  OPEN: { label: 'Open', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  IN_REVIEW: { label: 'In Review', className: 'bg-[#F1F2EF] text-[#4A5243] border-[#D8DBD3]' },
  IN_PROGRESS: { label: 'In Progress', className: 'bg-[#F1F2EF] text-[#4A5243] border-[#D8DBD3]' },
  PENDING: { label: 'Pending', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  APPROVED: { label: 'Approved', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  APPROVE: { label: 'Approve', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  REJECTED: { label: 'Rejected', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  REJECT: { label: 'Reject', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  FRAUD: { label: 'Fraud', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  FALSE_POSITIVE: { label: 'False Positive', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  TRANSFER: { label: 'Transfer', className: 'bg-[#F4F5F2] text-[#43493E] border-[#E0E3DC]' },
  REVERSAL: { label: 'Reversal', className: 'bg-[#F8EFE2] text-[#7D5014] border-[#E6D3B5]' },
  INACTIVE: { label: 'Inactive', className: 'bg-[#F1F2EF] text-[#5F6659] border-[#DCDFD8]' },
  DRAFT: { label: 'Draft', className: 'bg-[#F1F2EF] text-[#52594D] border-[#DCDFD8]' },
  SUBMITTED: { label: 'Submitted', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  SUPERVISOR_REVIEWED: { label: 'Supervisor Reviewed', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  FINALIZED: { label: 'Finalized', className: 'bg-[#EEF2E4] text-[#3B461F] border-[#C5D1A5]' },
  IDLE: { label: 'Idle', className: 'bg-[#F1F2EF] text-[#52594D] border-[#DCDFD8]' },
  RUNNING: { label: 'Running', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  PAUSED: { label: 'Paused', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
  FLAGGED: { label: 'Flagged', className: 'bg-[#FAEDED] text-[#8F2F2F] border-[#E8CBCB]' },
  VERIFIED: { label: 'Verified', className: 'bg-[#EEF2E4] text-[#465126] border-[#D5DDBF]' },
  UNVERIFIED: { label: 'Unverified', className: 'bg-[#FBF3E4] text-[#8C5B15] border-[#EAD4AE]' },
};

interface StatusBadgeProps {
  value: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ value }) => {
  const key = value?.toUpperCase() || '';
  const entry = STYLE_MAP[key] || {
    label: value || '—',
    className: 'bg-[#F4F5F2] text-[#5F6659] border-[#E4E6E0]',
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium leading-4 border rounded whitespace-nowrap shrink-0 ${entry.className}`}
    >
      {entry.label}
    </span>
  );
};
