'use client';

import React, { useState } from 'react';
import {
  Bell,
  ChevronDown,
  Plus,
  Calendar,
  Wallet as WalletIcon,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  MessageSquare,
  X,
  Menu,
  Cloud,
  CloudOff,
  RefreshCw,
} from 'lucide-react';
import { Wallet, PaymentReminder, AppSettings } from '@/types';
import { formatDateDDMMYYYY, formatCash } from '@/lib/formatters';
import { getWhatsAppReminderUrl } from '@/lib/whatsapp';
import { DEFAULT_SETTINGS } from '@/lib/constants';

interface HeaderProps {
  currentTab: string;
  wallets: Wallet[];
  selectedWalletId: string;
  setSelectedWalletId: (id: string) => void;
  dateRange: string;
  setDateRange: (range: any) => void;
  reminders: PaymentReminder[];
  currencySymbol?: string;
  settings?: AppSettings;
  cloudSyncStatus?: 'synced' | 'syncing' | 'offline' | 'unconfigured' | 'error';
  onOpenSyncSettings?: () => void;
  onOpenAddTx: (type: 'expense' | 'income' | 'deposit') => void;
  onOpenTransfer?: () => void;
  onOpenAddReminder: () => void;
  onCollectReminder: (id: string) => void;
  onNavigateToReminders: () => void;
  onToggleMobileMenu: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentTab,
  wallets,
  selectedWalletId,
  setSelectedWalletId,
  dateRange,
  setDateRange,
  reminders,
  currencySymbol = 'Rs. ',
  settings = DEFAULT_SETTINGS,
  cloudSyncStatus = 'unconfigured',
  onOpenSyncSettings,
  onOpenAddTx,
  onOpenTransfer,
  onOpenAddReminder,
  onCollectReminder,
  onNavigateToReminders,
  onToggleMobileMenu,
}) => {
  const [showNotifications, setShowNotifications] = useState(false);
  const [showWalletDropdown, setShowWalletDropdown] = useState(false);
  const [showDateDropdown, setShowDateDropdown] = useState(false);
  const [showMobileActions, setShowMobileActions] = useState(false);

  const urgentReminders = reminders.filter(
    (r) => r.status === 'overdue' || r.status === 'due_today' || r.status === 'pending'
  );
  const overdueCount = reminders.filter((r) => r.status === 'overdue').length;
  const dueTodayCount = reminders.filter((r) => r.status === 'due_today').length;
  const totalAlerts = overdueCount + dueTodayCount;

  const selectedWallet = wallets.find((w) => w.id === selectedWalletId);

  const getPageTitle = () => {
    switch (currentTab) {
      case 'dashboard':
        return { title: 'Dashboard', sub: "Performance summary" };
      case 'transactions':
        return { title: 'Transactions', sub: "Ledger overview" };
      case 'receivables':
      case 'reminders':
        return { title: 'Cash Receivable', sub: 'Client invoices, milestones & incoming retainers' };
      case 'payables':
        return { title: 'Cash Payable', sub: 'Salaries, rent, utilities & vendor bills' };
      case 'loans':
        return { title: 'Loans (Taken & Given)', sub: 'Borrowed funds, lent cash & partial repayments' };
      case 'savings':
        return { title: 'Savings & Goals', sub: 'Dedicated reserve targets & fund allocation' };
      case 'wallets':
        return { title: 'Wallets & Accounts', sub: 'Multi-currency balances' };
      case 'categories':
        return { title: 'Categories & Sources', sub: 'Expense categories and income sources' };
      case 'insights':
        return { title: 'Financial Insights', sub: 'Cashflow analytics' };
      case 'settings':
        return { title: 'Settings & Security', sub: 'Passcode & preferences' };
      default:
        return { title: 'Expense Manager', sub: 'Overview' };
    }
  };

  const { title, sub } = getPageTitle();

  return (
    <header className="border-b border-[#22252f] bg-[#090a0c] sticky top-0 z-30 w-full">
      <div className="max-w-7xl w-full mx-auto px-3.5 sm:px-6 lg:px-8 py-3.5 flex flex-col gap-3">
        {/* Click-outside backdrop for open dropdowns */}
        {(showWalletDropdown || showDateDropdown || showNotifications) && (
          <div
            className="fixed inset-0 z-40 bg-transparent"
            onClick={() => {
              setShowWalletDropdown(false);
              setShowDateDropdown(false);
              setShowNotifications(false);
            }}
          />
        )}

        <div className="flex items-center justify-between gap-3 min-h-[40px] max-w-full">
          {/* Left: Mobile Menu Trigger + Title */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              onClick={onToggleMobileMenu}
              className="md:hidden w-8 h-8 flex items-center justify-center text-zinc-400 hover:text-white rounded-none bg-[#16181f] border border-[#22252f] shrink-0"
              title="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="md:hidden w-8 h-8 rounded-none overflow-hidden border border-[#2c303d] shrink-0 bg-[#16181f]">
              <img src="/logo.png" alt="Logo" className="w-full h-full object-cover" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold tracking-tight text-white leading-tight truncate">{title}</h1>
              <p className="text-[11px] text-zinc-400 hidden sm:block leading-tight mt-0.5 truncate">{sub}</p>
            </div>
          </div>

          {/* Right: Quick Controls & Notification Bell (all uniform h-8) */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Wallet Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowWalletDropdown(!showWalletDropdown);
                  setShowDateDropdown(false);
                  setShowNotifications(false);
                }}
                className="h-8 flex items-center gap-1.5 bg-[#14161d] hover:bg-[#1a1d26] border border-[#2c303d] px-2.5 sm:px-3 rounded-none text-xs font-medium text-zinc-300 transition-colors"
              >
                <WalletIcon className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                <span className="font-mono text-zinc-200 max-w-[85px] sm:max-w-[140px] truncate">
                  {selectedWallet ? (selectedWallet.accountNumber || selectedWallet.name) : 'All Wallets'}
                </span>
                <ChevronDown className="w-3 h-3 text-zinc-500 shrink-0" />
              </button>

            {showWalletDropdown && (
              <div className="absolute right-0 mt-2 w-60 bg-[#14161d] border border-[#2c303d] rounded-none py-1 z-50 animate-in fade-in zoom-in-95 duration-100 max-h-80 overflow-y-auto">
                <button
                  onClick={() => {
                    setSelectedWalletId('all');
                    setShowWalletDropdown(false);
                  }}
                  className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#16181f] ${
                    selectedWalletId === 'all' ? 'text-white font-semibold bg-[#16181f]' : 'text-zinc-300'
                  }`}
                >
                  <span>All Wallets & Accounts</span>
                  <span className="text-[10px] text-zinc-500">Combined</span>
                </button>
                {wallets.map((w) => (
                  <button
                    key={w.id}
                    onClick={() => {
                      setSelectedWalletId(w.id);
                      setShowWalletDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs flex items-center justify-between hover:bg-[#16181f] ${
                      selectedWalletId === w.id ? 'text-white font-semibold bg-[#16181f]' : 'text-zinc-300'
                    }`}
                  >
                    <div>
                      <div className="truncate max-w-[120px]">{w.name}</div>
                      <div className="text-[10px] text-zinc-500 font-mono">{w.accountNumber || w.type.toUpperCase()}</div>
                    </div>
                    <div className="font-mono font-medium text-zinc-200">
                      {w.symbol}{formatCash(w.balance)}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Date Range Selector - hidden on very small phones, shown on sm+ */}
          <div className="relative hidden sm:block">
            <button
              onClick={() => {
                setShowDateDropdown(!showDateDropdown);
                setShowWalletDropdown(false);
                setShowNotifications(false);
              }}
              className="h-8 flex items-center gap-1.5 bg-[#14161d] hover:bg-[#1a1d26] border border-[#2c303d] px-2.5 sm:px-3 rounded-none text-xs font-medium text-zinc-300 transition-colors"
            >
              <Calendar className="w-3.5 h-3.5 text-zinc-400" />
              <span>
                {dateRange === 'as_of_today'
                  ? 'As of Today'
                  : dateRange === 'today'
                  ? 'Today'
                  : dateRange === 'this_month'
                  ? 'This Month'
                  : dateRange === '30d'
                  ? 'Last 30d'
                  : dateRange === '90d'
                  ? 'Last 90d'
                  : 'All Time'}
              </span>
              <ChevronDown className="w-3 h-3 text-zinc-500" />
            </button>

            {showDateDropdown && (
              <div className="absolute right-0 mt-2 w-44 bg-[#14161d] border border-[#2c303d] rounded-none py-1 z-50 animate-in fade-in zoom-in-95 duration-100">
                {[
                  { id: 'as_of_today', label: 'As of Today' },
                  { id: 'today', label: 'Today Only' },
                  { id: 'this_month', label: 'This Month' },
                  { id: '30d', label: 'Last 30 days' },
                  { id: '90d', label: 'Last 90 days' },
                  { id: 'all', label: 'All Time' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => {
                      setDateRange(opt.id);
                      setShowDateDropdown(false);
                    }}
                    className={`w-full text-left px-3 py-2 text-xs hover:bg-[#16181f] ${
                      dateRange === opt.id ? 'text-white font-semibold bg-[#16181f]' : 'text-zinc-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Cloud Auto-Sync Indicator */}
          {onOpenSyncSettings && (
            <button
              onClick={onOpenSyncSettings}
              className="h-8 flex items-center gap-1.5 bg-[#14161d] hover:bg-[#1a1d26] border border-[#2c303d] px-2.5 sm:px-3 rounded-none text-xs font-medium transition-colors cursor-pointer"
              title={
                cloudSyncStatus === 'synced'
                  ? 'Cloud Auto-Sync Active (Live with Supabase)'
                  : cloudSyncStatus === 'syncing'
                  ? 'Syncing changes to Supabase in background...'
                  : cloudSyncStatus === 'error'
                  ? 'Cloud sync issue. Click to check Supabase settings.'
                  : cloudSyncStatus === 'offline'
                  ? 'Private on-device storage. Changes stay in this browser on this device.'
                  : 'Cloud sync not configured. Click to connect Supabase.'
              }
            >
              {cloudSyncStatus === 'synced' && <Cloud className="w-3.5 h-3.5 text-emerald-400" />}
              {cloudSyncStatus === 'syncing' && <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />}
              {cloudSyncStatus === 'error' && <CloudOff className="w-3.5 h-3.5 text-rose-400" />}
              {(!cloudSyncStatus || cloudSyncStatus === 'unconfigured') && <CloudOff className="w-3.5 h-3.5 text-zinc-500" />}
              <span className="hidden md:inline text-[11px] font-medium text-zinc-300">
                {cloudSyncStatus === 'synced'
                  ? 'Live Sync'
                  : cloudSyncStatus === 'syncing'
                  ? 'Syncing'
                  : cloudSyncStatus === 'error'
                  ? 'Sync Issue'
                  : cloudSyncStatus === 'offline'
                  ? 'On Device'
                  : 'Sync Off'}
              </span>
            </button>
          )}

          {/* Notification Bell Dropdown */}
          <div className="relative">
            <button
              onClick={() => {
                setShowNotifications(!showNotifications);
                setShowWalletDropdown(false);
                setShowDateDropdown(false);
              }}
              className="relative h-8 w-8 flex items-center justify-center rounded-none bg-[#14161d] hover:bg-[#1a1d26] border border-[#2c303d] text-zinc-300 hover:text-white transition-colors"
              title="Freelance Payment Reminders"
            >
              <Bell className="w-4 h-4" />
              {totalAlerts > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 bg-amber-500 text-[10px] font-bold text-black rounded-none flex items-center justify-center">
                  {totalAlerts}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="fixed sm:absolute right-4 sm:right-0 top-16 sm:top-auto mt-2 w-[calc(100vw-32px)] sm:w-80 max-w-sm bg-[#14161d] border border-[#2c303d] rounded-none p-3 z-50">
                <div className="flex items-center justify-between pb-2 border-b border-[#22252f]">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-zinc-400" />
                    <span className="text-xs font-semibold text-white">Payment Reminders</span>
                  </div>
                  <button onClick={() => setShowNotifications(false)} className="text-zinc-500 hover:text-white">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="py-2 space-y-2 max-h-72 overflow-y-auto">
                  {urgentReminders.length === 0 ? (
                    <div className="text-center py-6 text-xs text-zinc-500">
                      <CheckCircle2 className="w-6 h-6 mx-auto text-zinc-400 mb-1 opacity-80" />
                      All client receivables are settled!
                    </div>
                  ) : (
                    urgentReminders.map((rem) => (
                      <div
                        key={rem.id}
                        className={`p-2.5 rounded-none border text-xs transition-all ${
                          rem.status === 'overdue'
                            ? 'bg-[#261116] border-rose-800'
                            : rem.status === 'due_today'
                            ? 'bg-[#16181f] border-[#2c303d]'
                            : 'bg-[#16181f] border-[#22252f]'
                        }`}
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <div className="font-semibold text-zinc-200">{rem.clientName}</div>
                            <div className="text-[11px] text-zinc-400 truncate max-w-[140px]">{rem.projectTitle}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-mono font-bold text-white">{currencySymbol}{formatCash(rem.amount)}</div>
                            <span
                              className={`text-[9px] uppercase font-bold ${
                                rem.status === 'overdue'
                                  ? 'text-rose-400'
                                  : rem.status === 'due_today'
                                  ? 'text-amber-400'
                                  : 'text-zinc-400'
                              }`}
                            >
                              {rem.status === 'overdue' ? 'Overdue' : rem.status === 'due_today' ? 'Due Today' : `Due ${formatDateDDMMYYYY(rem.dueDate)}`}
                            </span>
                          </div>
                        </div>
                        <div className="mt-2 flex items-center justify-between pt-1 border-t border-[#22252f]">
                          <span className="text-[10px] text-zinc-500">Due: {formatDateDDMMYYYY(rem.dueDate)}</span>
                          <div className="flex items-center gap-1.5">
                            {rem.type !== 'payable' && (
                              <a
                                href={getWhatsAppReminderUrl(rem, settings)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[10px] bg-[#16181f] hover:bg-[#20232e] text-emerald-400 font-semibold px-2 py-1 rounded-none transition-colors flex items-center gap-1"
                                title="Send WhatsApp payment reminder"
                              >
                                <MessageSquare className="w-2.5 h-2.5" />
                                <span>WhatsApp</span>
                              </a>
                            )}
                            <button
                              onClick={() => {
                                onCollectReminder(rem.id);
                                setShowNotifications(false);
                              }}
                              className="text-[10px] bg-[#20232e] hover:bg-[#2d3240] text-white font-semibold px-2 py-1 rounded-none transition-colors"
                            >
                              {rem.amountType === 'variable' || rem.amountType === 'hybrid'
                                ? 'Set Amount'
                                : rem.type === 'payable'
                                ? 'Mark Paid'
                                : 'Collect'}
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                <button
                  onClick={() => {
                    onNavigateToReminders();
                    setShowNotifications(false);
                  }}
                  className="w-full text-center py-1.5 text-[11px] text-zinc-400 hover:text-white font-medium transition-colors border-t border-[#22252f] mt-1 block"
                >
                  View all client receivables & reminders →
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons Row - Uniform height, consistent borders & icons */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar scrollbar-none max-w-full">
        <button
          onClick={() => onOpenAddTx('expense')}
          className="h-8 flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-[#14151b] hover:bg-[#1b1d26] text-zinc-200 hover:text-white border border-[#2c303d] px-3 rounded-none text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          title="Add Expense"
        >
          <Plus className="w-3.5 h-3.5 text-rose-400 stroke-[2.5]" />
          <span>Expense</span>
        </button>

        <button
          onClick={() => onOpenAddTx('income')}
          className="h-8 flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-[#14151b] hover:bg-[#1b1d26] text-zinc-200 hover:text-white border border-[#2c303d] px-3 rounded-none text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          title="Add Income"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-400 stroke-[2.5]" />
          <span>Income</span>
        </button>

        <button
          onClick={() => onOpenAddTx('deposit')}
          className="h-8 flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-[#14151b] hover:bg-[#1b1d26] text-zinc-200 hover:text-white border border-[#2c303d] px-3 rounded-none text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
          title="Add Personal Money / Family Inflow (Non-Income)"
        >
          <Plus className="w-3.5 h-3.5 text-purple-400 stroke-[2.5]" />
          <span>Add Money</span>
        </button>

        {onOpenTransfer && (
          <button
            onClick={onOpenTransfer}
            className="h-8 flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-[#14151b] hover:bg-[#1b1d26] text-zinc-200 hover:text-white border border-[#2c303d] px-3 rounded-none text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
            title="Transfer Money Between Accounts"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-sky-400" />
            <span>Transfer</span>
          </button>
        )}

        <button
          onClick={onOpenAddReminder}
          className="h-8 flex-1 sm:flex-initial flex items-center justify-center gap-1.5 bg-zinc-100 hover:bg-white text-zinc-950 border border-zinc-100 font-semibold px-3 rounded-none text-xs transition-colors whitespace-nowrap cursor-pointer"
          title="New Receivable / Invoice"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Invoice Due</span>
        </button>
      </div>
      </div>
    </header>
  );
};
