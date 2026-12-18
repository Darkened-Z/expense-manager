'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from '@/components/layout/Sidebar';
import { Header } from '@/components/layout/Header';
import { MetricsBar } from '@/components/dashboard/MetricsBar';
import { FinancialGraphs } from '@/components/dashboard/FinancialGraphs';
import { TransactionOverviewChart } from '@/components/dashboard/TransactionOverviewChart';
import { DailyPulseCard } from '@/components/dashboard/DailyPulseCard';
import { BudgetAlertsBanner } from '@/components/dashboard/BudgetAlertsBanner';
import { TransactionsLedger } from '@/components/transactions/TransactionsLedger';
import { FreelanceRemindersView } from '@/components/freelance/FreelanceRemindersView';
import { SavingsView } from '@/components/views/SavingsView';
import { LoansView } from '@/components/views/LoansView';
import { PeopleView } from '@/components/views/PeopleView';
import { WalletsView } from '@/components/views/WalletsView';
import { CategoriesView } from '@/components/views/CategoriesView';
import { InsightsView } from '@/components/views/InsightsView';
import { SettingsView } from '@/components/views/SettingsView';
import { PasscodeLockModal } from '@/components/auth/PasscodeLockModal';
import { AuthScreen } from '@/components/auth/AuthScreen';
import { AddTransactionModal } from '@/components/modals/AddTransactionModal';
import { AddReminderModal } from '@/components/modals/AddReminderModal';
import { AddLoanModal } from '@/components/modals/AddLoanModal';
import { TransferModal } from '@/components/modals/TransferModal';
import { MobileSpeedDialFAB } from '@/components/layout/MobileSpeedDialFAB';
import { StorageService } from '@/lib/storage';
import { NotificationService } from '@/lib/notifications';
import { PwaInstallPrompt } from '@/components/pwa/PwaInstallPrompt';
import { PageSectionHeader } from '@/components/ui/PageSectionHeader';
import { Plus } from 'lucide-react';
import {
  AuthSession,
  getStoredAuthSession,
  saveAuthSession,
  clearAuthSession,
} from '@/lib/auth';
import { getSupabaseConfig } from '@/lib/supabase';
import { mergeSnapshots, snapshotHasData } from '@/lib/sync-merge';
import { Transaction, PaymentReminder, Category, Wallet, AppSettings, TransactionType, SavingsGoal, ReminderType, SimpleSaving, LoanRecord, LoanDirection, Person } from '@/types';
import {
  isSupabaseConfigured,
  pushToSupabase,
  pullFromSupabase,
  subscribeToSupabaseUpdates,
  saveSupabaseConfig,
  isLocalDatabaseMode,
  setLocalDatabaseMode,
} from '@/lib/supabase';

export default function Home() {
  const [mounted, setMounted] = useState(false);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [reminders, setReminders] = useState<PaymentReminder[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [wallets, setWallets] = useState<Wallet[]>([]);
  const [savingsGoals, setSavingsGoals] = useState<SavingsGoal[]>([]);
  const [simpleSavings, setSimpleSavings] = useState<SimpleSaving[]>([]);
  const [loans, setLoans] = useState<LoanRecord[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  // App UI state
  const [currentTab, setCurrentTab] = useState<string>('dashboard');
  const [selectedWalletId, setSelectedWalletId] = useState<string>('all');
  const [dateRange, setDateRange] = useState<string>('as_of_today');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState<boolean>(false);

  // Cloud Sync state
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'synced' | 'syncing' | 'offline' | 'unconfigured' | 'error'>('unconfigured');
  const isInitialMount = useRef(true);
  const isImportingRef = useRef(false);
  const isResettingRef = useRef(false);
  const mainScrollRef = useRef<HTMLDivElement>(null);

  // Account Auth + Lock & Security
  const [authUser, setAuthUser] = useState<AuthSession | null>(null);
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const justLoggedInRef = useRef(false);
  const [isLocked, setIsLocked] = useState<boolean>(true);
  const [showPasscodeSetup, setShowPasscodeSetup] = useState<boolean>(false);
  const [isSyncingDirectLink, setIsSyncingDirectLink] = useState<boolean>(() => {
    if (typeof window !== 'undefined') {
      const p = new URLSearchParams(window.location.search);
      return Boolean(p.get('supabase_url') && p.get('supabase_key'));
    }
    return false;
  });

  // Modals
  const [addTxModalType, setAddTxModalType] = useState<TransactionType | null>(null);
  const [showTransferModal, setShowTransferModal] = useState<boolean>(false);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [showAddReminderModal, setShowAddReminderModal] = useState<boolean>(false);
  const [addReminderType, setAddReminderType] = useState<ReminderType>('receivable');
  const [editingReminder, setEditingReminder] = useState<PaymentReminder | null>(null);
  const [preselectedCollectId, setPreselectedCollectId] = useState<string | null>(null);
  const [showAddLoanModal, setShowAddLoanModal] = useState<boolean>(false);
  const [addLoanDirection, setAddLoanDirection] = useState<LoanDirection>('taken');
  const [editingLoan, setEditingLoan] = useState<LoanRecord | null>(null);
  const [preselectedPerson, setPreselectedPerson] = useState<Person | null>(null);
  const [preselectedLoanPayId, setPreselectedLoanPayId] = useState<string | null>(null);

  // Helper function to push local data to both server /api/sync and Supabase
  const pushAllSync = async (snapshot: any, vaultOverride?: string) => {
    if (isLocalDatabaseMode()) return;
    const vaultId = vaultOverride || authUser?.vaultId || getSupabaseConfig().vaultId;
    try {
      await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultId, data: snapshot }),
      });
    } catch {}
    if (isSupabaseConfigured()) {
      try {
        await pushToSupabase(snapshot);
      } catch {}
    }
  };

  const reloadAllFromStorage = () => {
    StorageService.syncPeopleFromRecords();
    setTransactions(StorageService.getTransactions());
    setReminders(StorageService.getReminders());
    setCategories(StorageService.getCategories());
    setWallets(StorageService.getWallets());
    setSavingsGoals(StorageService.getSavingsGoals());
    setSimpleSavings(StorageService.getSimpleSavings());
    setLoans(StorageService.getLoans());
    setPeople(StorageService.getPeople());
    const freshSettings = StorageService.getSettings();
    setSettings(freshSettings);
    if (freshSettings.isLockEnabled && freshSettings.passcodeHash) {
      if (StorageService.isSessionLocked()) {
        setIsLocked(true);
      } else {
        setIsLocked(false);
      }
    } else {
      setIsLocked(false);
    }
  };

  // Load state on mount & initialize Supabase Auto-Sync
  useEffect(() => {
    const initApp = async () => {
      // Check if standalone local mode or mobile setup URL parameters exist
      if (typeof window !== 'undefined') {
        const urlParams = new URLSearchParams(window.location.search);
        const modeParam = urlParams.get('mode');
        const standaloneParam = urlParams.get('standalone');
        const localParam = urlParams.get('local');

        // Standalone Local Mode for friends or phone-only databases
        if (modeParam === 'local' || standaloneParam === 'true' || localParam === 'true') {
          setLocalDatabaseMode(true);
          window.history.replaceState({}, document.title, window.location.pathname);
          const localSession = getStoredAuthSession() || { username: 'local', vaultId: 'local', rememberMe: true };
          saveAuthSession(localSession);
          setAuthUser(localSession);
          StorageService.syncFutureCollectedDates();
          reloadAllFromStorage();
          setIsLocked(false);
          setAuthChecked(true);
          setMounted(true);
          setCloudSyncStatus('offline');
          return;
        }

        const urlParam = urlParams.get('supabase_url');
        const keyParam = urlParams.get('supabase_key');
        const vaultParam = urlParams.get('vault');

        if (urlParam && keyParam) {
          // Explicitly disable local mode when connecting to a remote cloud vault
          setLocalDatabaseMode(false);
          const resolvedVault = vaultParam ? decodeURIComponent(vaultParam) : 'main';

          // Immediately enforce locked state for direct sync links
          StorageService.setSessionLocked(true);
          setIsLocked(true);

          saveSupabaseConfig({
            url: decodeURIComponent(urlParam),
            anonKey: decodeURIComponent(keyParam),
            vaultId: resolvedVault,
          });

          const linkSession = getStoredAuthSession() || {
            username: resolvedVault,
            vaultId: resolvedVault,
            rememberMe: true,
          };
          saveAuthSession(linkSession);
          setAuthUser(linkSession);

          // Clean query parameters from address bar so URL remains clean
          window.history.replaceState({}, document.title, window.location.pathname);

          // Fetch cloud snapshot immediately
          try {
            const supRes = await pullFromSupabase();
            if (supRes?.success && supRes.data) {
              StorageService.importFullSnapshot(supRes.data);
            }
          } catch (err) {
            console.warn('Direct sync pull error:', err);
          }

          try {
            const sRes = await fetch(`/api/sync?vaultId=${encodeURIComponent(resolvedVault)}`).then((r) => r.json());
            if (sRes?.success && sRes.data) {
              const snap = StorageService.getFullSnapshot();
              if ((snap.transactions?.length || 0) === 0 && (snap.reminders?.length || 0) === 0) {
                StorageService.importFullSnapshot(sRes.data);
              }
            }
          } catch {}

          StorageService.syncFutureCollectedDates();
          reloadAllFromStorage();

          const freshSets = StorageService.getSettings();
          if (freshSets.isLockEnabled && freshSets.passcodeHash) {
            StorageService.setSessionLocked(true);
            setIsLocked(true);
          } else {
            setIsLocked(false);
          }

          setIsSyncingDirectLink(false);
          setAuthChecked(true);
          setMounted(true);
          return;
        }
      }

      const savedAuth = getStoredAuthSession();
      if (savedAuth) {
        saveSupabaseConfig({ vaultId: savedAuth.vaultId });
        setAuthUser(savedAuth);
      }

      StorageService.syncFutureCollectedDates();
      reloadAllFromStorage();
      const locked = StorageService.isSessionLocked();
      setIsLocked(locked);
      setAuthChecked(true);
      setMounted(true);

      const currentSets = StorageService.getSettings();
      if (currentSets.enableBrowserNotifications && savedAuth) {
        NotificationService.checkDueInvoicesAndNotify(StorageService.getReminders());
      }
    };

    initApp();
  }, []);

  // Account-scoped cloud & local server sync + realtime listener
  useEffect(() => {
    if (!authUser) return;

    const ensureConfig = async () => {
      if (!isLocalDatabaseMode() && !isSupabaseConfigured()) {
        try {
          const cfg = await fetch('/api/sync/config').then((r) => r.json());
          if (cfg?.url && cfg?.anonKey) {
            saveSupabaseConfig({ url: cfg.url, anonKey: cfg.anonKey, vaultId: authUser.vaultId });
          }
        } catch {}
      } else if (!isLocalDatabaseMode()) {
        saveSupabaseConfig({ vaultId: authUser.vaultId });
      }
    };

    // Two-way synchronization engine scoped strictly to authUser.vaultId
    const syncWithCloudAndServer = async () => {
      if (isResettingRef.current) return;
      if (isLocalDatabaseMode()) {
        setCloudSyncStatus('offline');
        return;
      }
      await ensureConfig();

      const localSnapshot = StorageService.getFullSnapshot();

      setCloudSyncStatus('syncing');

      // 1. Check local server API first (instant on LAN / mobile)
      let remotePayload: any = null;

      try {
        const sRes = await fetch(`/api/sync?vaultId=${encodeURIComponent(authUser.vaultId)}`).then((r) => r.json());
        if (sRes?.success && sRes.data) {
          remotePayload = sRes.data;
        }
      } catch {}

      // 2. Fall back to Supabase if server API had no data
      if (!remotePayload && isSupabaseConfigured()) {
        try {
          const supRes = await pullFromSupabase();
          if (supRes?.success && supRes.data) {
            remotePayload = supRes.data;
          }
        } catch {}
      }

      if (!remotePayload) {
        // Nothing stored for this vault yet: seed it only if there is something to seed.
        if (snapshotHasData(localSnapshot)) {
          await pushAllSync(localSnapshot, authUser.vaultId);
        }
        justLoggedInRef.current = false;
        setCloudSyncStatus('synced');
        return;
      }

      // Merge record by record. A newer snapshot no longer wipes out the other
      // device's records, which is what used to lose additions made on one machine.
      const { merged, localChanged, remoteChanged } = mergeSnapshots(localSnapshot, remotePayload);

      if (localChanged) {
        isImportingRef.current = true;
        StorageService.importFullSnapshot(merged);
        reloadAllFromStorage();

        const mergedSettings = StorageService.getSettings();
        if (mergedSettings.isLockEnabled && mergedSettings.passcodeHash) {
          if (justLoggedInRef.current) {
            StorageService.setSessionLocked(false, mergedSettings.passcodeHash);
            setIsLocked(false);
          } else if (StorageService.isSessionLocked()) {
            setIsLocked(true);
          }
        }
      }

      justLoggedInRef.current = false;

      if (remoteChanged) {
        await pushAllSync(merged, authUser.vaultId);
      }

      setCloudSyncStatus('synced');
    };

    // Run sync when account becomes active
    syncWithCloudAndServer();

    // Supabase Realtime subscription
    let unsubscribeSync: (() => void) | null = null;
    if (isSupabaseConfigured()) {
      unsubscribeSync = subscribeToSupabaseUpdates((cloudPayload) => {
        if (isResettingRef.current) return;
        const localSnapshot = StorageService.getFullSnapshot();
        const { merged, localChanged, remoteChanged } = mergeSnapshots(localSnapshot, cloudPayload as any);

        if (localChanged) {
          isImportingRef.current = true;
          StorageService.importFullSnapshot(merged);
          reloadAllFromStorage();
          const currentSets = StorageService.getSettings();
          if (currentSets.isLockEnabled && currentSets.passcodeHash && StorageService.isSessionLocked()) {
            setIsLocked(true);
          }
        }

        if (remoteChanged) {
          pushAllSync(merged, authUser.vaultId);
        }

        setCloudSyncStatus('synced');
      });
    }

    // Refresh on tab focus or mobile app visibility change
    const handleRefresh = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      syncWithCloudAndServer();
    };

    window.addEventListener('focus', handleRefresh);
    document.addEventListener('visibilitychange', handleRefresh);

    // Periodic pull every 15 seconds so mobile devices on LAN stay 100% updated automatically
    const intervalTimer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      syncWithCloudAndServer();
    }, 15000);

    return () => {
      if (unsubscribeSync) unsubscribeSync();
      clearInterval(intervalTimer);
      window.removeEventListener('focus', handleRefresh);
      document.removeEventListener('visibilitychange', handleRefresh);
    };
  }, [authUser?.vaultId]);

  // User activity tracker and auto-lock check
  useEffect(() => {
    const handleActivity = () => {
      StorageService.recordUserActivity();
    };

    window.addEventListener('mousemove', handleActivity);
    window.addEventListener('keydown', handleActivity);
    window.addEventListener('click', handleActivity);
    window.addEventListener('touchstart', handleActivity);
    window.addEventListener('scroll', handleActivity);

    // Initial activity timestamp
    StorageService.recordUserActivity();

    // Check auto-lock periodically every 5 seconds
    const lockCheckInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const s = StorageService.getSettings();
      if (s.isLockEnabled && s.passcodeHash && StorageService.isSessionLocked()) {
        setIsLocked(true);
      }
    }, 5000);

    // Re-check timed inactivity lock when returning to the tab
    const handleVisibilityChange = () => {
      if (document.visibilityState !== 'visible') return;
      const s = StorageService.getSettings();
      if (!s.isLockEnabled || !s.passcodeHash) return;
      if (StorageService.isSessionLocked()) {
        setIsLocked(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleVisibilityChange);

    return () => {
      window.removeEventListener('mousemove', handleActivity);
      window.removeEventListener('keydown', handleActivity);
      window.removeEventListener('click', handleActivity);
      window.removeEventListener('touchstart', handleActivity);
      window.removeEventListener('scroll', handleActivity);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleVisibilityChange);
      clearInterval(lockCheckInterval);
    };
  }, []);

  // Automated background push on any modification (debounced 1000ms)
  useEffect(() => {
    if (!authUser) return;
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    if (isImportingRef.current) {
      isImportingRef.current = false;
      return;
    }
    if (isLocalDatabaseMode()) {
      setCloudSyncStatus('offline');
      return;
    }

    setCloudSyncStatus('syncing');
    const timer = setTimeout(async () => {
      const snap = StorageService.getFullSnapshot();
      try {
        await fetch('/api/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ vaultId: authUser.vaultId, data: snap }),
        });
      } catch {}

      if (isSupabaseConfigured()) {
        const res = await pushToSupabase(snap);
        setCloudSyncStatus(res.success ? 'synced' : 'error');
      } else {
        setCloudSyncStatus('synced');
      }
    }, 1000);

    return () => clearTimeout(timer);
  }, [transactions, reminders, categories, wallets, savingsGoals, simpleSavings, loans, people, settings, authUser]);

  const playChime = () => {
    if (!settings?.enableAudioChime || typeof window === 'undefined') return;
    try {
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15);

      gain.gain.setValueAtTime(0.1, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.5);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.5);
    } catch {
      // AudioContext fallback
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder="Quick search..."]') as HTMLInputElement;
        if (searchInput) searchInput.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Reset main pane scroll to top whenever changing sidebar tabs
  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [currentTab]);

  if (isSyncingDirectLink) {
    return (
      <div className="min-h-screen bg-[#090a0d] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-4 text-center max-w-sm">
          <div className="w-10 h-10 rounded-none border-2 border-emerald-800 border-t-emerald-400 animate-spin" />
          <div>
            <div className="text-sm font-semibold text-white">Connecting Secure Vault...</div>
            <div className="text-xs text-zinc-400 mt-1">Retrieving encrypted settings & records</div>
          </div>
        </div>
      </div>
    );
  }

  const handleAuthSuccess = async ({
    mode,
    username,
    vaultId,
    rememberMe,
    carryOverLocalData,
  }: {
    mode: 'login' | 'register';
    username: string;
    vaultId: string;
    rememberMe: boolean;
    carryOverLocalData: boolean;
  }) => {
    saveAuthSession({ username, vaultId, rememberMe });

    // Configure isolated database vault & ensure Supabase connection is active for this account
    try {
      const cfg = await fetch('/api/sync/config').then((r) => r.json());
      if (cfg?.url && cfg?.anonKey) {
        setLocalDatabaseMode(false);
        saveSupabaseConfig({ url: cfg.url, anonKey: cfg.anonKey, vaultId });
      } else {
        saveSupabaseConfig({ vaultId });
      }
    } catch {
      saveSupabaseConfig({ vaultId });
    }

    if (mode === 'register') {
      if (!carryOverLocalData) {
        StorageService.clearWorkspaceForAccountSwitch();
      }
      const currentSets = StorageService.getSettings();
      if (!currentSets.userName || currentSets.userName === 'User') {
        StorageService.saveSettings({ ...currentSets, userName: username });
      } else {
        StorageService.markLocalUpdate();
      }
    } else {
      StorageService.clearWorkspaceForAccountSwitch();
    }

    isImportingRef.current = true;
    reloadAllFromStorage();
    const freshSets = StorageService.getSettings();
    StorageService.setSessionLocked(false, freshSets.passcodeHash || undefined);
    setIsLocked(false);
    justLoggedInRef.current = true;
    setAuthUser({ username, vaultId, rememberMe });

    if (mode === 'register') {
      await pushAllSync(StorageService.getFullSnapshot(), vaultId);
    }
  };

  const handleLogout = async () => {
    if (authUser && !isLocalDatabaseMode()) {
      await pushAllSync(StorageService.getFullSnapshot(), authUser.vaultId);
    }
    clearAuthSession();
    StorageService.clearWorkspaceForAccountSwitch();
    isImportingRef.current = true;
    reloadAllFromStorage();
    setIsLocked(false);
    setAuthUser(null);
  };

  if (!mounted || !authChecked || !settings) {
    return (
      <div className="min-h-screen bg-[#090a0d] flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-none border-2 border-zinc-700 border-t-zinc-200 animate-spin" />
          <span className="text-xs text-zinc-400 font-mono">Loading Expense Manager...</span>
        </div>
      </div>
    );
  }

  if (!authUser) {
    return (
      <AuthScreen
        hasLegacyLocalData={StorageService.hasAnyLocalData()}
        onAuthSuccess={handleAuthSuccess}
      />
    );
  }

  const handleUnlockSuccess = () => {
    setIsLocked(false);
    StorageService.setSessionLocked(false, settings?.passcodeHash || undefined);
  };

  if (isLocked && settings.isLockEnabled && settings.passcodeHash) {
    return (
      <div className="min-h-screen bg-[#090a0d] flex items-center justify-center p-4">
        <PasscodeLockModal
          isOpen={true}
          savedHash={settings.passcodeHash}
          enableBiometrics={settings.enableBiometrics}
          biometricCredentialId={settings.biometricCredentialId}
          username={authUser.username}
          onSuccess={handleUnlockSuccess}
          onSwitchAccount={handleLogout}
        />
      </div>
    );
  }

  const handleSetPasscodeSuccess = async (newHash?: string) => {
    if (newHash) {
      const updated = {
        ...settings,
        passcodeHash: newHash,
        isLockEnabled: true,
      };
      StorageService.saveSettings(updated);
      setSettings(updated);
      StorageService.setSessionLocked(false, newHash);
      setIsLocked(false);
      const snap = StorageService.getFullSnapshot();
      await pushAllSync(snap);
    }
    setShowPasscodeSetup(false);
  };

  const handleAddTransaction = (txData: any) => {
    StorageService.addTransaction(txData);

    if (txData.createReminder) {
      // Calculate next due date (1 month ahead on the same day)
      const parts = (txData.date || new Date().toISOString().split('T')[0]).split('-');
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      const d = parseInt(parts[2], 10);

      const nextDate = new Date(y, m + 1, d);
      const nextYear = nextDate.getFullYear();
      const nextMonth = String(nextDate.getMonth() + 1).padStart(2, '0');
      const nextDay = String(nextDate.getDate()).padStart(2, '0');
      const nextDueStr = `${nextYear}-${nextMonth}-${nextDay}`;

      StorageService.addReminder({
        type: txData.type === 'expense' ? 'payable' : 'receivable',
        personId: txData.personId,
        clientName: txData.clientOrPayer || txData.title,
        projectTitle: txData.title,
        amount: txData.amount,
        currency: 'PKR',
        token: txData.token || 'PKR',
        categoryId: txData.categoryId,
        frequency: 'monthly',
        invoiceDate: txData.date,
        dueDate: nextDueStr,
        reminderDate: nextDueStr,
        notes: txData.notes,
      });
      setReminders(StorageService.getReminders());
    }

    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
  };

  const handleDeleteTransaction = (id: string) => {
    StorageService.deleteTransaction(id);
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
  };

  const handleUpdateTransaction = (id: string, updates: Partial<Transaction>) => {
    StorageService.updateTransaction(id, updates);
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
  };

  const handleTransfer = (data: {
    fromWalletId: string;
    toWalletId: string;
    amount: number;
    date: string;
    time?: string;
    notes?: string;
  }) => {
    StorageService.addTransfer(data);
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
    playChime();
  };

  const handleAddReminder = (remData: any) => {
    StorageService.addReminder(remData);
    setReminders(StorageService.getReminders());
    setCategories(StorageService.getCategories());
  };

  const handleUpdateReminder = (id: string, updates: Partial<PaymentReminder>) => {
    StorageService.updateReminder(id, updates);
    setReminders(StorageService.getReminders());
    setCategories(StorageService.getCategories());
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
  };

  const handleCollectReminder = (
    reminderId: string,
    walletId?: string,
    overrideAmounts?: {
      amountPKR: number;
      variableAmountPKR?: number;
      originalAmount?: number;
      originalVariableAmount?: number;
    }
  ) => {
    const targetWallet = walletId || wallets[0]?.id || 'wal-bank';
    StorageService.collectPayment(reminderId, targetWallet, overrideAmounts);
    setReminders(StorageService.getReminders());
    setCategories(StorageService.getCategories());
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
    playChime();
  };

  const handleDeleteReminder = (id: string) => {
    StorageService.deleteReminder(id);
    setReminders(StorageService.getReminders());
    setCategories(StorageService.getCategories());
  };

  const handleAddCategory = (catData: any): Category => {
    const newCat = StorageService.addCategory(catData);
    setCategories(StorageService.getCategories());
    return newCat;
  };

  const handleUpdateCategory = (id: string, updates: Partial<Category>) => {
    StorageService.updateCategory(id, updates);
    setCategories(StorageService.getCategories());
  };

  const handleDeleteCategory = (id: string) => {
    StorageService.deleteCategory(id);
    setCategories(StorageService.getCategories());
  };

  const handleAddWallet = (walletData: any) => {
    const newWallet: Wallet = {
      ...walletData,
      id: 'wal-' + Date.now(),
    };
    const updated = [...wallets, newWallet];
    StorageService.saveWallets(updated);
    setWallets(updated);
  };

  const handleUpdateWallet = (id: string, updates: Partial<Wallet>) => {
    StorageService.updateWallet(id, updates);
    setWallets(StorageService.getWallets());
  };

  const handleDeleteWallet = (id: string) => {
    const res = StorageService.deleteWallet(id);
    if (res.success) {
      setWallets(StorageService.getWallets());
      if (selectedWalletId === id) {
        setSelectedWalletId('all');
      }
    }
    return res;
  };

  const handleAddSavingsGoal = (goalData: any) => {
    StorageService.addSavingsGoal(goalData);
    setSavingsGoals(StorageService.getSavingsGoals());
  };

  const handleUpdateSavingsGoal = (id: string, updates: Partial<SavingsGoal>) => {
    StorageService.updateSavingsGoal(id, updates);
    setSavingsGoals(StorageService.getSavingsGoals());
  };

  const handleDeleteSavingsGoal = (id: string) => {
    StorageService.deleteSavingsGoal(id);
    setSavingsGoals(StorageService.getSavingsGoals());
  };

  const handleDepositToGoal = (goalId: string, amount: number, walletId: string) => {
    StorageService.depositToGoal(goalId, amount, walletId);
    setSavingsGoals(StorageService.getSavingsGoals());
    setWallets(StorageService.getWallets());
  };

  const handleAddSimpleSaving = (savingData: any) => {
    StorageService.addSimpleSaving(savingData);
    setSimpleSavings(StorageService.getSimpleSavings());
    setWallets(StorageService.getWallets());
  };

  const handleDeleteSimpleSaving = (id: string) => {
    StorageService.deleteSimpleSaving(id);
    setSimpleSavings(StorageService.getSimpleSavings());
  };

  const handleAddLoan = (loanData: Parameters<typeof StorageService.addLoan>[0]) => {
    StorageService.addLoan(loanData);
    setLoans(StorageService.getLoans());
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
    playChime();
  };

  const handleUpdateLoan = (id: string, updates: Partial<LoanRecord>) => {
    StorageService.updateLoan(id, updates);
    setLoans(StorageService.getLoans());
  };

  const handleDeleteLoan = (id: string) => {
    StorageService.deleteLoan(id);
    setLoans(StorageService.getLoans());
  };

  const handleRecordLoanPayment = (
    loanId: string,
    payment: Parameters<typeof StorageService.recordLoanPayment>[1]
  ) => {
    StorageService.recordLoanPayment(loanId, payment);
    setLoans(StorageService.getLoans());
    setTransactions(StorageService.getTransactions());
    setWallets(StorageService.getWallets());
    playChime();
  };

  const handleAddPerson = (personData: Omit<Person, 'id' | 'createdAt'>): Person => {
    const created = StorageService.addPerson(personData);
    setPeople(StorageService.getPeople());
    return created;
  };

  const handleUpdatePerson = (id: string, updates: Partial<Person>) => {
    StorageService.updatePerson(id, updates);
    setPeople(StorageService.getPeople());
    setReminders(StorageService.getReminders());
    setTransactions(StorageService.getTransactions());
    setLoans(StorageService.getLoans());
  };

  const handleDeletePerson = (id: string) => {
    StorageService.deletePerson(id);
    setPeople(StorageService.getPeople());
    setReminders(StorageService.getReminders());
    setTransactions(StorageService.getTransactions());
    setLoans(StorageService.getLoans());
  };

  const handleMergePeople = (sourceId: string, targetId: string, preferredName?: string) => {
    StorageService.mergePeople(sourceId, targetId, preferredName);
    setPeople(StorageService.getPeople());
    setReminders(StorageService.getReminders());
    setTransactions(StorageService.getTransactions());
    setLoans(StorageService.getLoans());
  };

  const handleLinkTransactions = (txIds: string[], personId: string) => {
    StorageService.linkTransactionsToPerson(txIds, personId);
    setTransactions(StorageService.getTransactions());
  };

  const handleUnlinkTransaction = (txId: string, personId: string) => {
    StorageService.unlinkTransactionFromPerson(txId, personId);
    setTransactions(StorageService.getTransactions());
  };

  const handleUpdateSettings = async (updates: Partial<AppSettings>) => {
    const updated = { ...settings, ...updates };
    StorageService.saveSettings(updated);
    setSettings(updated);
    if (updates.isLockEnabled === false) {
      setIsLocked(false);
      StorageService.setSessionLocked(false);
    } else if (updates.isLockEnabled === true) {
      StorageService.setSessionLocked(false, updated.passcodeHash || undefined);
    }
    const snap = StorageService.getFullSnapshot();
    await pushAllSync(snap);
  };

  const handleExportBackup = () => {
    const jsonStr = StorageService.exportBackup();
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Expense_Manager_Backup_${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportBackup = (jsonStr: string) => {
    try {
      const data = JSON.parse(jsonStr);
      if (data.transactions) StorageService.saveTransactions(data.transactions);
      if (data.reminders) StorageService.saveReminders(data.reminders);
      if (data.categories) StorageService.saveCategories(data.categories);
      if (data.wallets) StorageService.saveWallets(data.wallets);
      if (data.savingsGoals) StorageService.saveSavingsGoals(data.savingsGoals);
      if (data.simpleSavings) StorageService.saveSimpleSavings(data.simpleSavings);
      if (data.loans) StorageService.saveLoans(data.loans);
      if (data.people) StorageService.savePeople(data.people);
      if (data.settings) StorageService.saveSettings(data.settings);

      reloadAllFromStorage();
      alert('Backup restored successfully!');
    } catch {
      alert('Invalid backup JSON file.');
    }
  };

  const handleExportCSV = () => {
    const csvStr = StorageService.exportTransactionsCSV();
    const blob = new Blob([csvStr], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Expense_Transactions_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runResetAndSync = async (resetFn: () => void) => {
    isResettingRef.current = true;
    try {
      resetFn();
      reloadAllFromStorage();
      if (!isLocalDatabaseMode()) {
        setCloudSyncStatus('syncing');
        await pushAllSync(StorageService.getFullSnapshot());
        setCloudSyncStatus('synced');
      }
    } finally {
      isResettingRef.current = false;
    }
  };

  const handleResetAllData = () => runResetAndSync(() => StorageService.resetAllData());

  const handleResetKeepReminders = () => runResetAndSync(() => StorageService.resetKeepReminders());

  const filteredTxs = transactions.filter((t) => {
    if (selectedWalletId !== 'all' && t.walletId !== selectedWalletId) return false;

    if (dateRange === 'all') return true;

    const todayStr = new Date().toISOString().split('T')[0];

    // As of Today: all transactions that have occurred up to and including today
    if (dateRange === 'as_of_today') {
      return t.date <= todayStr;
    }

    // Today Only: transactions that occurred strictly today
    if (dateRange === 'today') {
      return t.date === todayStr;
    }

    const txDate = new Date(t.date + 'T00:00:00');
    if (isNaN(txDate.getTime())) return true;

    const now = new Date();

    if (dateRange === 'this_month') {
      return (
        txDate.getFullYear() === now.getFullYear() &&
        txDate.getMonth() === now.getMonth() &&
        t.date <= todayStr
      );
    }

    if (dateRange === '30d') {
      const past30 = new Date(now);
      past30.setDate(past30.getDate() - 30);
      past30.setHours(0, 0, 0, 0);
      return txDate >= past30 && t.date <= todayStr;
    }

    if (dateRange === '90d') {
      const past90 = new Date(now);
      past90.setDate(past90.getDate() - 90);
      past90.setHours(0, 0, 0, 0);
      return txDate >= past90 && t.date <= todayStr;
    }

    return true;
  });

  const overdueCount = reminders.filter((r) => r.status === 'overdue').length;
  const pendingCount = reminders.filter((r) => r.status === 'due_today').length;

  const overdueReceivablesCount = reminders.filter((r) => r.type !== 'payable' && r.status === 'overdue').length;
  const pendingReceivablesCount = reminders.filter((r) => r.type !== 'payable' && r.status === 'due_today').length;

  const overduePayablesCount = reminders.filter((r) => r.type === 'payable' && r.status === 'overdue').length;
  const pendingPayablesCount = reminders.filter((r) => r.type === 'payable' && r.status === 'due_today').length;

  const activeLoansCount = loans.filter((l) => l.status !== 'settled').length;
  const overdueLoansCount = loans.filter((l) => l.status === 'overdue').length;

  return (
    <div className="flex h-screen h-[100dvh] bg-[#090a0d] text-zinc-100 font-sans w-full max-w-full overflow-hidden">
      {/* Set Passcode Modal */}
      {showPasscodeSetup && (
        <PasscodeLockModal
          isOpen={true}
          isSetupMode={true}
          savedHash={null}
          onSuccess={handleSetPasscodeSuccess}
          onCancel={() => setShowPasscodeSetup(false)}
        />
      )}

      {/* Responsive Sidebar */}
      <Sidebar
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        pendingReceivablesCount={pendingReceivablesCount}
        overdueReceivablesCount={overdueReceivablesCount}
        pendingPayablesCount={pendingPayablesCount}
        overduePayablesCount={overduePayablesCount}
        pendingRemindersCount={pendingReceivablesCount}
        overdueRemindersCount={overdueReceivablesCount}
        activeLoansCount={activeLoansCount}
        overdueLoansCount={overdueLoansCount}
        isLockEnabled={settings.isLockEnabled}
        onLockApp={() => {
          setIsLocked(true);
          StorageService.setSessionLocked(true);
        }}
        accountUsername={authUser.username}
        onLogout={handleLogout}
        userName={settings.userName}
        userEmail={settings.userEmail}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        isMobileOpen={isMobileMenuOpen}
        setIsMobileOpen={setIsMobileMenuOpen}
      />

      {/* Main Content Area */}
      <div ref={mainScrollRef} className="flex-1 flex flex-col min-w-0 h-full overflow-y-auto">
        <Header
          currentTab={currentTab}
          wallets={wallets}
          selectedWalletId={selectedWalletId}
          setSelectedWalletId={setSelectedWalletId}
          dateRange={dateRange}
          setDateRange={setDateRange}
          reminders={reminders}
          currencySymbol={settings.currencySymbol}
          settings={settings}
          cloudSyncStatus={cloudSyncStatus}
          onOpenSyncSettings={() => setCurrentTab('settings')}
          onOpenAddTx={(type) => setAddTxModalType(type)}
          onOpenTransfer={() => setShowTransferModal(true)}
          onOpenAddReminder={() => {
            setAddReminderType(currentTab === 'payables' ? 'payable' : 'receivable');
            setShowAddReminderModal(true);
          }}
          onCollectReminder={(id) => {
            const rem = reminders.find((r) => r.id === id);
            if (rem && (rem.amountType === 'variable' || rem.amountType === 'hybrid')) {
              setPreselectedCollectId(id);
              setCurrentTab(rem.type === 'payable' ? 'payables' : 'receivables');
              return;
            }
            handleCollectReminder(id);
          }}
          onNavigateToReminders={() => setCurrentTab('receivables')}
          onToggleMobileMenu={() => setIsMobileMenuOpen(true)}
        />

        <main className="p-3.5 sm:p-6 lg:p-8 pb-36 md:pb-8 flex-1 space-y-6 max-w-7xl w-full mx-auto min-w-0 overflow-x-hidden">
          {/* PWA Install Banner (PC & Mobile) */}
          <PwaInstallPrompt />

          {/* TAB: DASHBOARD */}
          {currentTab === 'dashboard' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Monthly Budget Overspend Alerts Banner */}
              <BudgetAlertsBanner
                categories={categories}
                transactions={transactions}
                currencySymbol={settings.currencySymbol}
                onNavigateToCategories={() => setCurrentTab('categories')}
              />

              {/* Executive Metrics Bar (No fluff, no stories) */}
              <MetricsBar
                transactions={filteredTxs}
                reminders={reminders}
                wallets={wallets}
                categories={categories}
                currencySymbol={settings.currencySymbol}
                onNavigateTab={setCurrentTab}
              />

              {/* Financial Cashflow Graphs */}
              <FinancialGraphs
                transactions={filteredTxs}
                categories={categories}
                currencySymbol={settings.currencySymbol}
              />

              {/* Mid Section: Overview Bar Chart & Daily Pulse */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2">
                  <TransactionOverviewChart
                    transactions={filteredTxs}
                    currencySymbol={settings.currencySymbol}
                  />
                </div>
                <div className="lg:col-span-1">
                  <DailyPulseCard
                    transactions={filteredTxs}
                    currencySymbol={settings.currencySymbol}
                    onSeeDetails={() => setCurrentTab('transactions')}
                  />
                </div>
              </div>

              {/* Recent Transactions Ledger */}
              <TransactionsLedger
                transactions={filteredTxs}
                categories={categories}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                onEditTransaction={(tx) => {
                  setEditingTransaction(tx);
                  setAddTxModalType(tx.type);
                }}
                onDeleteTransaction={handleDeleteTransaction}
                onExportCSV={handleExportCSV}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
              />
            </div>
          )}

          {/* TAB: TRANSACTIONS */}
          {currentTab === 'transactions' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <PageSectionHeader
                title="Transactions Ledger"
                actions={
                  <button
                    onClick={() => {
                      setEditingTransaction(null);
                      setAddTxModalType('expense');
                    }}
                    className="h-9 px-3.5 bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 font-semibold text-xs rounded-none flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    <span>Add Transaction</span>
                  </button>
                }
              />
              <TransactionsLedger
                transactions={filteredTxs}
                categories={categories}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                hideTitle
                onEditTransaction={(tx) => {
                  setEditingTransaction(tx);
                  setAddTxModalType(tx.type);
                }}
                onDeleteTransaction={handleDeleteTransaction}
                onExportCSV={handleExportCSV}
                searchQuery={searchQuery}
                setSearchQuery={setSearchQuery}
              />
            </div>
          )}

          {/* TAB: CASH RECEIVABLE */}
          {(currentTab === 'receivables' || currentTab === 'reminders') && (
            <div className="animate-in fade-in duration-200">
              <FreelanceRemindersView
                mode="receivables"
                reminders={reminders}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                settings={settings}
                transactions={transactions}
                initialCollectId={preselectedCollectId}
                onClearInitialCollectId={() => setPreselectedCollectId(null)}
                onOpenAddModal={() => {
                  setEditingReminder(null);
                  setAddReminderType('receivable');
                  setShowAddReminderModal(true);
                }}
                onEditReminder={(rem) => {
                  setEditingReminder(rem);
                  setAddReminderType(rem.type || 'receivable');
                  setShowAddReminderModal(true);
                }}
                onCollectReminder={handleCollectReminder}
                onDeleteReminder={handleDeleteReminder}
                onUpdateReminder={handleUpdateReminder}
              />
            </div>
          )}

          {/* TAB: CASH PAYABLE */}
          {currentTab === 'payables' && (
            <div className="animate-in fade-in duration-200">
              <FreelanceRemindersView
                mode="payables"
                reminders={reminders}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                settings={settings}
                transactions={transactions}
                initialCollectId={preselectedCollectId}
                onClearInitialCollectId={() => setPreselectedCollectId(null)}
                onOpenAddModal={() => {
                  setEditingReminder(null);
                  setAddReminderType('payable');
                  setShowAddReminderModal(true);
                }}
                onEditReminder={(rem) => {
                  setEditingReminder(rem);
                  setAddReminderType('payable');
                  setShowAddReminderModal(true);
                }}
                onCollectReminder={handleCollectReminder}
                onDeleteReminder={handleDeleteReminder}
                onUpdateReminder={handleUpdateReminder}
              />
            </div>
          )}

          {/* TAB: LOANS (TAKEN / GIVEN) */}
          {currentTab === 'loans' && (
            <div className="animate-in fade-in duration-200">
              <LoansView
                loans={loans}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                settings={settings}
                initialPaymentLoanId={preselectedLoanPayId}
                onClearInitialPaymentLoanId={() => setPreselectedLoanPayId(null)}
                onOpenAddLoan={(direction) => {
                  setEditingLoan(null);
                  setPreselectedPerson(null);
                  setAddLoanDirection(direction);
                  setShowAddLoanModal(true);
                }}
                onEditLoan={(loan) => {
                  setEditingLoan(loan);
                  setPreselectedPerson(null);
                  setAddLoanDirection(loan.direction);
                  setShowAddLoanModal(true);
                }}
                onDeleteLoan={handleDeleteLoan}
                onRecordPayment={handleRecordLoanPayment}
              />
            </div>
          )}

          {/* TAB: PEOPLE */}
          {currentTab === 'people' && (
            <div className="animate-in fade-in duration-200">
              <PeopleView
                people={people}
                reminders={reminders}
                transactions={transactions}
                loans={loans}
                categories={categories}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                onAddPerson={handleAddPerson}
                onUpdatePerson={handleUpdatePerson}
                onDeletePerson={handleDeletePerson}
                onMergePeople={handleMergePeople}
                onLinkTransactions={handleLinkTransactions}
                onUnlinkTransaction={handleUnlinkTransaction}
                onOpenAddReminder={(remType, person) => {
                  setEditingReminder(null);
                  setPreselectedPerson(person);
                  setAddReminderType(remType);
                  setShowAddReminderModal(true);
                }}
                onEditReminder={(rem) => {
                  setEditingReminder(rem);
                  setPreselectedPerson(null);
                  setAddReminderType(rem.type || 'receivable');
                  setShowAddReminderModal(true);
                }}
                onOpenCollectReminder={(rem) => {
                  setPreselectedCollectId(rem.id);
                  setCurrentTab(rem.type === 'payable' ? 'payables' : 'receivables');
                }}
                onOpenAddTransaction={(txType, person) => {
                  setEditingTransaction(null);
                  setPreselectedPerson(person);
                  setAddTxModalType(txType);
                }}
                onEditTransaction={(tx) => {
                  setEditingTransaction(tx);
                  setPreselectedPerson(null);
                  setAddTxModalType(tx.type);
                }}
                onOpenAddLoan={(dir, person) => {
                  setEditingLoan(null);
                  setPreselectedPerson(person);
                  setAddLoanDirection(dir);
                  setShowAddLoanModal(true);
                }}
                onEditLoan={(loan) => {
                  setEditingLoan(loan);
                  setPreselectedPerson(null);
                  setAddLoanDirection(loan.direction);
                  setShowAddLoanModal(true);
                }}
                onOpenLoanPayment={(loan) => {
                  setPreselectedLoanPayId(loan.id);
                  setCurrentTab('loans');
                }}
              />
            </div>
          )}

          {/* TAB: SAVINGS & GOALS */}
          {currentTab === 'savings' && (
            <div className="animate-in fade-in duration-200">
              <SavingsView
                savingsGoals={savingsGoals}
                simpleSavings={simpleSavings}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
                transactions={transactions}
                onAddSavingsGoal={handleAddSavingsGoal}
                onUpdateSavingsGoal={handleUpdateSavingsGoal}
                onDeleteSavingsGoal={handleDeleteSavingsGoal}
                onDepositToGoal={handleDepositToGoal}
                onAddSimpleSaving={handleAddSimpleSaving}
                onDeleteSimpleSaving={handleDeleteSimpleSaving}
              />
            </div>
          )}

          {/* TAB: WALLETS */}
          {currentTab === 'wallets' && (
            <div className="animate-in fade-in duration-200">
              <WalletsView
                wallets={wallets}
                transactions={transactions}
                currencySymbol={settings.currencySymbol}
                onUpdateWalletBalance={StorageService.updateWalletBalance}
                onAddWallet={handleAddWallet}
                onUpdateWallet={handleUpdateWallet}
                onDeleteWallet={handleDeleteWallet}
                onOpenTransfer={() => setShowTransferModal(true)}
                onEditTransaction={(tx) => {
                  setEditingTransaction(tx);
                  setAddTxModalType(tx.type);
                }}
              />
            </div>
          )}

          {/* TAB: CATEGORIES & SOURCES */}
          {currentTab === 'categories' && (
            <div className="animate-in fade-in duration-200">
              <CategoriesView
                categories={categories}
                transactions={transactions}
                currencySymbol={settings.currencySymbol}
                onAddCategory={handleAddCategory}
                onDeleteCategory={handleDeleteCategory}
                onUpdateCategory={handleUpdateCategory}
                onEditTransaction={(tx) => {
                  setEditingTransaction(tx);
                  setAddTxModalType(tx.type);
                }}
              />
            </div>
          )}

          {/* TAB: INSIGHTS / ANALYTICS */}
          {currentTab === 'insights' && (
            <div className="animate-in fade-in duration-200">
              <InsightsView
                transactions={transactions}
                reminders={reminders}
                categories={categories}
                wallets={wallets}
                currencySymbol={settings.currencySymbol}
              />
            </div>
          )}

          {/* TAB: SETTINGS */}
          {currentTab === 'settings' && (
            <div className="animate-in fade-in duration-200">
              <SettingsView
                settings={settings}
                accountUsername={authUser.username}
                accountVaultId={authUser.vaultId}
                rememberLogin={authUser.rememberMe}
                onToggleRememberLogin={(remember) => {
                  const updated = { ...authUser, rememberMe: remember };
                  saveAuthSession(updated);
                  setAuthUser(updated);
                }}
                onLogout={handleLogout}
                onUpdateSettings={handleUpdateSettings}
                onOpenSetPasscode={() => setShowPasscodeSetup(true)}
                onExportBackup={handleExportBackup}
                onImportBackup={handleImportBackup}
                onExportCSV={handleExportCSV}
                onResetAllData={handleResetAllData}
                onResetKeepReminders={handleResetKeepReminders}
                onSyncComplete={reloadAllFromStorage}
              />
            </div>
          )}
        </main>
      </div>

      {/* Add / Edit Transaction Modal */}
      {addTxModalType && (
        <AddTransactionModal
          isOpen={true}
          initialType={addTxModalType}
          initialPerson={preselectedPerson}
          transactionToEdit={editingTransaction}
          categories={categories}
          wallets={wallets}
          people={people}
          onAddPerson={handleAddPerson}
          currencySymbol={settings.currencySymbol}
          onClose={() => {
            setAddTxModalType(null);
            setEditingTransaction(null);
            setPreselectedPerson(null);
          }}
          onSubmit={handleAddTransaction}
          onUpdate={handleUpdateTransaction}
          onDelete={handleDeleteTransaction}
          onAddCategory={handleAddCategory}
        />
      )}

      {/* Add / Edit Receivable / Reminder Modal */}
      {showAddReminderModal && (
        <AddReminderModal
          isOpen={true}
          initialType={addReminderType}
          initialPerson={preselectedPerson}
          reminderToEdit={editingReminder}
          currencySymbol={settings.currencySymbol}
          categories={categories}
          people={people}
          onAddPerson={handleAddPerson}
          onClose={() => {
            setShowAddReminderModal(false);
            setEditingReminder(null);
            setPreselectedPerson(null);
          }}
          onSubmit={handleAddReminder}
          onUpdate={handleUpdateReminder}
        />
      )}

      {/* Wallet-to-Wallet Transfer Modal */}
      {showTransferModal && (
        <TransferModal
          isOpen={true}
          wallets={wallets}
          currencySymbol={settings.currencySymbol}
          onClose={() => setShowTransferModal(false)}
          onSubmit={handleTransfer}
        />
      )}

      {/* Add / Edit Loan Modal */}
      {showAddLoanModal && (
        <AddLoanModal
          isOpen={true}
          initialDirection={addLoanDirection}
          initialPerson={preselectedPerson}
          loanToEdit={editingLoan}
          wallets={wallets}
          people={people}
          onAddPerson={handleAddPerson}
          currencySymbol={settings.currencySymbol}
          onClose={() => {
            setShowAddLoanModal(false);
            setEditingLoan(null);
            setPreselectedPerson(null);
          }}
          onSubmit={handleAddLoan}
          onUpdate={handleUpdateLoan}
        />
      )}

      {/* Mobile Floating Action Button (FAB) Speed Dial */}
      <MobileSpeedDialFAB
        onAddExpense={() => {
          setEditingTransaction(null);
          setAddTxModalType('expense');
        }}
        onAddIncome={() => {
          setEditingTransaction(null);
          setAddTxModalType('income');
        }}
        onAddDeposit={() => {
          setEditingTransaction(null);
          setAddTxModalType('deposit');
        }}
        onTransfer={() => setShowTransferModal(true)}
        onAddReminder={() => {
          setEditingReminder(null);
          setAddReminderType(currentTab === 'payables' ? 'payable' : 'receivable');
          setShowAddReminderModal(true);
        }}
      />
    </div>
  );
}
