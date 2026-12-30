import React, { useEffect, useMemo, useState } from 'react';
import { KeyRound, ShieldAlert } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { api, type OtpChallengeState } from '../services/api';
import { formatPKR } from '../utils/format';

export const OtpVerificationPage: React.FC = () => {
  const { mode, state, refreshState } = useAuth();
  const { showToast } = useToast();

  const candidateTxns = useMemo(
    () => state.transactions.filter((t) => t.status === 'RECEIVED'),
    [state.transactions]
  );

  const [selectedTxnId, setSelectedTxnId] = useState('');
  const [challenge, setChallenge] = useState<OtpChallengeState | null>(null);
  const [code, setCode] = useState('');
  const [remainingSec, setRemainingSec] = useState(0);
  const [message, setMessage] = useState<{ tone: 'info' | 'error' | 'success'; text: string } | null>(null);

  const resolvedTxnId = selectedTxnId || candidateTxns[0]?.id || '';

  useEffect(() => {
    if (!challenge) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(challenge.expiresAt).getTime() - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);

  const handleRequestOtp = async () => {
    setMessage(null);
    if (!resolvedTxnId) {
      setMessage({ tone: 'error', text: 'Select a held or received transaction first.' });
      return;
    }
    try {
      const res = await api.requestOtp(resolvedTxnId);
      setChallenge(res.challenge);
      setCode('');
      await refreshState();
      if (res.challenge.deliveryStatus === 'SIMULATED_DEMO') {
        setMessage({
          tone: 'info',
          text: `Demo Mode OTP generated (simulated): ${res.challenge.demoCode}. Expires in 120s.`,
        });
      } else if (res.challenge.deliveryStatus === 'SMTP_NOT_CONFIGURED') {
        setMessage({
          tone: 'info',
          text: 'Local test delivery: no email is sent. Read the OTP in the server (Command Prompt) window.',
        });
      } else {
        setMessage({ tone: 'success', text: 'One-time verification code sent to your email address.' });
      }
      showToast('OTP challenge issued.', 'info');
    } catch (err) {
      setMessage({ tone: 'error', text: (err as Error).message });
      showToast((err as Error).message, 'error');
    }
  };

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!challenge) return;
    setMessage(null);
    try {
      const res = await api.verifyOtp(challenge.id, code.trim());
      await refreshState();
      if (res.ok) {
        setMessage({ tone: 'success', text: `OTP verified for ${challenge.txnId}. Security check passed.` });
        setChallenge(null);
        setCode('');
        showToast('OTP verified successfully.', 'success');
      }
    } catch (err) {
      const msg = (err as Error).message;
      setMessage({ tone: 'error', text: msg });
      await refreshState();
      showToast(msg, 'error');
    }
  };

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-xl font-semibold text-[#1F241D]">OTP Verification</h1>
        <p className="text-xs text-[#5F6659] mt-0.5">
          {mode === 'DEMO'
            ? 'Simulated OTP challenges in Demo Mode (HMAC-SHA256 hashed, 3 attempts, 120s expiry).'
            : 'Real Mode OTP challenges are HMAC-SHA256 hashed server-side with cooldown throttling and auto-block on failure.'}
        </p>
      </div>

      <div className="bg-white border border-[#E4E6E0] rounded-lg p-5 space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-[#1F241D]">
          <KeyRound className="w-4 h-4 text-[#6B7A3A]" />
          <span>Request &amp; Verify Code</span>
        </div>

        <div>
          <label className="block text-xs font-medium text-[#3F463A] mb-1">
            Transaction Requiring OTP
          </label>
          <select
            value={resolvedTxnId}
            onChange={(e) => {
              setSelectedTxnId(e.target.value);
              setChallenge(null);
            }}
            className="w-full h-9 px-3 text-xs bg-white border border-[#D3D6CD] rounded-md"
          >
            {candidateTxns.length === 0 && (
              <option value="">No transactions waiting for OTP</option>
            )}
            {candidateTxns.map((t) => (
              <option key={t.id} value={t.id}>
                {t.id} — {t.sender} → {t.receiver} ({formatPKR(t.amount)}, {t.status})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleRequestOtp}
          disabled={!resolvedTxnId}
          className="h-9 px-4 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
        >
          Request OTP Code
        </button>

        {message && (
          <div
            className={`px-3.5 py-2.5 text-xs rounded-md border ${
              message.tone === 'success'
                ? 'bg-[#EEF2E4] border-[#D5DDBF] text-[#465126]'
                : message.tone === 'error'
                ? 'bg-[#FAEDED] border-[#E8CBCB] text-[#8F2F2F]'
                : 'bg-[#FBF3E4] border-[#EAD4AE] text-[#7D5014]'
            }`}
          >
            {message.text}
          </div>
        )}

        {challenge && (
          <form onSubmit={handleVerify} className="pt-3 border-t border-[#E4E6E0] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5F6659]">
              <span>
                Challenge <strong className="font-mono text-[#1F241D]">{challenge.id}</strong>
              </span>
              <span className="tabular-nums">
                Expires in <strong>{remainingSec}s</strong> · Max {challenge.maxAttempts} attempts
              </span>
            </div>

            {challenge.deliveryStatus === 'SIMULATED_DEMO' && challenge.demoCode && (
              <div className="px-3 py-2 bg-[#FBF3E4] border border-[#EAD4AE] rounded-md text-xs text-[#7D5014] flex items-center justify-between">
                <span>Simulated Demo OTP</span>
                <span className="font-mono font-bold tracking-widest text-sm">
                  {challenge.demoCode}
                </span>
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                placeholder="Enter 6-digit OTP"
                className="flex-1 h-9 px-3 text-sm font-mono tracking-widest border border-[#D3D6CD] rounded-md"
              />
              <button
                type="submit"
                className="h-9 px-4 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                Verify OTP
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="bg-white border border-[#E4E6E0] rounded-lg p-4 flex items-start gap-2.5 text-xs text-[#5F6659]">
        <ShieldAlert className="w-4 h-4 text-[#8C5B15] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          3 incorrect attempts or letting the 120-second window expire automatically blocks the
          transaction and records the failed OTP indicator for fraud scoring. Repeated OTP requests
          trigger OTP-burst throttling.
        </p>
      </div>

      {state.otpChallenges.length > 0 && (
        <div className="bg-white border border-[#E4E6E0] rounded-lg overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#E4E6E0] text-xs font-semibold text-[#1F241D]">
            Recent OTP Challenges
          </div>
          <div className="divide-y divide-[#EFF0EC]">
            {state.otpChallenges.slice(0, 6).map((c) => (
              <div key={c.id} className="px-4 py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-semibold">{c.txnId}</span>
                  <span className="text-[#838A7C] ml-2">
                    {c.attempts}/{c.maxAttempts} attempts · {c.deliveryStatus}
                  </span>
                </div>
                <StatusBadge value={c.verified ? 'VERIFIED' : 'PENDING'} />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
