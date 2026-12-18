import { LoanRecord, PaymentReminder, Person, PersonRole, Transaction } from '@/types';

export const PERSON_ROLE_LABELS: Record<PersonRole, string> = {
  client: 'Client',
  vendor: 'Vendor',
  team: 'Team',
  friend: 'Friend',
  other: 'Contact',
};

export const PERSON_ROLE_STYLES: Record<PersonRole, string> = {
  client: 'bg-[#0d241b] text-emerald-300 border-emerald-800',
  vendor: 'bg-[#241c0d] text-amber-300 border-amber-800',
  team: 'bg-[#101c29] text-sky-300 border-sky-800',
  friend: 'bg-[#1c1629] text-purple-300 border-purple-800',
  other: 'bg-[#16181f] text-zinc-300 border-[#2c303d]',
};

export function normalizePersonName(name?: string): string {
  return (name || '').trim().toLowerCase();
}

export function getPersonAllNames(person: Person): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [person.name, ...(person.aliases || [])]) {
    const clean = (raw || '').trim();
    const norm = clean.toLowerCase();
    if (clean && !seen.has(norm)) {
      seen.add(norm);
      out.push(clean);
    }
  }
  return out;
}

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function textMatchesPersonName(text: string | undefined, personNames: string[]): boolean {
  const cleanText = (text || '').trim();
  if (!cleanText) return false;
  const lowerText = cleanText.toLowerCase();

  for (const name of personNames) {
    const norm = name.trim().toLowerCase();
    if (!norm) continue;
    if (lowerText === norm) return true;
    // Word-boundary match for names of 3+ chars (handles "Rizwan bhai", "Tayyaba Jooty", etc.)
    if (norm.length >= 3) {
      const re = new RegExp(`(?:^|[^a-z0-9])${escapeRegex(norm)}(?:$|[^a-z0-9])`, 'i');
      if (re.test(cleanText)) return true;
    }
  }
  return false;
}

export function reminderMatchesPerson(person: Person, r: PaymentReminder): boolean {
  if (r.personId) return r.personId === person.id;
  const names = getPersonAllNames(person).map((n) => n.toLowerCase());
  return names.includes(normalizePersonName(r.clientName));
}

export function transactionMatchesPerson(person: Person, t: Transaction): boolean {
  if (t.excludedPersonIds?.includes(person.id)) return false;
  if (t.personId) return t.personId === person.id;
  if (t.type === 'transfer') return false;
  const names = getPersonAllNames(person);
  return textMatchesPersonName(t.clientOrPayer, names) || textMatchesPersonName(t.title, names);
}

export function loanMatchesPerson(person: Person, l: LoanRecord): boolean {
  if (l.personId) return l.personId === person.id;
  const names = getPersonAllNames(person).map((n) => n.toLowerCase());
  return names.includes(normalizePersonName(l.personName));
}

export interface PersonAccountSummary {
  person: Person;
  reminders: PaymentReminder[];
  transactions: Transaction[];
  loans: LoanRecord[];
  openReceivablesAmount: number;
  openPayablesAmount: number;
  openReceivablesCount: number;
  openPayablesCount: number;
  scheduledReceivablesAmount: number;
  scheduledPayablesAmount: number;
  scheduledReceivablesCount: number;
  scheduledPayablesCount: number;
  monthlyPlansCount: number;
  loansGivenRemaining: number;
  loansTakenRemaining: number;
  openLoansCount: number;
  totalOwedToYou: number;
  totalYouOwe: number;
  netStanding: number; // > 0 owes you now, < 0 you owe now (excludes future months)
  totalReceived: number;
  totalPaid: number;
  extraTransactionsCount: number;
  lastActivityDate: string;
}

function getEndOfCurrentMonthYMD(): string {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
}

export function computePersonAccountSummary(
  person: Person,
  allReminders: PaymentReminder[],
  allTransactions: Transaction[],
  allLoans: LoanRecord[]
): PersonAccountSummary {
  const reminders = allReminders
    .filter((r) => reminderMatchesPerson(person, r))
    .sort((a, b) => {
      const aOpen = a.status !== 'collected' && a.status !== 'ended';
      const bOpen = b.status !== 'collected' && b.status !== 'ended';
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      return aOpen
        ? a.dueDate.localeCompare(b.dueDate)
        : (b.collectedAt || b.dueDate).localeCompare(a.collectedAt || a.dueDate);
    });

  const transactions = allTransactions
    .filter((t) => transactionMatchesPerson(person, t))
    .sort((a, b) => {
      const dc = b.date.localeCompare(a.date);
      return dc !== 0 ? dc : (b.time || '').localeCompare(a.time || '');
    });

  const loans = allLoans
    .filter((l) => loanMatchesPerson(person, l))
    .sort((a, b) => {
      const aOpen = a.status !== 'settled';
      const bOpen = b.status !== 'settled';
      if (aOpen !== bOpen) return aOpen ? -1 : 1;
      return b.takenOrGivenDate.localeCompare(a.takenOrGivenDate);
    });

  const endOfCurrentMonthStr = getEndOfCurrentMonthYMD();

  let openReceivablesAmount = 0;
  let openReceivablesCount = 0;
  let openPayablesAmount = 0;
  let openPayablesCount = 0;
  let scheduledReceivablesAmount = 0;
  let scheduledReceivablesCount = 0;
  let scheduledPayablesAmount = 0;
  let scheduledPayablesCount = 0;
  const monthlySeries = new Set<string>();

  for (const r of reminders) {
    const isOpen = r.status !== 'collected' && r.status !== 'ended';
    if (r.frequency === 'monthly' && isOpen) {
      monthlySeries.add(r.seriesId || `${r.type || 'receivable'}:${r.projectTitle}`);
    }
    if (!isOpen) continue;
    const isFutureMonth = r.dueDate > endOfCurrentMonthStr;
    if (r.type === 'payable') {
      if (isFutureMonth) {
        scheduledPayablesAmount += r.amount || 0;
        scheduledPayablesCount += 1;
      } else {
        openPayablesAmount += r.amount || 0;
        openPayablesCount += 1;
      }
    } else {
      if (isFutureMonth) {
        scheduledReceivablesAmount += r.amount || 0;
        scheduledReceivablesCount += 1;
      } else {
        openReceivablesAmount += r.amount || 0;
        openReceivablesCount += 1;
      }
    }
  }

  let loansGivenRemaining = 0;
  let loansTakenRemaining = 0;
  let openLoansCount = 0;

  for (const l of loans) {
    const remaining = Math.max(0, (l.principalAmount || 0) - (l.paidAmount || 0));
    if (l.status !== 'settled' && remaining > 0) {
      openLoansCount += 1;
      if (l.direction === 'given') loansGivenRemaining += remaining;
      else loansTakenRemaining += remaining;
    }
  }

  let totalReceived = 0;
  let totalPaid = 0;
  let extraTransactionsCount = 0;

  for (const t of transactions) {
    if (!t.reminderId) extraTransactionsCount += 1;
    if (t.type === 'income' || t.type === 'deposit') totalReceived += t.amount || 0;
    else if (t.type === 'expense') totalPaid += t.amount || 0;
  }

  const totalOwedToYou = openReceivablesAmount + loansGivenRemaining;
  const totalYouOwe = openPayablesAmount + loansTakenRemaining;
  const netStanding = totalOwedToYou - totalYouOwe;

  const candidateDates: string[] = [
    ...reminders.map((r) => r.collectedAt || r.dueDate),
    ...transactions.map((t) => t.date),
    ...loans.map((l) => l.takenOrGivenDate),
  ].filter(Boolean);
  candidateDates.sort((a, b) => b.localeCompare(a));

  return {
    person,
    reminders,
    transactions,
    loans,
    openReceivablesAmount,
    openPayablesAmount,
    openReceivablesCount,
    openPayablesCount,
    scheduledReceivablesAmount,
    scheduledPayablesAmount,
    scheduledReceivablesCount,
    scheduledPayablesCount,
    monthlyPlansCount: monthlySeries.size,
    loansGivenRemaining,
    loansTakenRemaining,
    openLoansCount,
    totalOwedToYou,
    totalYouOwe,
    netStanding,
    totalReceived,
    totalPaid,
    extraTransactionsCount,
    lastActivityDate: candidateDates[0] || '',
  };
}
