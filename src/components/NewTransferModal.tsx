import React, { useMemo, useState } from 'react';
import { Modal } from './Modal';
import { useAuth } from './AuthContext';
import { useToast } from './Toast';
import { api } from '../services/api';
import { formatPKR } from '../utils/format';

interface NewTransferModalProps {
  open: boolean;
  onClose: () => void;
  onCreated?: (txnId: string) => void;
}

export const NewTransferModal: React.FC<NewTransferModalProps> = ({ open, onClose, onCreated }) => {
  const { state, mode, refreshState } = useAuth();
  const { showToast } = useToast();

  const activeAccounts = useMemo(
    () => state.accounts.filter((a) => a.status === 'ACTIVE'),
    [state.accounts]
  );

  const [sender, setSender] = useState('');
  const [receiver, setReceiver] = useState('');
  const [amount, setAmount] = useState('');
  const [deviceId, setDeviceId] = useState('web-browser-desktop');
  const [ipAddress, setIpAddress] = useState('103.244.178.14');
  const [location, setLocation] = useState('Lahore, PK');
  const [forceOtpBurst, setForceOtpBurst] = useState(false);
  const [forceFailedOtp, setForceFailedOtp] = useState(false);
  const [forceNewDevice, setForceNewDevice] = useState(false);
  const [forceSuspiciousIp, setForceSuspiciousIp] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const resolvedSender = sender || activeAccounts[0]?.accountNumber || '';
  const senderAcc = activeAccounts.find((a) => a.accountNumber === resolvedSender);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numAmount = Number(amount);
    if (!resolvedSender) {
      setError('Select a sender account.');
      return;
    }
    if (!receiver.trim()) {
      setError('Enter or select a receiver account number.');
      return;
    }
    if (receiver.trim() === resolvedSender) {
      setError('Sender and receiver accounts must differ.');
      return;
    }
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setError('Amount must be greater than PKR 0.');
      return;
    }

    setSubmitting(true);
    try {
      const idempotencyKey = `ui-${resolvedSender}-${receiver.trim()}-${numAmount}-${Math.floor(Date.now() / 5000)}`;
      const res = await api.createTransfer({
        sender: resolvedSender,
        receiver: receiver.trim().toUpperCase(),
        amount: numAmount,
        deviceId: deviceId.trim() || 'web-browser-desktop',
        ipAddress: ipAddress.trim() || '127.0.0.1',
        location: location.trim(),
        idempotencyKey,
        forceOtpBurst: mode === 'DEMO' ? forceOtpBurst : false,
        forceFailedOtp: mode === 'DEMO' ? forceFailedOtp : false,
        forceNewDevice: mode === 'DEMO' ? forceNewDevice : false,
        forceSuspiciousIp: mode === 'DEMO' ? forceSuspiciousIp : false,
      });
      await refreshState();
      const txn = res.transaction;
      const tone =
        txn.status === 'COMPLETED' ? 'success' : txn.status === 'BLOCKED' ? 'error' : 'warning';
      showToast(
        `${txn.id} ${txn.status} (risk score ${txn.riskScore} · ${txn.riskLevel}). ${
          txn.status === 'COMPLETED' ? 'Funds settled.' : txn.status === 'RECEIVED' ? 'Verify it on the OTP page. No money deducted yet.' : 'No money deducted.'
        }`,
        tone
      );
      setAmount('');
      setReceiver('');
      onCreated?.(txn.id);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Initiate Transfer"
      subtitle={
        mode === 'DEMO'
          ? 'Demo Mode transfer evaluated against the 8-indicator fraud engine'
          : 'Real-time risk screening prevents funds from leaving on HOLD or BLOCKED'
      }
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium text-[#3F463A] bg-white border border-[#D3D6CD] rounded-md hover:bg-[#F4F5F2] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            form="new-transfer-form"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium text-white bg-[#6B7A3A] hover:bg-[#596630] rounded-md disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Evaluating...' : 'Submit Transfer'}
          </button>
        </>
      }
    >
      <form id="new-transfer-form" onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="px-3 py-2 text-xs text-[#8F2F2F] bg-[#FAEDED] border border-[#E8CBCB] rounded-md">
            {error}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#3F463A] mb-1">From Account</label>
          <select
            value={resolvedSender}
            onChange={(e) => setSender(e.target.value)}
            className="w-full h-9 px-3 text-xs bg-white border border-[#D3D6CD] rounded-md"
          >
            {activeAccounts.length === 0 && <option value="">No active accounts available</option>}
            {activeAccounts.map((acc) => (
              <option key={acc.id} value={acc.accountNumber}>
                {acc.accountNumber} — {acc.holderName} ({formatPKR(acc.balance)})
              </option>
            ))}
          </select>
          {senderAcc && (
            <p className="text-[11px] text-[#838A7C] mt-1 tabular-nums">
              Per-txn limit: {formatPKR(senderAcc.perTxnLimit)} · Daily limit:{' '}
              {formatPKR(senderAcc.dailyLimit)}
            </p>
          )}
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F463A] mb-1">To Account Number</label>
          <input
            type="text"
            list="receiver-account-options"
            value={receiver}
            onChange={(e) => setReceiver(e.target.value)}
            placeholder="e.g. FS0000001002"
            className="w-full h-9 px-3 text-xs font-mono bg-white border border-[#D3D6CD] rounded-md"
          />
          <datalist id="receiver-account-options">
            {state.beneficiaries.map((b) => (
              <option key={b.id} value={b.accountNumber}>
                {b.nickname} {b.flagged ? '(Flagged)' : ''}
              </option>
            ))}
            {state.accounts
              .filter((a) => a.accountNumber !== resolvedSender)
              .map((a) => (
                <option key={a.id} value={a.accountNumber}>
                  {a.holderName} ({a.status})
                </option>
              ))}
          </datalist>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F463A] mb-1">Amount (PKR)</label>
          <input
            type="number"
            min="1"
            step="1"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="e.g. 25000"
            className="w-full h-9 px-3 text-xs tabular-nums bg-white border border-[#D3D6CD] rounded-md"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#5F6659] mb-1">Device ID</label>
            <input
              type="text"
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              className="w-full h-8 px-2.5 text-xs bg-white border border-[#D3D6CD] rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#5F6659] mb-1">IP Address</label>
            <input
              type="text"
              value={ipAddress}
              onChange={(e) => setIpAddress(e.target.value)}
              className="w-full h-8 px-2.5 text-xs font-mono bg-white border border-[#D3D6CD] rounded-md"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#5F6659] mb-1">Location</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full h-8 px-2.5 text-xs bg-white border border-[#D3D6CD] rounded-md"
            />
          </div>
        </div>

        {mode === 'DEMO' && (
          <div className="border border-[#EAD4AE] bg-[#FBF3E4]/60 rounded-md p-3">
            <div className="text-[11px] font-semibold text-[#7D5014] mb-2">
              Demo Scenario Risk Signals (optional)
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs text-[#43493E]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceOtpBurst}
                  onChange={(e) => setForceOtpBurst(e.target.checked)}
                />
                <span>OTP burst</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceFailedOtp}
                  onChange={(e) => setForceFailedOtp(e.target.checked)}
                />
                <span>Failed OTP attempts</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceNewDevice}
                  onChange={(e) => setForceNewDevice(e.target.checked)}
                />
                <span>New device</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={forceSuspiciousIp}
                  onChange={(e) => setForceSuspiciousIp(e.target.checked)}
                />
                <span>Suspicious IP</span>
              </label>
            </div>
          </div>
        )}
      </form>
    </Modal>
  );
};
