import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { DataTable, type Column } from '../components/DataTable';
import { Modal } from '../components/Modal';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { formatDateTime } from '../utils/format';
import type { AppUser, UserRole } from '../types';

const ASSIGNABLE_ROLES: UserRole[] = ['CUSTOMER', 'ANALYST', 'SUPERVISOR', 'ADMIN', 'AUDITOR'];

export const UsersPage: React.FC = () => {
  const { state, refreshState } = useAuth();
  const { showToast } = useToast();

  const [openModal, setOpenModal] = useState(false);
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<UserRole>('ANALYST');
  const [password, setPassword] = useState('');

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createUser({ fullName, username, email, role, password });
      await refreshState();
      setOpenModal(false);
      setFullName('');
      setUsername('');
      setEmail('');
      setPassword('');
      showToast('User created successfully.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleActivate = async (u: AppUser) => {
    try {
      await api.activateUser(u.id);
      await refreshState();
      showToast(`${u.fullName} activated and pending account enabled.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleToggleActive = async (u: AppUser) => {
    try {
      await api.updateUser(u.id, { active: !u.active });
      await refreshState();
      showToast(`${u.fullName} ${u.active ? 'disabled' : 'enabled'}.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleRoleChange = async (u: AppUser, nextRole: UserRole) => {
    try {
      await api.updateUser(u.id, { role: nextRole });
      await refreshState();
      showToast(`Role updated for ${u.fullName}.`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const columns: Column<AppUser>[] = [
    { key: 'fullName', header: 'Name', render: (u) => <span className="font-medium">{u.fullName}</span> },
    { key: 'username', header: 'Username', render: (u) => <span className="font-mono text-xs">{u.username}</span> },
    { key: 'email', header: 'Email', render: (u) => <span className="text-xs text-[#5F6659]">{u.email}</span> },
    {
      key: 'role',
      header: 'Role',
      render: (u) =>
        u.role === 'SERVICE' ? (
          <StatusBadge value="SERVICE" />
        ) : (
          <select
            value={u.role}
            onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
            className="h-7 px-2 text-xs border border-[#D3D6CD] rounded bg-white"
          >
            {ASSIGNABLE_ROLES.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
        ),
    },
    {
      key: 'activation',
      header: 'Activation',
      render: (u) => <StatusBadge value={u.activated ? 'ACTIVATED' : 'PENDING'} />,
    },
    {
      key: 'active',
      header: 'Status',
      render: (u) => <StatusBadge value={u.active ? 'ACTIVE' : 'INACTIVE'} />,
    },
    {
      key: 'createdAt',
      header: 'Created',
      render: (u) => <span className="text-xs text-[#5F6659]">{formatDateTime(u.createdAt)}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      align: 'right',
      render: (u) =>
        u.role === 'SERVICE' ? (
          <span className="text-[11px] text-[#838A7C]">Internal</span>
        ) : (
          <div className="inline-flex gap-1.5">
            {!u.activated && (
              <button
                type="button"
                onClick={() => handleActivate(u)}
                className="px-2 py-1 text-[11px] bg-[#EEF2E4] border border-[#D5DDBF] text-[#465126] rounded cursor-pointer"
              >
                Activate
              </button>
            )}
            <button
              type="button"
              onClick={() => handleToggleActive(u)}
              className="px-2 py-1 text-[11px] bg-white border border-[#D3D6CD] rounded hover:bg-[#F4F5F2] cursor-pointer"
            >
              {u.active ? 'Disable' : 'Enable'}
            </button>
          </div>
        ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#1F241D]">User Management</h1>
          <p className="text-xs text-[#5F6659] mt-0.5">
            Activate pending customers, manage roles (Customer, Analyst, Supervisor, Admin, Auditor), and toggle access.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpenModal(true)}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Add User
        </button>
      </div>

      <DataTable rows={state.users} columns={columns} rowKey={(u) => u.id} emptyTitle="No users found" />

      <Modal open={openModal} onClose={() => setOpenModal(false)} title="Add User" size="sm">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium text-[#3F463A] mb-1">Full Name</label>
            <input type="text" value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md" required />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-[#3F463A] mb-1">Username</label>
              <input type="text" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md" required />
            </div>
            <div>
              <label className="block font-medium text-[#3F463A] mb-1">Role</label>
              <select value={role} onChange={(e) => setRole(e.target.value as UserRole)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md bg-white">
                {ASSIGNABLE_ROLES.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block font-medium text-[#3F463A] mb-1">Email</label>
            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md" required />
          </div>
          <div>
            <label className="block font-medium text-[#3F463A] mb-1">Initial Password</label>
            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full h-9 px-3 border border-[#D3D6CD] rounded-md" required />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setOpenModal(false)} className="px-3 py-2 border border-[#D3D6CD] rounded-md cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="px-3.5 py-2 bg-[#6B7A3A] text-white font-semibold rounded-md cursor-pointer">
              Create User
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
