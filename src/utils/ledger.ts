import {
  AccountSummaryMetrics,
  LedgerAccount,
  LedgerState,
  LedgerTransaction,
  TransactionType,
} from '../types/ledger';

export const STORAGE_KEY = 'hisabkit_pro_v2';
export const SAFETY_SNAPSHOT_KEY = 'hisabkit_pro_safety_snapshot_v1';

const amountFormatter = new Intl.NumberFormat('en-PK', {
  maximumFractionDigits: 2,
  minimumFractionDigits: 0,
});

export function formatNumber(value: number | string): string {
  const numeric = Number(value);
  return amountFormatter.format(Number.isFinite(numeric) ? numeric : 0);
}

export function formatMoney(value: number | string): string {
  return `Rs ${formatNumber(value)}`;
}

export function formatDate(isoString: string): string {
  try {
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return String(isoString || '');
    return parsed.toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return String(isoString || '');
  }
}

export function formatDateOnly(isoString: string): string {
  try {
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return String(isoString || '');
    return parsed.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  } catch {
    return String(isoString || '');
  }
}

export function formatTimeOnly(isoString: string): string {
  try {
    const parsed = new Date(isoString);
    if (Number.isNaN(parsed.getTime())) return '';
    return parsed.toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '';
  }
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export function makeTransactionId(): string {
  const now = new Date();
  const stamp = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('');
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  const seq = String(now.getTime()).slice(-4);
  return `TX-${stamp}-${seq}${rand}`;
}

export function createEmptyState(): LedgerState {
  return { version: 2, contacts: [] };
}

function normalizeTransactionType(raw: unknown): TransactionType {
  if (raw === 'opening' || raw === 'minus' || raw === 'plus') return raw;
  return 'plus';
}

export function isValidLedgerState(candidate: unknown): candidate is LedgerState {
  if (!candidate || typeof candidate !== 'object') return false;
  const obj = candidate as { contacts?: unknown };
  if (!Array.isArray(obj.contacts)) return false;

  return obj.contacts.every((contact) => {
    if (!contact || typeof contact !== 'object') return false;
    const c = contact as Record<string, unknown>;
    if (typeof c.id !== 'string' || typeof c.name !== 'string') return false;
    if (c.role !== 'receivable' && c.role !== 'payable') return false;
    if (!Number.isFinite(Number(c.balance))) return false;
    if (!Array.isArray(c.history)) return false;

    return c.history.every((entry) => {
      if (!entry || typeof entry !== 'object') return false;
      const h = entry as Record<string, unknown>;
      return Number.isFinite(Number(h.amount));
    });
  });
}

function normalizeAccountHistory(rawHistory: unknown[]): LedgerTransaction[] {
  return rawHistory.map((item) => {
    const entry = (item || {}) as Record<string, unknown>;
    const type = normalizeTransactionType(entry.type);
    const amount = roundCurrency(Math.abs(Number(entry.amount) || 0));
    const balanceAfter = roundCurrency(
      Number.isFinite(Number(entry.balanceAfter)) ? Number(entry.balanceAfter) : 0
    );
    const fallbackPrev =
      type === 'opening'
        ? 0
        : type === 'minus'
          ? roundCurrency(balanceAfter + amount)
          : roundCurrency(balanceAfter - amount);
    const previousBalance = Number.isFinite(Number(entry.previousBalance))
      ? roundCurrency(Number(entry.previousBalance))
      : Math.max(0, fallbackPrev);

    return {
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : makeTransactionId(),
      type,
      amount,
      previousBalance,
      balanceAfter,
      note: typeof entry.note === 'string' ? entry.note : 'Transaction',
      date: typeof entry.date === 'string' ? entry.date : new Date().toISOString(),
    };
  });
}

export function normalizeLedgerState(raw: LedgerState): LedgerState {
  return {
    version: 2,
    contacts: raw.contacts.map((contact) => {
      const c = contact as unknown as Record<string, unknown>;
      const history = normalizeAccountHistory(Array.isArray(contact.history) ? contact.history : []);
      const oldestTx = history.length > 0 ? history[history.length - 1] : null;
      const inferredOpening =
        Number.isFinite(Number(c.openingBalance))
          ? roundCurrency(Number(c.openingBalance))
          : oldestTx && oldestTx.type === 'opening'
            ? oldestTx.amount
            : 0;
      const inferredCreatedAt =
        typeof c.createdAt === 'string' && c.createdAt
          ? c.createdAt
          : oldestTx?.date || new Date().toISOString();

      return {
        id: contact.id,
        name: contact.name.trim() || 'Untitled account',
        role: contact.role,
        openingBalance: inferredOpening,
        balance: roundCurrency(Number(contact.balance) || 0),
        createdAt: inferredCreatedAt,
        history,
      };
    }),
  };
}

export function loadLedgerState(): LedgerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed: unknown = JSON.parse(raw);
    if (isValidLedgerState(parsed)) {
      return normalizeLedgerState(parsed);
    }
  } catch {
    // Unavailable or malformed localStorage falls back cleanly.
  }
  return createEmptyState();
}

export function saveLedgerState(state: LedgerState): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function saveSafetySnapshot(state: LedgerState, reason: string): void {
  try {
    window.localStorage.setItem(
      SAFETY_SNAPSHOT_KEY,
      JSON.stringify({
        reason,
        savedAt: new Date().toISOString(),
        state,
      })
    );
  } catch {
    // Best-effort local snapshot before destructive or restore actions.
  }
}

export function recalculateAccountBalance(historyNewestFirst: LedgerTransaction[]): {
  balance: number;
  history: LedgerTransaction[];
} {
  const chronological = [...historyNewestFirst].reverse();
  let running = 0;
  const recalculated = chronological.map((entry) => {
    const previousBalance = roundCurrency(running);
    if (entry.type === 'minus') {
      running = roundCurrency(running - entry.amount);
    } else {
      running = roundCurrency(running + entry.amount);
    }
    return {
      ...entry,
      previousBalance,
      balanceAfter: roundCurrency(running),
    };
  });

  return {
    balance: roundCurrency(running),
    history: recalculated.reverse(),
  };
}

export function computeAccountSummary(account: LedgerAccount): AccountSummaryMetrics {
  let totalAdded = 0;
  let totalSubtracted = 0;
  let openingFromHistory = 0;

  account.history.forEach((tx) => {
    if (tx.type === 'opening') {
      openingFromHistory += tx.amount;
    } else if (tx.type === 'plus') {
      totalAdded += tx.amount;
    } else if (tx.type === 'minus') {
      totalSubtracted += tx.amount;
    }
  });

  const chronological = [...account.history].reverse();
  return {
    openingBalance: roundCurrency(
      openingFromHistory > 0 ? openingFromHistory : account.openingBalance
    ),
    totalAdded: roundCurrency(totalAdded),
    totalSubtracted: roundCurrency(totalSubtracted),
    currentBalance: roundCurrency(account.balance),
    transactionCount: account.history.length,
    firstDate: chronological[0]?.date ?? account.createdAt ?? null,
    lastDate: chronological[chronological.length - 1]?.date ?? null,
  };
}

export function balanceDirectionText(account: LedgerAccount, balanceAmount: number): string {
  const formatted = formatMoney(balanceAmount);
  if (roundCurrency(balanceAmount) === 0) {
    return `${account.name}'s account is settled (Rs 0).`;
  }
  if (account.role === 'receivable') {
    return `${account.name} owes you ${formatted}.`;
  }
  return `You owe ${account.name} ${formatted}.`;
}

export function sanitizeFilename(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'account';
}

function triggerDownload(filename: string, data: string | Blob, mimeType?: string): void {
  const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType || 'text/plain' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadBlob(filename: string, blob: Blob): void {
  triggerDownload(filename, blob);
}

export function exportLedgerJson(state: LedgerState): void {
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    `hisabkit-pro-backup-${stamp}.json`,
    JSON.stringify(state, null, 2),
    'application/json'
  );
}

function escapeCsvCell(value: unknown): string {
  return `"${String(value ?? '').replaceAll('"', '""')}"`;
}

export function buildLedgerCsv(state: LedgerState): string {
  const rows: unknown[][] = [
    [
      'Account ID',
      'Account',
      'Type',
      'Opening Balance',
      'Current Balance',
      'Transaction ID',
      'Date',
      'Time',
      'Transaction Type',
      'Amount',
      'Previous Balance',
      'New Balance',
      'Note',
    ],
  ];

  state.contacts.forEach((account: LedgerAccount) => {
    if (account.history.length === 0) {
      rows.push([
        account.id,
        account.name,
        account.role,
        account.openingBalance,
        account.balance,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'No transactions',
      ]);
      return;
    }
    account.history.forEach((entry) => {
      rows.push([
        account.id,
        account.name,
        account.role,
        account.openingBalance,
        account.balance,
        entry.id,
        formatDateOnly(entry.date),
        formatTimeOnly(entry.date),
        entry.type,
        entry.amount,
        entry.previousBalance,
        entry.balanceAfter,
        entry.note,
      ]);
    });
  });

  return '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function exportLedgerCsv(state: LedgerState): void {
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(`hisabkit-pro-ledger-${stamp}.csv`, buildLedgerCsv(state), 'text/csv;charset=utf-8');
}
