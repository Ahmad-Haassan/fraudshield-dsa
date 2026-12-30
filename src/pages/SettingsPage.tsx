import React, { useEffect, useState } from 'react';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import type { RiskSettings } from '../types';

const WEIGHT_FIELDS: { key: keyof RiskSettings; label: string; help: string }[] = [
  { key: 'otpBurstWeight', label: 'OTP Burst', help: 'Repeated OTP requests within short window' },
  { key: 'failedOtpWeight', label: 'Failed OTP Attempts', help: 'Multiple failed OTP checks on transfer' },
  { key: 'newDeviceWeight', label: 'New / Unrecognized Device', help: 'Transfer from unseen device fingerprint' },
  { key: 'suspiciousIpWeight', label: 'Suspicious IP / Location', help: 'High-risk IP prefix or unusual region' },
  { key: 'largeAmountWeight', label: 'Large Amount', help: 'Transfer at or above large amount threshold' },
  { key: 'shortWindowVelocityWeight', label: 'Short-Window Velocity', help: 'Multiple rapid transfers from same sender' },
  { key: 'unusualPatternWeight', label: 'Unusual Pattern', help: 'Round/high-deviation transfer behavior' },
  { key: 'flaggedBeneficiaryWeight', label: 'Flagged Beneficiary', help: 'Receiver previously flagged or restricted' },
  { key: 'duplicateWeight', label: 'Duplicate Transfer', help: 'Same sender, receiver, and amount within 2 min' },
  { key: 'newBeneficiaryWeight', label: 'New Beneficiary', help: 'First-time transfer to recipient account' },
];

export const SettingsPage: React.FC = () => {
  const { user, state, refreshState } = useAuth();
  const perms = getPermissions(user?.role);
  const { showToast } = useToast();

  const [form, setForm] = useState<RiskSettings>(state.settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setForm(state.settings);
  }, [state.settings]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.updateSettings(form);
      await refreshState();
      showToast('Risk scoring weights and thresholds updated.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold text-[#1F241D]">Risk Engine Settings</h1>
        <p className="text-xs text-[#5F6659] mt-0.5">
          {perms.canManageSettings
            ? 'Configure thresholds and indicator weights for the active mode.'
            : 'Read-only view of the active FraudShield risk weights and thresholds.'}
        </p>
      </div>

      <form onSubmit={handleSave} className="space-y-4">
        <div className="bg-white border border-[#E4E6E0] rounded-lg p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#3F463A] mb-1">
              Large Amount Threshold (PKR)
            </label>
            <input
              type="number"
              disabled={!perms.canManageSettings}
              value={form.largeAmountThreshold}
              onChange={(e) => setForm({ ...form, largeAmountThreshold: Number(e.target.value) })}
              className="w-full h-9 px-3 text-xs tabular-nums border border-[#D3D6CD] rounded-md disabled:bg-[#F7F8F5]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3F463A] mb-1">
              HOLD Score Threshold
            </label>
            <input
              type="number"
              disabled={!perms.canManageSettings}
              value={form.holdScoreThreshold}
              onChange={(e) => setForm({ ...form, holdScoreThreshold: Number(e.target.value) })}
              className="w-full h-9 px-3 text-xs tabular-nums border border-[#D3D6CD] rounded-md disabled:bg-[#F7F8F5]"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#3F463A] mb-1">
              BLOCK Score Threshold
            </label>
            <input
              type="number"
              disabled={!perms.canManageSettings}
              value={form.blockScoreThreshold}
              onChange={(e) => setForm({ ...form, blockScoreThreshold: Number(e.target.value) })}
              className="w-full h-9 px-3 text-xs tabular-nums border border-[#D3D6CD] rounded-md disabled:bg-[#F7F8F5]"
            />
          </div>
        </div>

        <div className="bg-white border border-[#E4E6E0] rounded-lg overflow-hidden">
          <div className="px-5 py-3 border-b border-[#E4E6E0] text-sm font-semibold text-[#1F241D]">
            Fraud Indicator Weights
          </div>
          <div className="divide-y divide-[#EFF0EC]">
            {WEIGHT_FIELDS.map((field) => (
              <div key={field.key} className="px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-medium text-[#1F241D]">{field.label}</div>
                  <div className="text-[11px] text-[#838A7C]">{field.help}</div>
                </div>
                <input
                  type="number"
                  min={0}
                  max={100}
                  disabled={!perms.canManageSettings}
                  value={form[field.key]}
                  onChange={(e) => setForm({ ...form, [field.key]: Number(e.target.value) })}
                  className="w-20 h-8 px-2.5 text-xs text-right tabular-nums border border-[#D3D6CD] rounded-md disabled:bg-[#F7F8F5]"
                />
              </div>
            ))}
          </div>
        </div>

        {perms.canManageSettings && (
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="h-9 px-5 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Settings'}
            </button>
          </div>
        )}
      </form>
    </div>
  );
};
