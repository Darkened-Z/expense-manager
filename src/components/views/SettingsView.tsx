'use client';

import React, { useState } from 'react';
import {
  Lock,
  Unlock,
  Shield,
  KeyRound,
  Download,
  Upload,
  RefreshCw,
  Bell,
  Volume2,
  User,
  DollarSign,
  Check,
  AlertTriangle,
  Cloud,
  CloudUpload,
  CloudDownload,
  Copy,
  Smartphone,
  Laptop,
  HardDrive,
  Database,
  ExternalLink,
  Code,
  CheckCircle2,
  Fingerprint,
  ScanFace,
  ChevronUp,
  ChevronDown,
  LogOut,
  UserPlus,
} from 'lucide-react';
import { AppSettings } from '@/types';
import { PageSectionHeader } from '@/components/ui/PageSectionHeader';
import { authenticateAccount, changeAccountPassword, changeAccountPasswordWithPin } from '@/lib/auth';
import { StorageService } from '@/lib/storage';
import { BiometricService } from '@/lib/biometrics';
import {
  getSupabaseConfig,
  saveSupabaseConfig,
  isSupabaseConfigured,
  testSupabaseConnection,
  pushToSupabase,
  pullVaultSnapshot,
  isLocalDatabaseMode,
  setLocalDatabaseMode,
} from '@/lib/supabase';
import { mergeSnapshots } from '@/lib/sync-merge';

interface SettingsViewProps {
  settings: AppSettings;
  accountUsername?: string;
  accountVaultId?: string;
  rememberLogin?: boolean;
  onToggleRememberLogin?: (remember: boolean) => void;
  onLogout?: () => void;
  onUpdateSettings: (updates: Partial<AppSettings>) => void;
  onOpenSetPasscode: () => void;
  onExportBackup: () => void;
  onImportBackup: (jsonStr: string) => void;
  onExportCSV: () => void;
  onResetAllData: () => void;
  onResetKeepReminders?: () => void;
  onSyncComplete?: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  accountUsername,
  accountVaultId,
  rememberLogin = false,
  onToggleRememberLogin,
  onLogout,
  onUpdateSettings,
  onOpenSetPasscode,
  onExportBackup,
  onImportBackup,
  onExportCSV,
  onResetAllData,
  onResetKeepReminders,
  onSyncComplete,
}) => {
  const [userName, setUserName] = useState(settings.userName);
  const [userEmail, setUserEmail] = useState(settings.userEmail);
  const [currencySymbol, setCurrencySymbol] = useState(settings.currencySymbol);
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode);
  const [bankPayoutDetails, setBankPayoutDetails] = useState(settings.bankPayoutDetails || '');
  const [savedSuccess, setSavedSuccess] = useState(false);

  // Supabase Cloud Sync state
  const [supabaseUrl, setSupabaseUrl] = useState('');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState('');
  const [supabaseVaultId, setSupabaseVaultId] = useState('main');
  const [isConfigured, setIsConfigured] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);
  const [showSqlGuide, setShowSqlGuide] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);
  const [copiedMobileLink, setCopiedMobileLink] = useState(false);
  const [copiedFriendLink, setCopiedFriendLink] = useState(false);
  const [isLocalMode, setIsLocalMode] = useState(false);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState<string | null>(null);

  // Vault merge / recovery
  const [recoverVaultInput, setRecoverVaultInput] = useState('');
  const [recoverMsg, setRecoverMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [isRecovering, setIsRecovering] = useState(false);

  // Storage quota state
  const [storageStats, setStorageStats] = useState({
    usedBytes: 0,
    usedKB: '0',
    quotaMB: 5,
    percentUsed: '0.00',
    approximateCapacity: '~30,000 to 50,000 transactions',
  });

  // Biometrics (WebAuthn / Touch ID / Face ID / Windows Hello) state
  const [biometricsAvailable, setBiometricsAvailable] = useState(false);
  const [isRegisteringBiometric, setIsRegisteringBiometric] = useState(false);
  const [biometricMsg, setBiometricMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // In-app user creation (Friend / separate database)
  const [newAccountUsername, setNewAccountUsername] = useState('');
  const [newAccountPassword, setNewAccountPassword] = useState('');
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [createdAccountInfo, setCreatedAccountInfo] = useState<{
    success: boolean;
    message: string;
    username?: string;
    password?: string;
    vaultId?: string;
  } | null>(null);
  const [copiedNewLogin, setCopiedNewLogin] = useState(false);

  // Account password change
  const [passwordAuthMode, setPasswordAuthMode] = useState<'pin' | 'current'>('pin');
  const [currentPassword, setCurrentPassword] = useState('');
  const [passwordPin, setPasswordPin] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [passwordMsg, setPasswordMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const pinUnlocked = Boolean(settings.passcodeHash);
  const effectiveAuthMode: 'pin' | 'current' = pinUnlocked ? passwordAuthMode : 'current';

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accountUsername) return;
    setPasswordMsg(null);

    if (newPassword.length < 4) {
      setPasswordMsg({ type: 'error', text: 'New password must be at least 4 characters.' });
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setPasswordMsg({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    if (effectiveAuthMode === 'pin' && !/^\d{4}$/.test(passwordPin)) {
      setPasswordMsg({ type: 'error', text: 'Enter your 4-digit app PIN.' });
      return;
    }
    if (effectiveAuthMode === 'current' && currentPassword.length < 1) {
      setPasswordMsg({ type: 'error', text: 'Enter your current password.' });
      return;
    }

    setIsChangingPassword(true);
    const res =
      effectiveAuthMode === 'pin'
        ? await changeAccountPasswordWithPin(accountUsername, passwordPin, newPassword)
        : await changeAccountPassword(accountUsername, currentPassword, newPassword);
    setIsChangingPassword(false);

    if (!res.success) {
      setPasswordMsg({ type: 'error', text: res.error || 'Could not change password.' });
      return;
    }

    setPasswordMsg({
      type: 'success',
      text: 'Password updated. Use the new password the next time you sign in.',
    });
    setCurrentPassword('');
    setPasswordPin('');
    setNewPassword('');
    setConfirmNewPassword('');
  };

  const handleCreateUserAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatedAccountInfo(null);
    const cleanUser = newAccountUsername.trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(cleanUser)) {
      setCreatedAccountInfo({
        success: false,
        message: 'Username must be 3-24 characters (letters, numbers, ".", "_", or "-").',
      });
      return;
    }
    if (newAccountPassword.length < 4) {
      setCreatedAccountInfo({
        success: false,
        message: 'Password must be at least 4 characters.',
      });
      return;
    }
    setIsCreatingAccount(true);
    const res = await authenticateAccount('register', cleanUser, newAccountPassword);
    setIsCreatingAccount(false);

    if (!res.success || !res.user) {
      setCreatedAccountInfo({
        success: false,
        message: res.error || 'Could not create user account.',
      });
      return;
    }

    const createdPass = newAccountPassword;
    setNewAccountUsername('');
    setNewAccountPassword('');
    setCreatedAccountInfo({
      success: true,
      message: `Account @${res.user.username} created with its own private database (${res.user.vaultId}).`,
      username: res.user.username,
      password: createdPass,
      vaultId: res.user.vaultId,
    });
  };

  const handleCopyNewAccountLogin = () => {
    if (!createdAccountInfo?.username || typeof window === 'undefined') return;
    const text = `App Link: ${window.location.origin}\nUsername: ${createdAccountInfo.username}\nPassword: ${createdAccountInfo.password}`;
    navigator.clipboard.writeText(text);
    setCopiedNewLogin(true);
    setTimeout(() => setCopiedNewLogin(false), 2500);
  };

  React.useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsLocalMode(isLocalDatabaseMode());
      const config = getSupabaseConfig();
      setSupabaseUrl(config.url);
      setSupabaseAnonKey(config.anonKey);
      setSupabaseVaultId(config.vaultId);
      setIsConfigured(isSupabaseConfigured());
      setLastSyncTime(StorageService.getLastSyncTime());
      setStorageStats(StorageService.getStorageStats());
      BiometricService.isAvailable().then(setBiometricsAvailable);
    }
  }, []);

  const handleToggleBiometrics = async (enable: boolean) => {
    setBiometricMsg(null);
    if (!enable) {
      onUpdateSettings({ enableBiometrics: false, biometricCredentialId: '' });
      return;
    }

    if (!settings.passcodeHash) {
      setBiometricMsg({
        type: 'error',
        text: 'Please set a 4-digit master passcode first so you have a fallback if biometrics are unavailable.',
      });
      onOpenSetPasscode();
      return;
    }

    setIsRegisteringBiometric(true);
    try {
      const cred = await BiometricService.register();
      if (cred) {
        onUpdateSettings({
          enableBiometrics: true,
          biometricCredentialId: cred.credentialId,
          isLockEnabled: true,
        });
        setBiometricMsg({
          type: 'success',
          text: 'Biometric unlock registered and enabled successfully!',
        });
      }
    } catch (err: any) {
      setBiometricMsg({
        type: 'error',
        text: err.message || 'Failed to register biometrics.',
      });
    } finally {
      setIsRegisteringBiometric(false);
    }
  };

  const handleSaveSupabase = async () => {
    setLocalDatabaseMode(false);
    setIsLocalMode(false);
    saveSupabaseConfig({
      url: supabaseUrl.trim(),
      anonKey: supabaseAnonKey.trim(),
      vaultId: supabaseVaultId.trim() || 'main',
    });
    setIsConfigured(isSupabaseConfigured());
    const snap = StorageService.getFullSnapshot();
    try {
      await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: snap }),
      });
      await pushToSupabase(snap);
    } catch {}
    await handleTestConnection();
    if (onSyncComplete) onSyncComplete();
  };

  const handleSwitchToLocalMode = () => {
    setLocalDatabaseMode(true);
    setIsLocalMode(true);
    setIsConfigured(false);
    setTestResult(null);
    setSyncStatus(null);
    if (onSyncComplete) onSyncComplete();
  };

  const handleEnableCloudMode = () => {
    setLocalDatabaseMode(false);
    setIsLocalMode(false);
    const config = getSupabaseConfig();
    setSupabaseUrl(config.url);
    setSupabaseAnonKey(config.anonKey);
    setSupabaseVaultId(config.vaultId);
    setIsConfigured(isSupabaseConfigured());
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    const res = await testSupabaseConnection({
      url: supabaseUrl.trim(),
      anonKey: supabaseAnonKey.trim(),
      vaultId: supabaseVaultId.trim() || 'main',
    });
    setIsTesting(false);
    setTestResult(res);
  };

  const handlePushSupabase = async () => {
    setIsSyncing(true);
    setSyncStatus('Merging with cloud before pushing...');

    let merged = StorageService.getFullSnapshot();

    if (isSupabaseConfigured()) {
      const remote = await pullVaultSnapshot(accountVaultId || getSupabaseConfig().vaultId);
      if (remote.success && remote.data) {
        const result = mergeSnapshots(merged as any, remote.data as any);
        merged = result.merged as any;
        if (result.localChanged) {
          StorageService.importFullSnapshot(merged);
          if (onSyncComplete) onSyncComplete();
        }
      }
    }

    try {
      await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultId: accountVaultId, data: merged }),
      });
    } catch {}

    const res = await pushToSupabase(merged as any);
    setIsSyncing(false);
    setSyncStatus(res.message);
    if (res.lastSyncedAt) setLastSyncTime(res.lastSyncedAt);
  };

  const handlePullSupabase = async () => {
    setIsSyncing(true);
    setSyncStatus('Merging cloud snapshot...');
    let payload = null;
    let syncedAt = null;

    try {
      const sRes = await fetch(`/api/sync?vaultId=${encodeURIComponent(accountVaultId || getSupabaseConfig().vaultId)}`).then((r) => r.json());
      if (sRes?.success && sRes.data) {
        payload = sRes.data;
        syncedAt = sRes.lastSyncedAt;
      }
    } catch {}

    if (!payload && isSupabaseConfigured()) {
      const res = await pullVaultSnapshot(accountVaultId || getSupabaseConfig().vaultId);
      if (res.success && res.data) {
        payload = res.data;
        syncedAt = res.lastSyncedAt;
      }
    }

    if (payload) {
      const local = StorageService.getFullSnapshot();
      const { merged, remoteChanged } = mergeSnapshots(local as any, payload as any);
      StorageService.importFullSnapshot(merged);
      if (remoteChanged) {
        try {
          await fetch('/api/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ vaultId: accountVaultId, data: merged }),
          });
        } catch {}
        await pushToSupabase(merged as any);
      }
      if (syncedAt) setLastSyncTime(syncedAt);
      if (onSyncComplete) onSyncComplete();
      setIsSyncing(false);
      setSyncStatus('Merged latest snapshot — nothing was overwritten.');
    } else {
      setIsSyncing(false);
      setSyncStatus('No sync data found on cloud or local server yet.');
    }
  };

  const handleRecoverVault = async () => {
    const source = recoverVaultInput.trim();
    const current = accountVaultId || getSupabaseConfig().vaultId;
    if (!source) {
      setRecoverMsg({ type: 'error', text: 'Enter the vault ID you want to merge from.' });
      return;
    }
    if (source === current) {
      setRecoverMsg({ type: 'error', text: 'That is your current vault.' });
      return;
    }

    setIsRecovering(true);
    setRecoverMsg(null);

    const res = await pullVaultSnapshot(source);
    if (!res.success || !res.data) {
      setIsRecovering(false);
      setRecoverMsg({ type: 'error', text: res.message || 'Could not read that vault.' });
      return;
    }

    const local = StorageService.getFullSnapshot();
    const { merged } = mergeSnapshots(local as any, res.data as any);
    StorageService.importFullSnapshot(merged);

    saveSupabaseConfig({ vaultId: current });
    try {
      await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ vaultId: current, data: merged }),
      });
    } catch {}
    await pushToSupabase(merged as any);

    setIsRecovering(false);
    setRecoverMsg({
      type: 'success',
      text: `Merged ${merged.transactions.length} transactions and ${merged.reminders.length} payables/receivables into ${current}. Reloading...`,
    });
    if (onSyncComplete) onSyncComplete();
    setTimeout(() => window.location.reload(), 1500);
  };

  const handleCopySql = () => {
    const sql = `-- Run this in Supabase SQL Editor:
create table if not exists expense_sync (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table expense_sync enable row level security;

create policy "Allow anon access" on expense_sync
  for all
  using (true)
  with check (true);`;
    navigator.clipboard.writeText(sql);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2500);
  };

  const handleCopyMobileLink = async () => {
    if (typeof window === 'undefined') return;
    const snap = StorageService.getFullSnapshot();
    try {
      await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: snap }),
      });
      if (isSupabaseConfigured()) {
        await pushToSupabase(snap);
      }
    } catch {}

    const url = `${window.location.origin}/?supabase_url=${encodeURIComponent(supabaseUrl)}&supabase_key=${encodeURIComponent(supabaseAnonKey)}&vault=${encodeURIComponent(supabaseVaultId)}`;
    navigator.clipboard.writeText(url);
    setCopiedMobileLink(true);
    setTimeout(() => setCopiedMobileLink(false), 3000);
  };

  const handleCopyFriendLocalLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/?mode=local`;
    navigator.clipboard.writeText(url);
    setCopiedFriendLink(true);
    setTimeout(() => setCopiedFriendLink(false), 3000);
  };

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      userName: userName.trim(),
      userEmail: userEmail.trim(),
      currencySymbol,
      currencyCode: currencyCode.toUpperCase(),
      bankPayoutDetails: bankPayoutDetails.trim(),
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        onImportBackup(content);
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="space-y-6 w-full">
      <PageSectionHeader
        title="Settings & Security"
        subtitle="Manage account login, PIN lock, backup & export, cloud auto-sync, and data reset"
        actions={
          onLogout ? (
            <button
              type="button"
              onClick={onLogout}
              className="h-9 px-3.5 bg-[#181b23] hover:bg-[#261116] text-zinc-200 hover:text-rose-300 border border-[#2c303d] hover:border-rose-800 font-semibold text-xs rounded-none flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out / Switch Account</span>
            </button>
          ) : undefined
        }
      />

      {/* Active Account & Isolated Database Info */}
      {accountUsername && (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
              <User className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Signed in as @{accountUsername}</div>
              <div className="text-xs text-zinc-400 font-mono mt-0.5">
                Database Vault: {accountVaultId || `user_${accountUsername}`}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            {onToggleRememberLogin && (
              <button
                type="button"
                onClick={() => onToggleRememberLogin(!rememberLogin)}
                className={`h-8 px-3 rounded-none border text-[11px] font-semibold transition-colors cursor-pointer ${
                  rememberLogin
                    ? 'bg-[#0d241b] border-emerald-800 text-emerald-300 hover:bg-[#123326]'
                    : 'bg-[#16181f] border-[#2c303d] text-zinc-400 hover:text-white'
                }`}
                title="When saved, you won't need username/password again on this device — only your 4-digit PIN"
              >
                {rememberLogin ? 'Saved on This Device (PIN Only)' : 'Save Login to This Device'}
              </button>
            )}
            <span className="text-[11px] font-mono text-emerald-400 bg-[#0d241b] border border-emerald-800 px-2.5 py-1 rounded-none">
              {accountVaultId === 'main' ? 'Primary Database' : 'Isolated Private Database'}
            </span>
          </div>
        </div>
      )}

      {/* Change Account Password */}
      {accountUsername && (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Change Account Password</h3>
              <p className="text-xs text-zinc-400">
                {pinUnlocked
                  ? `Unlock with your 4-digit app PIN to set a new password for @${accountUsername}.`
                  : `Update the password for @${accountUsername}. Set an app PIN to require one here.`}
              </p>
            </div>
          </div>

          {pinUnlocked ? (
            <div className="flex items-center gap-1 bg-[#16181f] border border-[#22252f] p-1 w-fit">
              <button
                type="button"
                onClick={() => {
                  setPasswordAuthMode('pin');
                  setPasswordMsg(null);
                }}
                className={`px-3 py-1.5 text-[11px] font-semibold rounded-none transition-colors ${
                  effectiveAuthMode === 'pin'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Locked by PIN
              </button>
              <button
                type="button"
                onClick={() => {
                  setPasswordAuthMode('current');
                  setPasswordMsg(null);
                }}
                className={`px-3 py-1.5 text-[11px] font-semibold rounded-none transition-colors ${
                  effectiveAuthMode === 'current'
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Current Password
              </button>
            </div>
          ) : (
            <p className="text-[11px] text-amber-300 bg-[#241c0d] border border-amber-800 p-2.5 rounded-none">
              No app PIN is set, so this change needs your current password. Set a 4-digit PIN under
              Security &amp; App Passcode above to lock it.
            </p>
          )}

          <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                {effectiveAuthMode === 'pin' ? 'App PIN (4 digits)' : 'Current Password'}
              </label>
              {effectiveAuthMode === 'pin' ? (
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    autoComplete="off"
                    placeholder="••••"
                    value={passwordPin}
                    onChange={(e) => setPasswordPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="w-full h-9 bg-[#161821] text-white text-xs font-mono tracking-[0.4em] pl-9 pr-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                  />
                </div>
              ) : (
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Current password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
                />
              )}
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">New Password</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="Min 4 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Confirm New Password</label>
              <input
                type="password"
                required
                autoComplete="new-password"
                placeholder="Re-enter new password"
                value={confirmNewPassword}
                onChange={(e) => setConfirmNewPassword(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div className="sm:col-span-3 flex items-center justify-between gap-3">
              <p className="text-[10px] text-zinc-500">
                {effectiveAuthMode === 'pin'
                  ? '5 wrong PINs lock this for 15 minutes.'
                  : 'Your current password is verified on the server.'}
              </p>
              <button
                type="submit"
                disabled={isChangingPassword}
                className="h-9 px-4 bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs rounded-none border border-zinc-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>{isChangingPassword ? 'Updating...' : 'Update Password'}</span>
              </button>
            </div>
          </form>

          {passwordMsg && (
            <div
              className={`p-3 rounded-none border text-xs flex items-center gap-2 ${
                passwordMsg.type === 'success'
                  ? 'bg-[#0d241b] border-emerald-800 text-emerald-300'
                  : 'bg-[#261116] border-rose-800 text-rose-300'
              }`}
            >
              {passwordMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              )}
              <span>{passwordMsg.text}</span>
            </div>
          )}
        </div>
      )}

      {/* Create Friend / Additional User Account (Separate Database) */}
      {accountUsername && (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Create User Account (Separate Database)</h3>
              <p className="text-xs text-zinc-400">
                Create a username &amp; password for your friend. He logs in on the app URL and gets his own completely empty private database.
              </p>
            </div>
          </div>

          <form onSubmit={handleCreateUserAccount} className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">New Username</label>
              <input
                type="text"
                required
                placeholder="e.g. bilal"
                value={newAccountUsername}
                onChange={(e) => setNewAccountUsername(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Password</label>
              <input
                type="text"
                required
                placeholder="Min 4 characters"
                value={newAccountPassword}
                onChange={(e) => setNewAccountPassword(e.target.value)}
                className="w-full h-9 bg-[#161821] text-white text-xs px-3 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <button
              type="submit"
              disabled={isCreatingAccount}
              className="h-9 px-4 bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs rounded-none border border-zinc-100 flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{isCreatingAccount ? 'Creating...' : 'Create User Account'}</span>
            </button>
          </form>

          {createdAccountInfo && (
            <div
              className={`p-3 rounded-none border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                createdAccountInfo.success
                  ? 'bg-[#0d241b] border-emerald-800 text-emerald-300'
                  : 'bg-[#261116] border-rose-800 text-rose-300'
              }`}
            >
              <div className="flex items-center gap-2">
                {createdAccountInfo.success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
                )}
                <span>{createdAccountInfo.message}</span>
              </div>

              {createdAccountInfo.success && (
                <button
                  type="button"
                  onClick={handleCopyNewAccountLogin}
                  className="h-8 px-3 bg-[#16181f] hover:bg-[#20232e] text-white border border-[#2c303d] text-[11px] font-semibold rounded-none flex items-center gap-1.5 cursor-pointer shrink-0 self-start sm:self-auto"
                >
                  {copiedNewLogin ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedNewLogin ? 'Copied Login Details!' : 'Copy Login Info for Friend'}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* Security & Passcode Section */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-[#22252f] pb-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Security & App Passcode</h3>
              <p className="text-xs text-zinc-400">
                Protect your private finances and freelance clients from unauthorized viewing
              </p>
            </div>
          </div>

          <span
            className={`text-xs px-2.5 py-1 rounded-none font-semibold ${
              settings.isLockEnabled && settings.passcodeHash
                ? 'bg-[#0f2b20] text-emerald-300 border border-emerald-800'
                : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            {settings.isLockEnabled && settings.passcodeHash ? 'Passcode Protected' : 'Unlocked / No PIN'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
          <div>
            <div className="text-xs font-semibold text-white">4-Digit Master PIN</div>
            <div className="text-xs text-zinc-400 mt-0.5">
              {settings.passcodeHash
                ? 'Your app is configured with a secure hashed passcode.'
                : 'No passcode is set. Anyone with access to this browser can see your numbers.'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onOpenSetPasscode}
              className="bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs px-4 py-2 rounded-none flex items-center gap-1.5 transition-colors"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{settings.passcodeHash ? 'Change Passcode' : 'Set New Passcode'}</span>
            </button>

            {settings.passcodeHash && (
              <button
                onClick={() =>
                  onUpdateSettings({
                    isLockEnabled: !settings.isLockEnabled,
                  })
                }
                className={`text-xs px-3 py-2 rounded-none border transition-colors ${
                  settings.isLockEnabled
                    ? 'bg-[#2e141a] text-rose-300 border-rose-800 hover:bg-[#421a24]'
                    : 'bg-[#0f2b20] text-emerald-300 border-emerald-800 hover:bg-[#163d2e]'
                }`}
              >
                {settings.isLockEnabled ? 'Disable Lock' : 'Enable Lock'}
              </button>
            )}
          </div>
        </div>

        {/* Auto lock timeout */}
        {settings.isLockEnabled && (
          <div className="pt-4 border-t border-[#22252f] flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-zinc-200">Auto-lock Inactivity Timer</div>
              <div className="text-[11px] text-zinc-500">Lock session automatically after idle minutes</div>
            </div>
            <select
              value={settings.autoLockMinutes}
              onChange={(e) => onUpdateSettings({ autoLockMinutes: parseInt(e.target.value) })}
              className="bg-[#181b23] border border-[#2c303d] rounded-none px-3 py-1.5 text-xs text-zinc-300"
            >
              <option value={0}>On Browser / Tab Close</option>
              <option value={5}>After 5 Minutes Idle</option>
              <option value={15}>After 15 Minutes Idle</option>
              <option value={30}>After 30 Minutes Idle</option>
              <option value={60}>After 1 Hour Idle</option>
              <option value={240}>After 4 Hours Idle</option>
            </select>
          </div>
        )}

        {/* Biometrics (Fingerprint / Face ID / Windows Hello) Section */}
        <div className="pt-4 border-t border-[#22252f] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-none bg-[#0d241b] text-emerald-400 border border-emerald-800">
                <Fingerprint className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-2">
                  <span>Biometric Unlock (Touch ID / Face ID / Windows Hello)</span>
                  {biometricsAvailable ? (
                    <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-none bg-emerald-400" />
                      Sensor Ready
                    </span>
                  ) : (
                    <span className="text-[10px] text-zinc-500 font-medium">
                      Browser Not Supported
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  1-tap biometric unlock for iOS Face ID, Android Fingerprint, and Windows Hello
                </div>
              </div>
            </div>

            <label className="relative inline-flex items-center cursor-pointer">
              <input
                type="checkbox"
                disabled={!biometricsAvailable || isRegisteringBiometric}
                checked={!!settings.enableBiometrics}
                onChange={(e) => handleToggleBiometrics(e.target.checked)}
                className="sr-only peer"
              />
              <div className="w-11 h-6 bg-zinc-800 peer-focus:outline-none rounded-none peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-none after:h-5 after:w-5 after:transition-all peer-checked:bg-emerald-500 disabled:opacity-40"></div>
            </label>
          </div>

          {biometricMsg && (
            <div
              className={`text-xs px-3.5 py-2.5 rounded-none border flex items-center gap-2 ${
                biometricMsg.type === 'success'
                  ? 'bg-[#0d241b] text-emerald-400 border-emerald-800'
                  : 'bg-[#261116] text-rose-400 border-rose-800'
              }`}
            >
              <span>{biometricMsg.text}</span>
            </div>
          )}
        </div>
      </div>

      {/* User & Currency Profile */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
          <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
            <User className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">Freelancer Profile & Display</h3>
            <p className="text-xs text-zinc-400">Personalize your name and primary currency representation</p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="space-y-4 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Your Name</label>
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                className="w-full bg-[#171922] text-white text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Freelance Email</label>
              <input
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                className="w-full bg-[#171922] text-white text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Currency Symbol</label>
              <input
                type="text"
                value={currencySymbol}
                onChange={(e) => setCurrencySymbol(e.target.value)}
                className="w-full bg-[#171922] text-white text-xs font-mono px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">Currency Code</label>
              <input
                type="text"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value)}
                className="w-full bg-[#171922] text-white text-xs font-mono uppercase px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">
              Bank / Raast Payout Details (Included in 1-Click WhatsApp Reminders)
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Meezan Bank • IBAN: PK36MEZN00... • Raast ID: 03001234567 • Title: Muhammad Z"
              value={bankPayoutDetails}
              onChange={(e) => setBankPayoutDetails(e.target.value)}
              className="w-full bg-[#171922] text-white text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
            <span className="text-[10px] text-zinc-500 mt-0.5 block">
              These details are automatically attached when you click &quot;WhatsApp&quot; on any pending client invoice.
            </span>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            {savedSuccess && (
              <span className="text-xs text-emerald-400 flex items-center gap-1">
                <Check className="w-3.5 h-3.5" />
                Profile updated!
              </span>
            )}
            <button
              type="submit"
              className="bg-[#20232e] hover:bg-[#2d3240] text-white font-semibold text-xs px-4 py-2 rounded-none transition-colors"
            >
              Save Profile
            </button>
          </div>
        </form>
      </div>

      {/* Notifications & Audio Alerts */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
          <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">Reminders & Alerts</h3>
            <p className="text-xs text-zinc-400">Configure reminder triggers for client invoices</p>
          </div>
        </div>

        <div className="space-y-4 pt-1">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-zinc-200">System Desktop & Mobile Notifications</div>
              <div className="text-[11px] text-zinc-500">Alert on device when an invoice is due today or overdue</div>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={async () => {
                  if (typeof Notification !== 'undefined') {
                    const perm = await Notification.requestPermission();
                    if (perm === 'granted') {
                      new Notification('Notification Test', {
                        body: 'Desktop and mobile push notifications are working properly.',
                        icon: '/icons/icon-192.png',
                      });
                    } else {
                      alert('Notification permission is ' + perm + '. Please enable it in browser site settings.');
                    }
                  }
                }}
                className="text-[11px] bg-[#16181f] hover:bg-[#20232e] text-zinc-300 hover:text-white font-medium px-2.5 py-1 rounded-none border border-[#2c303d] transition-colors"
              >
                Send Test Alert
              </button>
              <input
                type="checkbox"
                checked={settings.enableBrowserNotifications}
                onChange={(e) => {
                  if (e.target.checked && typeof Notification !== 'undefined') {
                    Notification.requestPermission();
                  }
                  onUpdateSettings({ enableBrowserNotifications: e.target.checked });
                }}
                className="w-4 h-4 accent-zinc-200 cursor-pointer"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[#22252f]">
            <div>
              <div className="text-xs font-semibold text-zinc-200">Audio Chimes</div>
              <div className="text-[11px] text-zinc-500">Play pleasant sound upon successfully collecting a client payment</div>
            </div>
            <input
              type="checkbox"
              checked={settings.enableAudioChime}
              onChange={(e) => onUpdateSettings({ enableAudioChime: e.target.checked })}
              className="w-4 h-4 accent-zinc-200 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* PWA & Mobile Installation Section */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
          <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">App Installation (PC & Phone)</h3>
            <p className="text-xs text-zinc-400">Install as a standalone native app on Windows, macOS, Android, and iOS</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs text-zinc-300">
          <div className="p-3.5 rounded-none bg-[#161821] border border-[#22252f] space-y-1">
            <div className="font-semibold text-white">Desktop (PC / Mac)</div>
            <p className="text-[11px] text-zinc-400">
              Click the Install icon in your browser URL bar (Chrome/Edge) to pin to your Windows taskbar or Mac Dock with standalone window mode.
            </p>
          </div>
          <div className="p-3.5 rounded-none bg-[#161821] border border-[#22252f] space-y-1">
            <div className="font-semibold text-white">Mobile (Phone / Tablet)</div>
            <p className="text-[11px] text-zinc-400">
              On iOS Safari tap <strong>Share → Add to Home Screen</strong>. On Android Chrome tap <strong>Install App</strong> for full offline capability.
            </p>
          </div>
        </div>
      </div>

      {isLocalMode ? (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f] shrink-0">
              <HardDrive className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Private, on-device data</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                This app saves your finances in this browser on this device. It does not connect to a cloud database. Use Backup, Restore &amp; Export below to move your data yourself.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleEnableCloudMode}
            className="px-3.5 py-2 rounded-none text-xs font-medium text-zinc-300 hover:text-white bg-[#16181f] hover:bg-[#20232e] border border-[#2c303d] transition-colors cursor-pointer shrink-0 flex items-center gap-1.5 self-start sm:self-auto"
          >
            <Cloud className="w-3.5 h-3.5 text-zinc-400" />
            <span>Configure Cloud Sync</span>
          </button>
        </div>
      ) : (
      <>
      {/* Cross-Device Cloud Sync Section (Supabase) */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#22252f] pb-4 gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
              <Database className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-white text-sm">Cross-Device Cloud Sync (Supabase)</h3>
                <span className="text-[10px] text-emerald-400 font-medium flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-none bg-emerald-400" />
                  Real-time
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Automatic, real-time background sync. Any changes on PC or phone sync seamlessly without manual pushes.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
            {isConfigured ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400">
                <span className="w-1.5 h-1.5 rounded-none bg-emerald-400 animate-pulse" />
                <span>Auto-Sync Active</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
                <span className="w-1.5 h-1.5 rounded-none bg-zinc-500" />
                <span>Local Mode (Offline)</span>
              </span>
            )}
            {lastSyncTime && (
              <span className="text-[11px] font-mono text-zinc-400 bg-[#16181f] px-2.5 py-1 rounded-none border border-[#22252f]">
                {new Date(lastSyncTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            )}
            <button
              type="button"
              onClick={handleSwitchToLocalMode}
              className="text-[11px] font-medium text-zinc-400 hover:text-white bg-[#16181f] hover:bg-[#20232e] px-2.5 py-1 rounded-none border border-[#2c303d] transition-colors cursor-pointer"
              title="Disconnect cloud sync and store finances only on this device"
            >
              Use Local Only
            </button>
          </div>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Supabase Project URL
              </label>
              <input
                type="text"
                placeholder="https://your-project.supabase.co"
                value={supabaseUrl}
                onChange={(e) => setSupabaseUrl(e.target.value)}
                className="w-full bg-[#161821] text-white font-mono text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>

            <div>
              <label className="block text-[11px] font-medium text-zinc-400 mb-1">
                Supabase Anon / Public Key
              </label>
              <input
                type="password"
                placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
                value={supabaseAnonKey}
                onChange={(e) => setSupabaseAnonKey(e.target.value)}
                className="w-full bg-[#161821] text-white font-mono text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-zinc-400 mb-1">
              Vault ID (Multi-Profile / Workspace)
            </label>
            <input
              type="text"
              placeholder="main"
              value={supabaseVaultId}
              onChange={(e) => setSupabaseVaultId(e.target.value)}
              className="w-full sm:w-1/2 bg-[#161821] text-white font-mono text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
            <p className="text-[10px] text-zinc-500 mt-1">
              Default is &quot;main&quot;. Use the exact same Vault ID on your phone to access the same financial workspace.
            </p>
          </div>

          {/* Test & Save buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={handleSaveSupabase}
              className="px-4 py-2.5 rounded-none text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Save & Connect</span>
            </button>

            <button
              type="button"
              onClick={handleTestConnection}
              disabled={isTesting}
              className="px-4 py-2.5 rounded-none text-xs font-semibold text-zinc-200 bg-[#181b23] hover:bg-[#20242f] border border-[#2c303d] transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              {isTesting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5 text-amber-400" />}
              <span>{isTesting ? 'Testing...' : 'Test Connection'}</span>
            </button>

            {isConfigured && (
              <>
                <button
                  type="button"
                  onClick={handlePullSupabase}
                  disabled={isSyncing}
                  className="px-3.5 py-2.5 rounded-none text-xs font-medium text-zinc-300 bg-[#16181f] hover:bg-[#20232e] border border-[#2c303d] transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  title="Force pull latest data from Supabase immediately"
                >
                  <CloudDownload className="w-3.5 h-3.5" />
                  <span>Pull Now</span>
                </button>

                <button
                  type="button"
                  onClick={handlePushSupabase}
                  disabled={isSyncing}
                  className="px-3.5 py-2.5 rounded-none text-xs font-medium text-zinc-300 bg-[#16181f] hover:bg-[#20232e] border border-[#2c303d] transition-colors cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                  title="Force push current data to Supabase immediately"
                >
                  <CloudUpload className="w-3.5 h-3.5" />
                  <span>Push Now</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyMobileLink}
                  className="px-3.5 py-2.5 rounded-none text-xs font-medium text-zinc-300 bg-[#16181f] hover:bg-[#20232e] border border-[#2c303d] transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Copy direct sync link for mobile device setup"
                >
                  {copiedMobileLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Smartphone className="w-3.5 h-3.5 text-zinc-400" />}
                  <span>{copiedMobileLink ? 'Copied Mobile Setup Link!' : 'Copy Mobile Setup Link'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyFriendLocalLink}
                  className="px-3.5 py-2.5 rounded-none text-xs font-medium text-emerald-400 bg-[#0d241b] hover:bg-[#123326] border border-emerald-700 transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Copy link for a friend to use on their phone with a 100% private local database (not connected to your database)"
                >
                  {copiedFriendLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Smartphone className="w-3.5 h-3.5 text-emerald-400" />}
                  <span>{copiedFriendLink ? 'Copied Friend Standalone Link!' : 'Share with Friend (Local DB Only)'}</span>
                </button>
              </>
            )}
          </div>

          {/* Test connection feedback */}
          {testResult && (
            <div
              className={`p-3 rounded-none border text-xs flex items-center gap-2 ${
                testResult.success
                  ? 'bg-[#0d241b] border-emerald-800 text-emerald-300'
                  : 'bg-[#261116] border-rose-800 text-rose-300'
              }`}
            >
              {testResult.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              )}
              <span>{testResult.message}</span>
            </div>
          )}

          {syncStatus && (
            <div className="p-3 rounded-none bg-[#171922] border border-[#2c303d] text-xs text-zinc-300 flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-none bg-zinc-400" />
              <span>{syncStatus}</span>
            </div>
          )}

          {/* Collapsible Supabase SQL Setup Helper */}
          <div className="p-3.5 rounded-none bg-[#161821] border border-[#22252f] space-y-2">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowSqlGuide(!showSqlGuide)}
                className="text-xs font-semibold text-white flex items-center gap-1.5 hover:text-emerald-400 transition-colors cursor-pointer"
              >
                <Code className="w-3.5 h-3.5 text-emerald-400" />
                <span>1-Minute Supabase Database Setup Guide</span>
                {showSqlGuide ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={handleCopySql}
                className="text-[11px] font-medium text-zinc-300 hover:text-white bg-[#16181f] hover:bg-[#20232e] px-2.5 py-1 rounded-none border border-[#2c303d] flex items-center gap-1 transition-colors cursor-pointer"
              >
                {copiedSql ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>{copiedSql ? 'Copied SQL!' : 'Copy SQL Script'}</span>
              </button>
            </div>

            {showSqlGuide && (
              <div className="pt-2 text-xs text-zinc-400 space-y-2">
                <ol className="list-decimal list-inside space-y-1">
                  <li>Create a free account or project at <a href="https://supabase.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 hover:underline">supabase.com</a>.</li>
                  <li>In your Supabase dashboard, click <strong>SQL Editor</strong> on the left.</li>
                  <li>Click <strong>New Query</strong>, paste the script below, and click <strong>Run</strong>:</li>
                </ol>
                <pre className="p-3 rounded-none bg-[#0b0c0f] border border-[#22252f] text-[11px] text-zinc-300 font-mono overflow-x-auto select-all">
{`-- Run once in Supabase SQL Editor:
create table if not exists expense_sync (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz default now()
);

alter table expense_sync enable row level security;

create policy "Allow anon access" on expense_sync
  for all
  using (true)
  with check (true);`}
                </pre>
                <p className="text-[11px] text-zinc-500">
                  4. Go to <strong>Project Settings &rarr; API</strong>, copy your <strong>Project URL</strong> and <strong>anon public key</strong>, and paste them into the fields above.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
      </>
      )}

      {/* Merge another vault into this one */}
      {isConfigured && accountVaultId && (
        <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
          <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
            <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300 border border-[#22252f]">
              <Database className="w-5 h-5 text-sky-400" />
            </div>
            <div>
              <h3 className="font-bold text-white text-sm">Merge Another Vault</h3>
              <p className="text-xs text-zinc-400">
                Pull records from a different vault ID into <strong className="text-white">{accountVaultId}</strong>.
                Nothing is overwritten.
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={recoverVaultInput}
              onChange={(e) => setRecoverVaultInput(e.target.value)}
              placeholder="Vault ID to merge from"
              className="flex-1 bg-[#161821] text-white font-mono text-xs px-3.5 py-2.5 rounded-none border border-[#2c303d] focus:outline-none focus:border-[#52596e]"
            />
            <button
              type="button"
              onClick={handleRecoverVault}
              disabled={isRecovering}
              className="px-4 py-2.5 rounded-none text-xs font-semibold text-zinc-950 bg-zinc-100 hover:bg-white transition-colors cursor-pointer disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRecovering ? 'animate-spin' : ''}`} />
              <span>{isRecovering ? 'Merging...' : 'Merge'}</span>
            </button>
          </div>

          {recoverMsg && (
            <div
              className={`p-3 rounded-none border text-xs flex items-center gap-2 ${
                recoverMsg.type === 'success'
                  ? 'bg-[#0d241b] border-emerald-800 text-emerald-300'
                  : 'bg-[#261116] border-rose-800 text-rose-300'
              }`}
            >
              {recoverMsg.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-400" />
              )}
              <span>{recoverMsg.text}</span>
            </div>
          )}
        </div>
      )}

      {/* Data Backup & Disaster Recovery */}
      <div className="bg-[#12141a] border border-[#22252f] rounded-none p-6 space-y-4">
        <div className="flex items-center gap-3 border-b border-[#22252f] pb-4">
          <div className="p-2.5 rounded-none bg-[#16181f] text-zinc-300">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-white text-sm">Backup, Restore & Export</h3>
            <p className="text-xs text-zinc-400">You fully own your data. Export backups or CSV spreadsheets anytime.</p>
          </div>
        </div>

        {/* Device Storage Capacity Gauge */}
        <div className="p-3.5 rounded-none bg-[#161821] border border-[#22252f] space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white flex items-center gap-1.5">
              <HardDrive className="w-3.5 h-3.5 text-zinc-400" />
              <span>Local Device Storage</span>
            </span>
            <span className="font-mono text-zinc-400 text-[11px]">
              {storageStats.usedKB} KB / ~5,000 KB ({storageStats.percentUsed}% used)
            </span>
          </div>
          <div className="w-full h-1.5 rounded-none bg-[#16181f] overflow-hidden">
            <div
              className="h-full bg-zinc-300 rounded-none transition-all duration-500"
              style={{ width: `${Math.max(1, parseFloat(storageStats.percentUsed))}%` }}
            />
          </div>
          <div className="text-[11px] text-zinc-500 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
            <span>Capacity: {storageStats.approximateCapacity} (~10+ years of daily use)</span>
            <span className="text-zinc-400">Your backups stay in files you control</span>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
          <button
            onClick={onExportBackup}
            className="p-4 rounded-none bg-[#161821] hover:bg-[#1f222e] border border-[#22252f] flex flex-col items-center justify-center gap-2 text-xs font-semibold text-zinc-200 transition-colors"
          >
            <Download className="w-5 h-5 text-zinc-300" />
            <span>Export JSON Backup</span>
          </button>

          <label className="p-4 rounded-none bg-[#161821] hover:bg-[#1f222e] border border-[#22252f] flex flex-col items-center justify-center gap-2 text-xs font-semibold text-zinc-200 transition-colors cursor-pointer">
            <Upload className="w-5 h-5 text-zinc-300" />
            <span>Restore from Backup</span>
            <input type="file" accept=".json" onChange={handleFileUpload} className="hidden" />
          </label>

          <button
            onClick={onExportCSV}
            className="p-4 rounded-none bg-[#161821] hover:bg-[#1f222e] border border-[#22252f] flex flex-col items-center justify-center gap-2 text-xs font-semibold text-zinc-200 transition-colors"
          >
            <Download className="w-5 h-5 text-zinc-300" />
            <span>Export CSV Ledger</span>
          </button>
        </div>

        {onResetKeepReminders && (
          <div className="pt-4 border-t border-[#22252f] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-amber-400">Start Fresh (Keep Payables &amp; Receivables)</div>
              <div className="text-[11px] text-zinc-500">
                Clear transactions, savings, budget caps &amp; zero balances while keeping payables, receivables &amp; PIN
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                if (confirm('Clear all transactions, savings, caps, and wallet balances while keeping your payables & receivables?')) {
                  onResetKeepReminders();
                }
              }}
              className="px-3.5 py-2 rounded-none text-xs font-medium text-amber-300 hover:text-white bg-[#241c0d] hover:bg-[#362911] border border-amber-800 transition-colors cursor-pointer shrink-0 self-start sm:self-auto"
            >
              Reset (Keep Bills)
            </button>
          </div>
        )}

        <div className="pt-4 border-t border-[#22252f] flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold text-rose-400">Wipe All Data (Clean Slate)</div>
            <div className="text-[11px] text-zinc-500">Permanently delete all transactions, invoices, and savings goals</div>
          </div>
          <button
            onClick={() => {
              if (confirm('Are you sure you want to permanently wipe all stored data? This cannot be undone.')) {
                onResetAllData();
              }
            }}
            className="px-3.5 py-2 rounded-none text-xs font-medium text-rose-400 hover:text-white bg-[#261116] hover:bg-[#38161e] border border-rose-800 transition-colors cursor-pointer"
          >
            Wipe All Data
          </button>
        </div>
      </div>
    </div>
  );
};
