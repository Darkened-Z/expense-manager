export type TransactionType = 'expense' | 'income' | 'transfer' | 'deposit';
export type PersonRole = 'client' | 'vendor' | 'team' | 'friend' | 'other';

export interface Person {
  id: string;
  name: string;
  aliases?: string[];
  role?: PersonRole;
  phone?: string;
  email?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: 'expense' | 'income';
  budgetLimit?: number;
  updatedAt?: string;
}

export interface Wallet {
  id: string;
  name: string;
  type: 'bank' | 'paypal' | 'stripe' | 'wise' | 'crypto' | 'cash';
  currency: string;
  symbol: string;
  balance: number;
  accountNumber?: string;
  updatedAt?: string;
}

export type PaymentFrequency = 'once' | 'monthly';

export interface Transaction {
  id: string;
  amount: number;
  type: TransactionType;
  title: string;
  categoryId: string; // References Category (if expense) or Income Source (if income)
  walletId: string;
  toWalletId?: string; // Destination wallet for transfers
  clientOrPayer?: string;
  personId?: string;
  excludedPersonIds?: string[];
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
  token?: string;
  reminderId?: string;
  frequency?: PaymentFrequency;
  countInIncome?: boolean;
  originalAmount?: number;
  originalCurrency?: string;
  exchangeRate?: number;
  attachmentUrl?: string;
  createdAt: string;
  updatedAt?: string;
}

export type PaymentReminderStatus = 'pending' | 'due_today' | 'overdue' | 'collected' | 'ended';
export type ReminderType = 'receivable' | 'payable';
export type ReminderAmountType = 'fixed' | 'variable' | 'hybrid';

export interface PaymentReminder {
  id: string;
  type?: ReminderType;
  clientName: string;
  personId?: string;
  clientEmail?: string;
  clientPhone?: string;
  projectTitle: string;
  invoiceNumber?: string;
  amount: number;
  amountType?: ReminderAmountType;
  fixedAmount?: number;
  variableAmount?: number;
  currency: string;
  token?: string;
  categoryId?: string;
  invoiceDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  reminderDate: string; // YYYY-MM-DD
  status: PaymentReminderStatus;
  frequency?: PaymentFrequency;
  autoRenew?: boolean;
  seriesId?: string;
  originalAmount?: number;
  originalFixedAmount?: number;
  originalVariableAmount?: number;
  originalCurrency?: string;
  exchangeRate?: number;
  notes?: string;
  collectedAt?: string;
  collectedWalletId?: string;
  collectedTransactionId?: string;
  updatedAt?: string;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  targetDate?: string;
  category: string;
  color: string;
  walletId?: string;
  updatedAt?: string;
}

export interface SimpleSaving {
  id: string;
  amount: number;
  note: string;
  date: string;
  walletId?: string;
  createdAt: string;
  updatedAt?: string;
}

export type LoanDirection = 'taken' | 'given';
export type LoanStatus = 'active' | 'overdue' | 'settled';

export interface LoanPayment {
  id: string;
  amount: number;
  date: string; // YYYY-MM-DD
  walletId?: string;
  transactionId?: string;
  note?: string;
  createdAt: string;
}

export interface LoanRecord {
  id: string;
  direction: LoanDirection;
  personId?: string;
  personName: string;
  personPhone?: string;
  title: string;
  principalAmount: number;
  paidAmount: number;
  takenOrGivenDate: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  walletId?: string;
  affectWalletOnCreate?: boolean;
  initialTransactionId?: string;
  status: LoanStatus;
  notes?: string;
  payments: LoanPayment[];
  createdAt: string;
  settledAt?: string;
  updatedAt?: string;
}

export interface AppSettings {
  passcodeHash: string | null;
  isLockEnabled: boolean;
  autoLockMinutes: number;
  userName: string;
  userEmail: string;
  currencySymbol: string;
  currencyCode: string;
  enableAudioChime: boolean;
  enableBrowserNotifications: boolean;
  bankPayoutDetails?: string;
  whatsappReminderTemplate?: string;
  enableBiometrics?: boolean;
  biometricCredentialId?: string;
}
