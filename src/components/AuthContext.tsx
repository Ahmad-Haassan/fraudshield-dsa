import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import type { AppMode, AppUser, SimulationState } from '../types';
import { getPermissions } from '../utils/permissions';
import { api, clearApiSession, setApiSession, type AppSnapshot, type SimulationTickResponse } from '../services/api';

const EMPTY_SNAPSHOT: AppSnapshot = {
  mode: 'REAL',
  accounts: [],
  beneficiaries: [],
  transactions: [],
  risks: [],
  alerts: [],
  reversals: [],
  cases: [],
  reports: [],
  reviewRequests: [],
  notifications: [],
  otpChallenges: [],
  users: [],
  auditLogs: [],
  settings: {
    largeAmountThreshold: 100000,
    holdScoreThreshold: 40,
    blockScoreThreshold: 70,
    otpBurstWeight: 30,
    failedOtpWeight: 25,
    newDeviceWeight: 15,
    suspiciousIpWeight: 20,
    largeAmountWeight: 20,
    shortWindowVelocityWeight: 25,
    unusualPatternWeight: 15,
    flaggedBeneficiaryWeight: 30,
    duplicateWeight: 30,
    newBeneficiaryWeight: 10,
  },
  simulation: {
    status: 'IDLE',
    tickCount: 0,
    lastScenario: 'None',
    lastEventAt: null,
  },
};

export interface LiveSimEvent {
  id: string;
  scenarioName: string;
  description: string;
  txnId: string;
  amount: number;
  status: string;
  riskScore: number;
  riskLevel: string;
  timestamp: string;
}

interface AuthContextValue {
  user: AppUser | null;
  token: string;
  mode: AppMode;
  state: AppSnapshot;
  loading: boolean;
  simEvents: LiveSimEvent[];
  canAccessDemoMode: boolean;
  login: (username: string, password: string) => Promise<AppUser>;
  register: (payload: { fullName: string; username: string; email: string; password: string }) => Promise<string>;
  logout: () => Promise<void>;
  refreshState: (targetMode?: AppMode) => Promise<void>;
  switchMode: (targetMode: AppMode) => Promise<void>;
  pushSimEvent: (tick: SimulationTickResponse) => void;
  clearSimEvents: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Security: Bearer token stored in React memory only (never localStorage/sessionStorage)
  const [token, setToken] = useState('');
  const [user, setUser] = useState<AppUser | null>(null);
  const [mode, setMode] = useState<AppMode>('REAL');
  const [state, setState] = useState<AppSnapshot>(EMPTY_SNAPSHOT);
  const [loading, setLoading] = useState(false);
  const [simEvents, setSimEvents] = useState<LiveSimEvent[]>([]);
  const socketRef = useRef<Socket | null>(null);
  const modeRef = useRef<AppMode>('REAL');

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const canAccessDemoMode = getPermissions(user?.role).canAccessDemoMode;

  const pushSimEvent = useCallback((tick: SimulationTickResponse) => {
    const txn = tick.result.transaction;
    if (!txn) return;
    const entry: LiveSimEvent = {
      id: `${txn.id}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      scenarioName: tick.scenarioName,
      description: tick.description,
      txnId: txn.id,
      amount: txn.amount,
      status: txn.status,
      riskScore: txn.riskScore,
      riskLevel: txn.riskLevel,
      timestamp: new Date().toISOString(),
    };
    setSimEvents((prev) => [entry, ...prev].slice(0, 40));
  }, []);

  const clearSimEvents = useCallback(() => {
    setSimEvents([]);
  }, []);

  const refreshState = useCallback(
    async (targetMode?: AppMode) => {
      if (!token) return;
      const active = targetMode ?? modeRef.current;
      setApiSession(token, active);
      const snapshot = await api.getState();
      setState(snapshot);
    },
    [token]
  );

  // Establish authenticated Socket.IO stream scoped to current mode room
  useEffect(() => {
    if (!token || !user) {
      socketRef.current?.disconnect();
      socketRef.current = null;
      return;
    }

    const socket = io(window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      socket.emit('mode:join', modeRef.current);
    });

    const handleRefresh = () => {
      void api
        .getState()
        .then((snap) => setState(snap))
        .catch(() => {});
    };

    socket.on('transaction:updated', handleRefresh);
    socket.on('alert:created', handleRefresh);
    socket.on('notification:created', handleRefresh);
    socket.on('simulation:state', (sim: SimulationState) => {
      setState((prev) => ({ ...prev, simulation: sim }));
      handleRefresh();
    });
    socket.on('simulation:tick', (tick: SimulationTickResponse) => {
      pushSimEvent(tick);
      setState((prev) => ({ ...prev, simulation: tick.simulation }));
      handleRefresh();
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [token, user, pushSimEvent]);

  const login = useCallback(async (username: string, password: string) => {
    setLoading(true);
    try {
      const res = await api.login(username, password);
      setApiSession(res.token, 'REAL');
      setToken(res.token);
      setUser(res.user);
      setMode('REAL');
      modeRef.current = 'REAL';
      setSimEvents([]);
      const snapshot = await api.getState();
      setState(snapshot);
      return res.user;
    } finally {
      setLoading(false);
    }
  }, []);

  const register = useCallback(
    async (payload: { fullName: string; username: string; email: string; password: string }) => {
      const res = await api.register(payload);
      return res.message;
    },
    []
  );

  const logout = useCallback(async () => {
    try {
      if (token) await api.logout();
    } catch {
      // ignore errors during logout
    }
    socketRef.current?.disconnect();
    socketRef.current = null;
    clearApiSession();
    setToken('');
    setUser(null);
    setMode('REAL');
    modeRef.current = 'REAL';
    setState(EMPTY_SNAPSHOT);
    setSimEvents([]);
  }, [token]);

  const switchMode = useCallback(
    async (targetMode: AppMode) => {
      if (!token) return;
      if (targetMode === 'DEMO' && !getPermissions(user?.role).canAccessDemoMode) {
        throw new Error('Demo Mode is restricted to Admin, Analyst, and Supervisor.');
      }
      setLoading(true);
      try {
        setApiSession(token, targetMode);
        const snapshot = await api.getState();
        setMode(targetMode);
        modeRef.current = targetMode;
        setState(snapshot);
        socketRef.current?.emit('mode:join', targetMode);
      } finally {
        setLoading(false);
      }
    },
    [token, user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        mode,
        state,
        loading,
        simEvents,
        canAccessDemoMode,
        login,
        register,
        logout,
        refreshState,
        switchMode,
        pushSimEvent,
        clearSimEvents,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
