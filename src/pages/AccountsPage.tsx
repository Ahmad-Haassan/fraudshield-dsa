import React, { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, Plus } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { downloadCSV, formatDateTime, formatPKR } from '../utils/format';
import type { Account, AccountStatus } from '../types';

export const AccountsPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('q') || '');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [selected, setSelected] = useState<Account | null>(null);
  const [openModal, setOpenModal] = useState(false);
  const [holderName, setHolderName] = useState('');
  const [initialBalance, setInitialBalance] = useState('0');
  const [dailyLimit, setDailyLimit] = useState('');
  const [perTxnLimit, setPerTxnLimit] = useState('');
  const [pendingStatus, setPendingStatus] = useState<{ acc: Account; status: AccountStatus } | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return state.accounts.filter((a) => {
      if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
      if (!q) return true;
      return (
        a.accountNumber.toLowerCase().includes(q) ||
        a.holderName.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      );
    });
  }, [state.accounts, search, statusFilter]);

  const openDetails = (acc: Account) => {
    setSelected(acc);
    setDailyLimit(String(acc.dailyLimit));
    setPerTxnLimit(String(acc.perTxnLimit));
  };

  const handleOpenAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.openAccount({
        holderName: holderName.trim() || user?.fullName || 'Account Holder',
        balance: Number(initialBalance || 0),
      });
      await refreshState();
      setOpenModal(false);
      setHolderName('');
      setInitialBalance('0');
      showToast('Account created successfully.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleUpdateStatus = async (acc: Account, status: AccountStatus) => {
    try {
      await api.updateAccountStatus(acc.id, status);
      await refreshState();
      setSelected((prev) => (prev?.id === acc.id ? { ...prev, status } : prev));
      showToast(`Account ${acc.accountNumber} marked ${status}.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleSaveLimits = async () => {
    if (!selected) return;
    try {
      const res = await api.updateAccountLimits(selected.id, Number(dailyLimit), Number(perTxnLimit));
      await refreshState();
      setSelected(res.account);
      showToast('Account limits updated.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleDownloadStatement = (acc: Account) => {
    const txns = state.transactions.filter(
      (t) => t.sender === acc.accountNumber || t.receiver === acc.accountNumber
    );
    downloadCSV(
      `statement-${acc.accountNumber}.csv`,
      ['Txn ID', 'Type', 'Sender', 'Receiver', 'Amount (PKR)', 'Status', 'Risk Score', 'Date'],
      txns.map((t) => [t.id, t.type, t.sender, t.receiver, t.amount, t.status, t.riskScore, formatDateTime(t.createdAt)])
    );
    showToast(`Downloaded statement for ${acc.accountNumber}.`, 'success');
  };

  const columns: Column<Account>[] = [
    {
      key: 'accountNumber',
      header: 'Account #',
      sortValue: (a) => a.accountNumber,
      render: (a) => <span className="font-mono font-semibold">{a.accountNumber}</span>,
    },
    {
      key: 'holderName',
      header: 'Holder Name',
      sortValue: (a) => a.holderName,
      render: (a) => a.holderName,
    },
    {
      key: 'balance',
      header: 'Balance',
      align: 'right',
      sortValue: (a) => a.balance,
      render: (a) => <span className="tabular-nums font-medium">{formatPKR(a.balance)}</span>,
    },
    {
      key: 'dailyLimit',
      header: 'Daily Limit',
      align: 'right',
      sortValue: (a) => a.dailyLimit,
      render: (a) => <span className="tabular-nums text-[#5F6659]">{formatPKR(a.dailyLimit)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      sortValue: (a) => a.status,
      render: (a) => <StatusBadge value={a.status} />,
    },
    {
      key: 'actions',
      header: 'Statement',
      align: 'right',
      render: (a) => (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleDownloadStatement(a);
          }}
          className="inline-flex items-center gap-1 text-xs font-medium text-[#596630] hover:underline cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" /> CSV
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">Accounts</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            View balances, download statements, manage limits, and enforce restrictions.
          </p>
        </div>
        {(user?.role === 'ADMIN' || user?.role === 'CUSTOMER') && (
          <button
            type="button"
            onClick={() => setOpenModal(true)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Open Account
          </button>
        )}
      </div>

      <div className="bg-white border border-[#E4E6E0] rounded-lg p-3 flex flex-wrap items-center gap-3">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search account number or holder..."
          className="h-8 px-3 text-xs border border-[#D3D6CD] rounded-md w-64"
        />
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-8 px-2.5 text-xs border border-[#D3D6CD] rounded-md bg-white"
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="PENDING">Pending</option>
          <option value="FROZEN">Frozen</option>
          <option value="RESTRICTED">Restricted</option>
          <option value="CLOSED">Closed</option>
        </select>
      </div>

      <DataTable
        rows={filtered}
        columns={columns}
        rowKey={(a) => a.id}
        onRowClick={openDetails}
        emptyTitle="No accounts found"
      />

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.accountNumber} — ${selected.holderName}` : 'Account'}
        subtitle={selected ? `Balance: ${formatPKR(selected.balance)}` : ''}
        footer={
          selected && (
            <button
              type="button"
              onClick={() => handleDownloadStatement(selected)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#EEF2E4] border border-[#D5DDBF] text-[#465126] rounded-md cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Export CSV Statement
            </button>
          )
        }
      >
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 bg-[#FAFBF9] border border-[#E4E6E0] rounded-md p-3">
              <div>
                <div className="text-[#838A7C]">Status</div>
                <div className="mt-1"><StatusBadge value={selected.status} /></div>
              </div>
              <div>
                <div className="text-[#838A7C]">Balance</div>
                <div className="mt-1 font-semibold tabular-nums">{formatPKR(selected.balance)}</div>
              </div>
              <div>
                <div className="text-[#838A7C]">Per-Transaction Limit</div>
                <div className="mt-1 tabular-nums">{formatPKR(selected.perTxnLimit)}</div>
              </div>
              <div>
                <div className="text-[#838A7C]">Daily Limit</div>
                <div className="mt-1 tabular-nums">{formatPKR(selected.dailyLimit)}</div>
              </div>
            </div>

            {perms.canFinalDecision && (
              <div className="border border-[#E4E6E0] rounded-md p-3 space-y-2.5">
                <div className="font-semibold text-[#1F241D]">Update Transaction Limits (Admin)</div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[#5F6659] mb-1">Daily Limit (PKR)</label>
                    <input
                      type="number"
                      value={dailyLimit}
                      onChange={(e) => setDailyLimit(e.target.value)}
                      className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-[#5F6659] mb-1">Per-Txn Limit (PKR)</label>
                    <input
                      type="number"
                      value={perTxnLimit}
                      onChange={(e) => setPerTxnLimit(e.target.value)}
                      className="w-full h-8 px-2.5 border border-[#D3D6CD] rounded-md"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleSaveLimits}
                  className="px-3 py-1.5 bg-[#6B7A3A] text-white font-medium rounded-md cursor-pointer"
                >
                  Save Limits
                </button>
              </div>
            )}

            {perms.canRestrictCloseAccounts && (
              <div className="border border-[#E4E6E0] rounded-md p-3">
                <div className="font-semibold text-[#1F241D] mb-2">Account Status Controls</div>
                <div className="flex flex-wrap gap-2">
                  {selected.status !== 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => setPendingStatus({ acc: selected, status: 'ACTIVE' })}
                      className="px-3 py-1.5 bg-[#EEF2E4] text-[#465126] border border-[#D5DDBF] rounded-md font-medium cursor-pointer"
                    >
                      Unblock / Activate
                    </button>
                  )}
                  {selected.status !== 'FROZEN' && selected.status !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => setPendingStatus({ acc: selected, status: 'FROZEN' })}
                      className="px-3 py-1.5 bg-[#FBF3E4] text-[#8C5B15] border border-[#EAD4AE] rounded-md font-medium cursor-pointer"
                    >
                      Freeze
                    </button>
                  )}
                  {selected.status !== 'RESTRICTED' && selected.status !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => setPendingStatus({ acc: selected, status: 'RESTRICTED' })}
                      className="px-3 py-1.5 bg-[#FAEDED] text-[#8F2F2F] border border-[#E8CBCB] rounded-md font-medium cursor-pointer"
                    >
                      Restrict
                    </button>
                  )}
                  {selected.status !== 'CLOSED' && (
                    <button
                      type="button"
                      onClick={() => setPendingStatus({ acc: selected, status: 'CLOSED' })}
                      className="px-3 py-1.5 bg-white text-[#565D51] border border-[#D3D6CD] rounded-md font-medium cursor-pointer"
                    >
                      Close (PKR 0 only)
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Open New Account" size="sm">
        <form onSubmit={handleOpenAccount} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-[#3F463A] mb-1">Holder Name</label>
            <input
              type="text"
              value={holderName}
              onChange={(e) => setHolderName(e.target.value)}
              placeholder={user?.fullName || 'Account holder'}
              className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md"
              required
            />
          </div>
          {user?.role === 'ADMIN' && (
            <div>
              <label className="block font-medium text-[#3F463A] mb-1">Opening Balance (PKR)</label>
              <input
                type="number"
                min="0"
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              className="px-3 py-2 border border-[#D3D6CD] rounded-md cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-3.5 py-2 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer"
            >
              Create
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(pendingStatus)}
        onClose={() => setPendingStatus(null)}
        onConfirm={() => {
          if (pendingStatus) void handleUpdateStatus(pendingStatus.acc, pendingStatus.status);
        }}
        title="Confirm Account Status Change"
        message={
          pendingStatus
            ? `Change ${pendingStatus.acc.accountNumber} to ${pendingStatus.status}?`
            : ''
        }
        tone={pendingStatus?.status === 'RESTRICTED' || pendingStatus?.status === 'CLOSED' ? 'danger' : 'default'}
      />
    </div>
  );
};
