import type {
  Transaction,
  PaymentReminder,
  Category,
  Wallet,
  SavingsGoal,
  SimpleSaving,
  LoanRecord,
  Person,
  AppSettings,
} from '@/types';

export interface SyncSnapshot {
  transactions: Transaction[];
  reminders: PaymentReminder[];
  categories: Category[];
  wallets: Wallet[];
  savingsGoals: SavingsGoal[];
  simpleSavings: SimpleSaving[];
  loans: LoanRecord[];
  people?: Person[];
  settings: AppSettings;
  tombstones?: Record<string, string>;
  updatedAt?: string;
}

type CollectionName =
  | 'transactions'
  | 'reminders'
  | 'categories'
  | 'wallets'
  | 'savingsGoals'
  | 'simpleSavings'
  | 'loans'
  | 'people';

const COLLECTIONS: CollectionName[] = [
  'transactions',
  'reminders',
  'categories',
  'wallets',
  'savingsGoals',
  'simpleSavings',
  'loans',
  'people',
];

interface Identified {
  id: string;
  updatedAt?: string;
  createdAt?: string;
}

export function tombstoneKey(collection: string, id: string): string {
  return `${collection}:${id}`;
}

function timeOf(value?: string): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

function versionOf(item: Identified, fallback?: string): number {
  return timeOf(item.updatedAt) || timeOf(item.createdAt) || timeOf(fallback);
}

function walletEffect(tx: Transaction): Record<string, number> {
  const effect: Record<string, number> = {};
  if (tx.type === 'transfer') {
    if (tx.walletId) effect[tx.walletId] = (effect[tx.walletId] || 0) - tx.amount;
    if (tx.toWalletId) effect[tx.toWalletId] = (effect[tx.toWalletId] || 0) + tx.amount;
    return effect;
  }
  if (!tx.walletId) return effect;
  const sign = tx.type === 'income' || tx.type === 'deposit' ? 1 : -1;
  effect[tx.walletId] = sign * tx.amount;
  return effect;
}

function addEffects(
  target: Map<string, number>,
  effect: Record<string, number>,
  sign: number
): void {
  for (const [walletId, amount] of Object.entries(effect)) {
    target.set(walletId, (target.get(walletId) || 0) + sign * amount);
  }
}

interface ListMerge<T extends Identified> {
  list: T[];
  localDelta: boolean;
  remoteDelta: boolean;
  added: T[];
  removed: T[];
  updated: Array<{ from: T; to: T }>;
}

function mergeList<T extends Identified>(
  name: CollectionName,
  local: T[] | undefined,
  remote: T[] | undefined,
  tombstones: Record<string, string>,
  localFallback?: string,
  remoteFallback?: string
): ListMerge<T> {
  const localList = Array.isArray(local) ? local : [];
  const remoteList = Array.isArray(remote) ? remote : [];
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

  const localMap = new Map(localList.map((item) => [item.id, item]));
  const remoteMap = new Map(remoteList.map((item) => [item.id, item]));

  const ids: string[] = [];
  for (const item of localList) ids.push(item.id);
  for (const item of remoteList) if (!localMap.has(item.id)) ids.push(item.id);

  const result: ListMerge<T> = {
    list: [],
    localDelta: false,
    remoteDelta: false,
    added: [],
    removed: [],
    updated: [],
  };

  for (const id of ids) {
    const localItem = localMap.get(id);
    const remoteItem = remoteMap.get(id);
    const deletedAt = timeOf(tombstones[tombstoneKey(name, id)]);

    let winner: T | undefined;
    if (localItem && remoteItem) {
      const localVersion = versionOf(localItem, localFallback);
      const remoteVersion = versionOf(remoteItem, remoteFallback);
      winner = remoteVersion > localVersion ? remoteItem : localItem;
      if (winner !== localItem && !same(winner, localItem)) {
        result.updated.push({ from: localItem, to: winner });
      }
    } else {
      winner = localItem || remoteItem;
    }

    if (!winner) continue;

    if (deletedAt && deletedAt >= versionOf(winner, localItem ? localFallback : remoteFallback)) {
      if (localItem) {
        result.removed.push(localItem);
        result.localDelta = true;
      }
      if (remoteItem) {
        result.remoteDelta = true;
      }
      continue;
    }

    result.list.push(winner);

    if (!remoteItem || !same(winner, remoteItem)) {
      result.remoteDelta = true;
    }
    if (!localItem) {
      result.localDelta = true;
      result.added.push(winner);
    } else if (!same(winner, localItem)) {
      result.localDelta = true;
    }
  }

  return result;
}

function chooseSettings(
  local: AppSettings | undefined,
  remote: AppSettings | undefined,
  localTime: number,
  remoteTime: number
): AppSettings {
  if (!local) return remote as AppSettings;
  if (!remote) return local;

  const winner = remoteTime > localTime ? { ...local, ...remote } : { ...remote, ...local };

  // Never let a sync silently disable the app PIN: keep whichever side has one.
  if (!winner.passcodeHash) {
    const locked = [local, remote].find((s) => s.passcodeHash);
    if (locked) {
      winner.passcodeHash = locked.passcodeHash;
      winner.isLockEnabled = locked.isLockEnabled;
    }
  }
  if (!winner.biometricCredentialId) {
    const bio = [local, remote].find((s) => s.biometricCredentialId);
    if (bio?.biometricCredentialId) {
      winner.biometricCredentialId = bio.biometricCredentialId;
      winner.enableBiometrics = bio.enableBiometrics;
    }
  }

  return winner;
}

export interface MergeResult {
  merged: SyncSnapshot;
  localChanged: boolean;
  remoteChanged: boolean;
}

/**
 * Unions two device snapshots instead of letting one overwrite the other.
 * Records are matched by id, the newer copy wins per record, deletions are
 * honoured through tombstones, and wallet balances absorb the net effect of
 * the transactions that only the other device had.
 */
export function mergeSnapshots(
  local: SyncSnapshot,
  remote: SyncSnapshot
): MergeResult {
  const tombstones: Record<string, string> = {};
  for (const source of [remote.tombstones, local.tombstones]) {
    if (!source) continue;
    for (const [key, at] of Object.entries(source)) {
      if (!tombstones[key] || timeOf(at) > timeOf(tombstones[key])) {
        tombstones[key] = at;
      }
    }
  }

  const localTime = timeOf(local.updatedAt);
  const remoteTime = timeOf(remote.updatedAt);

  const merged: SyncSnapshot = {
    transactions: [],
    reminders: [],
    categories: [],
    wallets: [],
    savingsGoals: [],
    simpleSavings: [],
    loans: [],
    people: [],
    settings: chooseSettings(local.settings, remote.settings, localTime, remoteTime),
    tombstones,
    updatedAt: new Date(Math.max(localTime, remoteTime, Date.now())).toISOString(),
  };

  let localChanged = false;
  let remoteChanged = false;

  const results: Partial<Record<CollectionName, ListMerge<Identified>>> = {};

  for (const name of COLLECTIONS) {
    const result = mergeList(
      name,
      (local as any)[name],
      (remote as any)[name],
      tombstones,
      local.updatedAt,
      remote.updatedAt
    );
    (merged as any)[name] = result.list;
    results[name] = result as ListMerge<Identified>;
    localChanged = localChanged || result.localDelta;
    remoteChanged = remoteChanged || result.remoteDelta;
  }

  // Wallet balances: the local balance already counts the local records, so add
  // the net effect of every record the merge added, changed, or removed.
  if ((merged.wallets as Wallet[]).length > 0) {
    const localWallets = new Map((local.wallets || []).map((w) => [w.id, w]));
    const deltas = new Map<string, number>();

    const txMerge = results.transactions as ListMerge<Transaction> | undefined;
    if (txMerge) {
      for (const tx of txMerge.added) addEffects(deltas, walletEffect(tx), 1);
      for (const tx of txMerge.removed) addEffects(deltas, walletEffect(tx), -1);
      for (const { from, to } of txMerge.updated) {
        addEffects(deltas, walletEffect(from), -1);
        addEffects(deltas, walletEffect(to), 1);
      }
    }

    // Simple savings deduct on creation and are never refunded on delete, so only
    // creations carry a wallet effect here.
    const savingsMerge = results.simpleSavings as ListMerge<SimpleSaving> | undefined;
    if (savingsMerge) {
      for (const saving of savingsMerge.added) {
        if (saving.walletId) {
          deltas.set(saving.walletId, (deltas.get(saving.walletId) || 0) - (saving.amount || 0));
        }
      }
    }

    merged.wallets = (merged.wallets as Wallet[]).map((wallet) => {
      const localWallet = localWallets.get(wallet.id);
      if (!localWallet) return wallet;
      const delta = Math.round(deltas.get(wallet.id) || 0);
      if (delta === 0) return wallet;
      return { ...wallet, balance: Math.round((localWallet.balance || 0) + delta) };
    });
  }

  if (JSON.stringify(merged.settings) !== JSON.stringify(remote.settings)) remoteChanged = true;
  if (JSON.stringify(merged.settings) !== JSON.stringify(local.settings)) localChanged = true;
  if (JSON.stringify(merged.tombstones) !== JSON.stringify(remote.tombstones || {})) remoteChanged = true;
  if (JSON.stringify(merged.tombstones) !== JSON.stringify(local.tombstones || {})) localChanged = true;

  return { merged, localChanged, remoteChanged };
}

export function snapshotHasData(snapshot: Partial<SyncSnapshot> | null | undefined): boolean {
  if (!snapshot) return false;
  return Boolean(
    (snapshot.transactions?.length || 0) > 0 ||
      (snapshot.reminders?.length || 0) > 0 ||
      (snapshot.simpleSavings?.length || 0) > 0 ||
      (snapshot.loans?.length || 0) > 0 ||
      (snapshot.people?.length || 0) > 0 ||
      (snapshot.savingsGoals || []).some((g) => (g.currentAmount || 0) > 0) ||
      (snapshot.wallets || []).some((w) => (w.balance || 0) !== 0)
  );
}
