import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/Toast';
import { api } from '../services/api';

export const LoginPage: React.FC = () => {
  const { login, register } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'login' | 'register'>('login');
  const [needsSetup, setNeedsSetup] = useState(false);
  const [checkingSetup, setCheckingSetup] = useState(true);

  // Initial setup form
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');
  const [setupBusy, setSetupBusy] = useState(false);

  // Login form
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);

  // Register form
  const [fullName, setFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regBusy, setRegBusy] = useState(false);

  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    let active = true;
    api
      .getSetupStatus()
      .then((res) => {
        if (active) setNeedsSetup(res.needsSetup);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setCheckingSetup(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSetup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (setupPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setSetupBusy(true);
    try {
      await api.setupAdmin(setupPassword);
      setNeedsSetup(false);
      setPassword(setupPassword);
      setUsername('admin');
      setInfoMsg('Initial credentials saved. Sign in with your username and password.');
      showToast('Initial Admin setup completed.', 'success');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSetupBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (!username.trim() || !password) {
      setError('Enter your username or email and password.');
      return;
    }
    setLoginBusy(true);
    try {
      const user = await login(username.trim(), password);
      showToast(`Signed in as ${user.fullName} (${user.role}).`, 'success');
      navigate('/');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setRegBusy(true);
    try {
      const msg = await register({
        fullName: fullName.trim(),
        username: regUsername.trim().toLowerCase(),
        email: regEmail.trim().toLowerCase(),
        password: regPassword,
      });
      setInfoMsg(msg);
      setFullName('');
      setRegUsername('');
      setRegEmail('');
      setRegPassword('');
      setTab('login');
      showToast('Registration submitted. Awaiting Admin activation.', 'info');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRegBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F2] flex items-center justify-center p-6">
      <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 bg-white border border-[#E4E6E0] rounded-lg overflow-hidden">
        {/* Left brand panel */}
        <div className="md:col-span-5 bg-[#FAFBF9] border-b md:border-b-0 md:border-r border-[#E4E6E0] p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-md bg-[#6B7A3A] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <span className="text-lg font-semibold tracking-tight text-[#1F241D]">
                FraudShield
              </span>
            </div>
            <h1 className="text-xl font-semibold text-[#1F241D] mt-6 leading-snug">
              Banking Fraud Detection &amp; Prevention
            </h1>
            <p className="text-xs text-[#5F6659] mt-2.5 leading-relaxed">
              Prevent suspicious transactions before money leaves the sender account using an
              8-indicator risk engine, hashed OTP checks, versioned investigation reports, and
              role-based approvals.
            </p>
          </div>

          <div className="mt-8 pt-5 border-t border-[#E4E6E0] space-y-2 text-[11px] text-[#5F6659]">
            <div className="flex justify-between">
              <span>Low risk (0–39)</span>
              <span className="font-medium text-[#465126]">Auto-complete</span>
            </div>
            <div className="flex justify-between">
              <span>Medium risk (40–69)</span>
              <span className="font-medium text-[#8C5B15]">Hold for review</span>
            </div>
            <div className="flex justify-between">
              <span>High risk (70–100)</span>
              <span className="font-medium text-[#8F2F2F]">Block &amp; escalate</span>
            </div>
          </div>
        </div>

        {/* Right authentication panel — strictly NO Demo/Real selector on initial login */}
        <div className="md:col-span-7 p-8 flex flex-col justify-center">
          {checkingSetup ? (
            <div className="text-xs text-[#5F6659] py-8 text-center">Checking server status...</div>
          ) : needsSetup ? (
            <form onSubmit={handleSetup} className="space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[#1F241D]">Initial Admin Setup</h2>
                <p className="text-xs text-[#5F6659] mt-1">
                  Set the initial password for the seeded accounts (admin, analyst, supervisor,
                  auditor, imran.cust, mehreen.cust). This form locks automatically once saved.
                </p>
              </div>
              {error && (
                <div className="px-3 py-2 text-xs text-[#8F2F2F] bg-[#FAEDED] border border-[#E8CBCB] rounded-md">
                  {error}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-[#3F463A] mb-1">
                  New Password (min 6 characters)
                </label>
                <input
                  type="password"
                  value={setupPassword}
                  onChange={(e) => setSetupPassword(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#3F463A] mb-1">
                  Confirm Password
                </label>
                <input
                  type="password"
                  value={setupConfirm}
                  onChange={(e) => setSetupConfirm(e.target.value)}
                  className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md"
                  required
                />
              </div>
              <button
                type="submit"
                disabled={setupBusy}
                className="w-full h-9 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
              >
                {setupBusy ? 'Saving...' : 'Complete Setup'}
              </button>
            </form>
          ) : (
            <>
              <div className="flex border-b border-[#E4E6E0] mb-5">
                <button
                  type="button"
                  onClick={() => {
                    setTab('login');
                    setError('');
                  }}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 -mb-px cursor-pointer ${
                    tab === 'login'
                      ? 'border-[#6B7A3A] text-[#1F241D]'
                      : 'border-transparent text-[#5F6659] hover:text-[#1F241D]'
                  }`}
                >
                  <Lock className="w-3.5 h-3.5" />
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setError('');
                  }}
                  className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold border-b-2 -mb-px cursor-pointer ${
                    tab === 'register'
                      ? 'border-[#6B7A3A] text-[#1F241D]'
                      : 'border-transparent text-[#5F6659] hover:text-[#1F241D]'
                  }`}
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Customer Register
                </button>
              </div>

              {error && (
                <div className="mb-4 px-3 py-2 text-xs text-[#8F2F2F] bg-[#FAEDED] border border-[#E8CBCB] rounded-md">
                  {error}
                </div>
              )}
              {infoMsg && (
                <div className="mb-4 px-3 py-2 text-xs text-[#465126] bg-[#EEF2E4] border border-[#D5DDBF] rounded-md">
                  {infoMsg}
                </div>
              )}

              {tab === 'login' ? (
                <form onSubmit={handleLogin} className="space-y-4">
                  <div>
                    <label className="block text-xs font-medium text-[#3F463A] mb-1">
                      Username or Email
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="e.g. admin, analyst, supervisor, auditor, imran.cust"
                      className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md focus:border-[#6B7A3A] focus:outline-none"
                      autoComplete="username"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3F463A] mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md focus:border-[#6B7A3A] focus:outline-none"
                      autoComplete="current-password"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loginBusy}
                    className="w-full h-9 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    {loginBusy ? 'Signing in...' : 'Sign In'}
                  </button>
                  <p className="text-[11px] text-[#838A7C] leading-relaxed">
                    Authorized staff accounts (Admin, Analyst, Supervisor) can switch to the
                    isolated Demo Mode simulation from the dashboard after signing in.
                  </p>
                </form>
              ) : (
                <form onSubmit={handleRegister} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-medium text-[#3F463A] mb-1">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g. Hamza Tariq"
                      className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md"
                      required
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#3F463A] mb-1">
                        Username
                      </label>
                      <input
                        type="text"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="hamza.tariq"
                        className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#3F463A] mb-1">
                        Email Address
                      </label>
                      <input
                        type="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="hamza@example.com"
                        className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#3F463A] mb-1">
                      Password
                    </label>
                    <input
                      type="password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full h-9 px-3 text-xs border border-[#D3D6CD] rounded-md"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={regBusy}
                    className="w-full h-9 bg-[#6B7A3A] hover:bg-[#596630] text-white text-xs font-semibold rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    {regBusy ? 'Submitting...' : 'Create Customer Account'}
                  </button>
                  <p className="text-[11px] text-[#838A7C]">
                    New customer accounts remain pending until an Admin activates them.
                  </p>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
