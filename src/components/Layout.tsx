import React, { useMemo, useRef, useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  ArrowLeftRight,
  Bell,
  Binary,
  Briefcase,
  ClipboardList,
  FileSearch,
  FileText,
  FlaskConical,
  KeyRound,
  LayoutDashboard,
  LogOut,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { useAuth } from './AuthContext';
import { DemoBadge } from './DemoBadge';
import { useToast } from './Toast';
import { api } from '../services/api';
import { getPermissions } from '../utils/permissions';
import { formatRelativeTime } from '../utils/format';

interface NavItem {
  label: string;
  to: string;
  icon: React.FC<{ className?: string }>;
  visible: boolean;
}

interface LayoutProps {
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({ children }) => {
  const { user, mode, state, canAccessDemoMode, logout, switchMode, refreshState } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const perms = getPermissions(user?.role);
  const isCustomer = user?.role === 'CUSTOMER';

  const [query, setQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const navItems: NavItem[] = useMemo(
    () => [
      { label: 'Dashboard', to: '/', icon: LayoutDashboard, visible: true },
      { label: 'Accounts', to: '/accounts', icon: Wallet, visible: !perms.isReadOnly || user?.role === 'AUDITOR' },
      { label: 'Transactions', to: '/transactions', icon: ArrowLeftRight, visible: true },
      { label: 'Beneficiaries', to: '/beneficiaries', icon: UserCheck, visible: isCustomer },
      { label: 'Fraud Detection', to: '/fraud-detection', icon: ShieldAlert, visible: !isCustomer },
      { label: 'OTP Verification', to: '/otp-verification', icon: KeyRound, visible: isCustomer || mode === 'DEMO' },
      { label: 'Review Requests', to: '/review-requests', icon: FileSearch, visible: true },
      { label: 'Investigation Reports', to: '/reports', icon: FileText, visible: !isCustomer },
      { label: 'Investigation Cases', to: '/cases', icon: Briefcase, visible: !isCustomer },
      { label: 'Reversals', to: '/reversals', icon: RotateCcw, visible: !isCustomer },
      {
        label: 'Demo Simulation',
        to: '/simulation',
        icon: Activity,
        visible: canAccessDemoMode && mode === 'DEMO',
      },
      { label: 'DSA Engine', to: '/dsa', icon: Binary, visible: perms.canViewDsa },
      { label: 'Audit Logs', to: '/audit-logs', icon: ClipboardList, visible: perms.canViewAuditLogs },
      { label: 'User Management', to: '/users', icon: Users, visible: perms.canManageUsers },
      { label: 'Settings', to: '/settings', icon: Settings, visible: true },
    ],
    [perms, user?.role, isCustomer, canAccessDemoMode, mode]
  );

  const unreadCount = useMemo(
    () => state.notifications.filter((n) => !n.read).length,
    [state.notifications]
  );

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    if (trimmed.toUpperCase().startsWith('FS')) {
      navigate(`/accounts?q=${encodeURIComponent(trimmed)}`);
    } else if (trimmed.toUpperCase().startsWith('TXN')) {
      navigate(`/transactions?q=${encodeURIComponent(trimmed)}`);
    } else {
      navigate(`/transactions?q=${encodeURIComponent(trimmed)}`);
    }
  };

  const handleToggleMode = async () => {
    const next = mode === 'REAL' ? 'DEMO' : 'REAL';
    try {
      await switchMode(next);
      showToast(
        next === 'DEMO'
          ? 'Switched to Demo Mode. Sample records are isolated from Real Mode.'
          : 'Returned to Real Mode.',
        'info'
      );
      if (next === 'DEMO') navigate('/simulation');
      else navigate('/');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markNotificationsRead();
      await refreshState();
      showToast('Notifications marked as read.', 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <div className="min-h-screen flex bg-[#F4F5F2] text-[#1F241D]">
      {/* Fixed white sidebar */}
      <aside className="w-[240px] shrink-0 bg-white border-r border-[#E4E6E0] flex flex-col sticky top-0 h-screen">
        <div className="h-14 px-4 flex items-center gap-2.5 border-b border-[#E4E6E0] shrink-0">
          <div className="w-7 h-7 rounded-md bg-[#6B7A3A] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0 leading-tight">
            <div className="text-[14px] font-semibold tracking-tight text-[#1F241D] truncate">
              FraudShield
            </div>
            <div className="text-[10px] text-[#838A7C] truncate">Banking Fraud Control</div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-0.5">
          {navItems
            .filter((item) => item.visible)
            .map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-center gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
                      isActive
                        ? 'bg-[#EEF2E4] text-[#465126] border border-[#D7DFC3]'
                        : 'text-[#4F564A] hover:bg-[#F4F5F2] hover:text-[#1F241D] border border-transparent'
                    }`
                  }
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </NavLink>
              );
            })}
        </nav>

        <div className="p-3 border-t border-[#E4E6E0] bg-[#FAFBF9] flex items-center justify-between gap-2">
          <DemoBadge />
          <span className="text-[11px] text-[#5F6659] font-medium truncate">{user?.role}</span>
        </div>
      </aside>

      {/* Main area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 bg-white border-b border-[#E4E6E0] px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <form onSubmit={handleGlobalSearch} className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#838A7C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search account (FS...) or transaction (TXN...)..."
              className="w-full h-8 pl-8 pr-3 text-xs bg-[#F7F8F5] border border-[#E4E6E0] rounded-md text-[#1F241D] placeholder:text-[#838A7C] focus:bg-white focus:border-[#6B7A3A] focus:outline-none"
            />
          </form>

          <div className="flex items-center gap-2.5 shrink-0">
            {canAccessDemoMode && (
              <button
                type="button"
                onClick={handleToggleMode}
                className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  mode === 'DEMO'
                    ? 'bg-[#FBF3E4] border-[#EAD4AE] text-[#8C5B15] hover:bg-[#F5E7CC]'
                    : 'bg-[#EEF2E4] border-[#D5DDBF] text-[#465126] hover:bg-[#E2E9D1]'
                }`}
              >
                <FlaskConical className="w-3.5 h-3.5" />
                {mode === 'DEMO' ? 'Exit Demo Mode' : 'Demo Mode'}
              </button>
            )}

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((o) => !o)}
                aria-label="Notifications"
                className="relative h-8 w-8 rounded-md border border-[#E4E6E0] bg-white hover:bg-[#F4F5F2] flex items-center justify-center text-[#4F564A] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#993636] text-white text-[10px] font-semibold flex items-center justify-center tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white border border-[#E4E6E0] rounded-lg shadow-lg z-40 overflow-hidden">
                  <div className="px-3.5 py-2.5 border-b border-[#E4E6E0] bg-[#FAFBF9] flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#1F241D]">Notifications</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] font-medium text-[#596630] hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#EFF0EC]">
                    {state.notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[#838A7C]">
                        No notifications yet.
                      </div>
                    ) : (
                      state.notifications.slice(0, 12).map((n) => (
                        <div
                          key={n.id}
                          className={`px-3.5 py-2.5 text-xs ${n.read ? 'bg-white' : 'bg-[#F8FAF3]'}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1F241D] truncate">{n.title}</span>
                            <span className="text-[10px] text-[#838A7C] shrink-0">
                              {formatRelativeTime(n.createdAt)}
                            </span>
                          </div>
                          <p className="text-[#5F6659] mt-0.5 leading-snug">{n.message}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="h-5 w-px bg-[#E4E6E0]" />

            <div className="text-right leading-tight hidden sm:block">
              <div className="text-xs font-semibold text-[#1F241D]">{user?.fullName}</div>
              <div className="text-[10px] text-[#838A7C]">{user?.role}</div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-md border border-[#E4E6E0] bg-white hover:bg-[#FAEDED] hover:border-[#E8CBCB] hover:text-[#8F2F2F] text-xs font-medium text-[#4F564A] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Logout</span>
            </button>
          </div>
        </header>

        {mode === 'DEMO' && (
          <div className="bg-[#FBF3E4] border-b border-[#EAD4AE] px-6 py-2 flex items-center justify-between gap-3 text-xs text-[#7D5014]">
            <span>
              <strong>Demo Mode Active:</strong> Simulated customers, sample balances, and synthetic
              OTP scenarios. Nothing here affects Real Mode data.
            </span>
            <button
              type="button"
              onClick={() => navigate('/simulation')}
              className="font-semibold underline whitespace-nowrap cursor-pointer"
            >
              Open Simulation
            </button>
          </div>
        )}

        <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
};
