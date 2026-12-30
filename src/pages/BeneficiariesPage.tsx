import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import type { Beneficiary } from '../types';

export const BeneficiariesPage: React.FC = () => {
  const { state, refreshState } = useAuth();
  const { showToast } = useToast();

  const [openModal, setOpenModal] = useState(false);
  const [accountNumber, setAccountNumber] = useState('');
  const [nickname, setNickname] = useState('');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.addBeneficiary(accountNumber.trim(), nickname.trim());
      await refreshState();
      setOpenModal(false);
      setAccountNumber('');
      setNickname('');
      showToast('Beneficiary added.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await api.removeBeneficiary(id);
      await refreshState();
      showToast('Beneficiary removed.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const columns: Column<Beneficiary>[] = [
    { key: 'nickname', header: 'Nickname', render: (b) => <span className="font-medium">{b.nickname}</span> },
    { key: 'accountNumber', header: 'Account #', render: (b) => <span className="font-mono">{b.accountNumber}</span> },
    {
      key: 'flagged',
      header: 'Risk Status',
      render: (b) => <StatusBadge value={b.flagged ? 'FLAGGED' : 'ACTIVE'} />,
    },
    { key: 'createdAt', header: 'Added', render: (b) => <span className="text-xs text-[#5F6659]">{formatDateTime(b.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Remove',
      align: 'right',
      render: (b) => (
        <button
          type="button"
          onClick={() => handleRemove(b.id)}
          className="inline-flex items-center gap-1 text-xs text-[#8F2F2F] hover:underline cursor-pointer"
        >
          <Trash2 className="w-3.5 h-3.5" /> Remove
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Beneficiaries</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Save trusted recipients. Flagged or restricted accounts are automatically marked.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add Beneficiary
        </button>
      </div>

      <DataTable rows={state.beneficiaries} columns={columns} rowKey={(b) => b.id} emptyTitle="No saved beneficiaries" />

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Add Beneficiary" size="sm">
        <form onSubmit={handleAdd} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Nickname</label>
            <input type="text" value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="e.g. Home Rent" className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md" required />
          </div>
          <div>
            <label className="block font-medium mb-1">Account Number</label>
            <input type="text" value={accountNumber} onChange={(e) => setAccountNumber(e.target.value)} placeholder="FS0000001002" className="w-full h-9 px-3 font-mono border border-[#D3D6CD] rounded-md" required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenModal(false)} className="px-3 py-2 border border-[#D3D6CD] rounded-md cursor-pointer">Cancel</button>
            <button type="submit" className="px-3.5 py-2 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">Save</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
