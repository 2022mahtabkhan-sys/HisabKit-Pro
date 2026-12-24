import { ChangeEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, FileSpreadsheet, Plus, Search, Upload, X } from 'lucide-react';
import { CalculatorPanel } from './components/CalculatorPanel';
import { AddAccountModal, ConfirmModal, EditAccountModal } from './components/LedgerModals';
import { ReceiptModal } from './components/ReceiptModal';
import { StatementModal } from './components/StatementModal';
import { TransactionHistory } from './components/TransactionHistory';
import {
  AccountRole,
  CalculatorOperator,
  LedgerAccount,
  LedgerState,
  LedgerTransaction,
  RoleFilter,
  ToastMessage,
} from './types/ledger';
import {
  exportLedgerCsv,
  exportLedgerJson,
  formatMoney,
  formatNumber,
  isValidLedgerState,
  loadLedgerState,
  makeId,
  makeTransactionId,
  normalizeLedgerState,
  recalculateAccountBalance,
  roundCurrency,
  saveLedgerState,
  saveSafetySnapshot,
} from './utils/ledger';

function countTransactions(state: LedgerState): number {
  return state.contacts.reduce((sum, acc) => sum + acc.history.length, 0);
}

export default function App() {
  const [state, setState] = useState<LedgerState>(() => loadLedgerState());
  const [activeId, setActiveId] = useState<string | null>(() => state.contacts[0]?.id ?? null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  // Calculator state
  const [operator, setOperator] = useState<CalculatorOperator>('+');
  const [operand, setOperand] = useState('');
  const [calculatedExpression, setCalculatedExpression] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [calcError, setCalcError] = useState<string | null>(null);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editingAccount, setEditingAccount] = useState<LedgerAccount | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LedgerAccount | null>(null);
  const [deleteTxTarget, setDeleteTxTarget] = useState<{
    accountId: string;
    tx: LedgerTransaction;
    index: number;
  } | null>(null);
  const [pendingImport, setPendingImport] = useState<LedgerState | null>(null);
  const [statementOpen, setStatementOpen] = useState(false);
  const [receiptTarget, setReceiptTarget] = useState<{
    account: LedgerAccount;
    tx: LedgerTransaction;
  } | null>(null);

  // Toasts & refs
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const stateRef = useRef(state);

  const showToast = useCallback((kind: ToastMessage['kind'], text: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ id: Date.now(), kind, text });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 3600);
  }, []);

  useEffect(() => {
    stateRef.current = state;
    const saved = saveLedgerState(state);
    if (!saved) {
      showToast('error', 'Browser storage is full or blocked. Export a JSON backup to save your data.');
    }
  }, [state, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Filtering
  const filteredAccounts = useMemo(() => {
    const queryText = search.trim().toLowerCase();
    return state.contacts.filter((account) => {
      if (roleFilter !== 'all' && account.role !== roleFilter) return false;
      if (queryText && !account.name.toLowerCase().includes(queryText)) return false;
      return true;
    });
  }, [state.contacts, search, roleFilter]);

  useEffect(() => {
    if (!filteredAccounts.some((account) => account.id === activeId)) {
      setActiveId(filteredAccounts[0]?.id ?? null);
      setOperand('');
      setCalculatedExpression(null);
      setCalcError(null);
    }
  }, [filteredAccounts, activeId]);

  const activeAccount = useMemo(
    () => state.contacts.find((account) => account.id === activeId) ?? null,
    [state.contacts, activeId]
  );

  const totals = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    let receivableCount = 0;
    let payableCount = 0;

    state.contacts.forEach((account) => {
      const amount = Number(account.balance) || 0;
      if (account.role === 'receivable') {
        receivable += amount;
        receivableCount += 1;
      } else {
        payable += amount;
        payableCount += 1;
      }
    });

    return {
      receivable: roundCurrency(receivable),
      payable: roundCurrency(payable),
      net: roundCurrency(receivable - payable),
      receivableCount,
      payableCount,
    };
  }, [state.contacts]);

  // Calculator handlers
  const resetCalculator = useCallback(() => {
    setOperator('+');
    setOperand('');
    setCalculatedExpression(null);
    setCalcError(null);
  }, []);

  const selectAccount = useCallback(
    (id: string) => {
      setActiveId(id);
      resetCalculator();
      setNote('');
    },
    [resetCalculator]
  );

  const handleSelectOperator = useCallback((nextOp: '+' | '-') => {
    setOperator(nextOp);
    setCalculatedExpression(null);
    setCalcError(null);
  }, []);

  const handleAppendDigit = useCallback((digit: string) => {
    setCalculatedExpression(null);
    setCalcError(null);
    setOperand((prev) => {
      if (digit === '.') {
        if (prev.includes('.')) return prev;
        return prev === '' ? '0.' : `${prev}.`;
      }
      if (prev.includes('.')) {
        const [, decimals] = prev.split('.');
        if (decimals.length >= 2) return prev;
      }
      if (prev.length >= 14) return prev;
      if (prev === '0' && (digit === '0' || digit === '00')) return '0';
      if (prev === '0' && digit !== '.') return digit;
      return `${prev}${digit}`;
    });
  }, []);

  const handleBackspace = useCallback(() => {
    setCalculatedExpression(null);
    setCalcError(null);
    setOperand((prev) => prev.slice(0, -1));
  }, []);

  const handleEquals = useCallback(() => {
    if (!activeAccount || !operand || operand === '.') return;
    const value = Number(operand);
    if (!Number.isFinite(value)) return;
    const op = operator ?? '+';
    const nextBalance = roundCurrency(activeAccount.balance + (op === '-' ? -value : value));
    setCalculatedExpression(
      `${formatNumber(activeAccount.balance)} ${op === '-' ? '−' : '+'} ${formatNumber(value)} = ${formatNumber(nextBalance)}`
    );
  }, [activeAccount, operand, operator]);

  const handleSaveTransaction = useCallback(() => {
    if (!activeAccount) return;
    const numeric = operand === '' || operand === '.' ? 0 : Number(operand);
    if (!Number.isFinite(numeric) || numeric <= 0) {
      setCalcError('Enter an amount greater than zero before saving.');
      return;
    }

    const op = operator ?? '+';
    const previousBalance = roundCurrency(activeAccount.balance);
    const nextBalance = roundCurrency(previousBalance + (op === '-' ? -numeric : numeric));
    if (nextBalance < 0) {
      setCalcError(
        `Cannot save a negative balance. Maximum deduction is ${formatMoney(previousBalance)}.`
      );
      return;
    }

    const delta = roundCurrency(nextBalance - previousBalance);
    const trimmedNote = note.trim() || (delta < 0 ? 'Repayment / deduction' : 'Amount added');
    const newTx: LedgerTransaction = {
      id: makeTransactionId(),
      type: delta < 0 ? 'minus' : 'plus',
      amount: roundCurrency(Math.abs(delta)),
      previousBalance,
      balanceAfter: nextBalance,
      note: trimmedNote,
      date: new Date().toISOString(),
    };

    const updatedAccount: LedgerAccount = {
      ...activeAccount,
      balance: nextBalance,
      history: [newTx, ...activeAccount.history],
    };

    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((contact) =>
        contact.id === activeAccount.id ? updatedAccount : contact
      ),
    }));
    setNote('');
    resetCalculator();

    // Automatically open high-DPI JPG receipt for viewing, downloading, or sharing
    setReceiptTarget({ account: updatedAccount, tx: newTx });
    showToast(
      'success',
      `${delta < 0 ? 'Deducted' : 'Added'} ${formatMoney(Math.abs(delta))} for ${activeAccount.name}.`
    );
  }, [activeAccount, operand, operator, note, resetCalculator, showToast]);

  const handleCreateAccount = useCallback(
    (name: string, role: AccountRole, openingBalance: number) => {
      const normalizedOpening = roundCurrency(openingBalance);
      const createdAt = new Date().toISOString();
      const openingTx: LedgerTransaction | null =
        normalizedOpening > 0
          ? {
              id: makeTransactionId(),
              type: 'opening',
              amount: normalizedOpening,
              previousBalance: 0,
              balanceAfter: normalizedOpening,
              note: 'Opening balance',
              date: createdAt,
            }
          : null;

      const created: LedgerAccount = {
        id: makeId('acc'),
        name,
        role,
        openingBalance: normalizedOpening,
        balance: normalizedOpening,
        createdAt,
        history: openingTx ? [openingTx] : [],
      };

      setState((prev) => ({
        ...prev,
        contacts: [created, ...prev.contacts],
      }));
      setSearch('');
      setRoleFilter('all');
      setActiveId(created.id);
      resetCalculator();
      setNote('');
      showToast('success', `Created account for ${name}.`);
    },
    [resetCalculator, showToast]
  );

  const handleSaveAccountEdit = useCallback(
    (id: string, name: string, role: AccountRole) => {
      setState((prev) => ({
        ...prev,
        contacts: prev.contacts.map((contact) =>
          contact.id === id ? { ...contact, name, role } : contact
        ),
      }));
      showToast('success', `Updated account "${name}".`);
    },
    [showToast]
  );

  const handleSwitchActiveRole = useCallback(() => {
    if (!activeAccount) return;
    const nextRole: AccountRole = activeAccount.role === 'receivable' ? 'payable' : 'receivable';
    handleSaveAccountEdit(activeAccount.id, activeAccount.name, nextRole);
  }, [activeAccount, handleSaveAccountEdit]);

  const handleConfirmDeleteAccount = useCallback(() => {
    if (!deleteTarget) return;
    saveSafetySnapshot(stateRef.current, `before_delete_account_${deleteTarget.id}`);
    const removedName = deleteTarget.name;
    const removedId = deleteTarget.id;

    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.filter((contact) => contact.id !== removedId),
    }));
    setDeleteTarget(null);
    resetCalculator();
    setNote('');
    showToast('info', `Deleted account "${removedName}".`);
  }, [deleteTarget, resetCalculator, showToast]);

  const handleConfirmDeleteTx = useCallback(() => {
    if (!deleteTxTarget) return;
    saveSafetySnapshot(stateRef.current, `before_delete_tx_${deleteTxTarget.tx.id}`);
    setState((prev) => ({
      ...prev,
      contacts: prev.contacts.map((contact) => {
        if (contact.id !== deleteTxTarget.accountId) return contact;
        const remaining = contact.history.filter((_, idx) => idx !== deleteTxTarget.index);
        const { balance, history } = recalculateAccountBalance(remaining);
        return { ...contact, balance, history };
      }),
    }));
    setDeleteTxTarget(null);
    resetCalculator();
    showToast('info', 'Transaction removed and running balances recalculated.');
  }, [deleteTxTarget, resetCalculator, showToast]);

  const handleExportJson = useCallback(() => {
    exportLedgerJson(state);
    showToast('success', 'JSON backup downloaded.');
  }, [state, showToast]);

  const handleExportCsv = useCallback(() => {
    exportLedgerCsv(state);
    showToast('success', 'CSV ledger downloaded.');
  }, [state, showToast]);

  const handleFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = '';
      if (!file) return;

      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed: unknown = JSON.parse(String(reader.result || ''));
          if (!isValidLedgerState(parsed)) {
            throw new Error('Invalid format');
          }
          setPendingImport(normalizeLedgerState(parsed));
        } catch {
          showToast('error', 'Import failed. Please select a valid HisabKit Pro JSON backup.');
        }
      };
      reader.onerror = () => showToast('error', 'Could not read the selected file.');
      reader.readAsText(file);
    },
    [showToast]
  );

  const handleConfirmImport = useCallback(() => {
    if (!pendingImport) return;
    saveSafetySnapshot(stateRef.current, 'before_json_import');
    setState(pendingImport);
    setActiveId(pendingImport.contacts[0]?.id ?? null);
    setSearch('');
    setRoleFilter('all');
    resetCalculator();
    setNote('');
    const importedCount = pendingImport.contacts.length;
    setPendingImport(null);
    showToast('success', `Restored ${importedCount} account(s) from JSON backup.`);
  }, [pendingImport, resetCalculator, showToast]);

  const pendingImportTxCount = pendingImport ? countTransactions(pendingImport) : 0;

  return (
    <div className="min-h-screen">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        {/* Top bar */}
        <header className="flex items-center justify-between gap-4 border-b border-[#1d2c44] pb-4">
          <div className="text-xl font-extrabold tracking-tight text-[#f3f7ff] whitespace-nowrap shrink-0">
            HisabKit <span className="text-[#56b8ff]">Pro</span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[#263a59] bg-[#122138] px-3.5 text-sm font-semibold text-[#dce7f8] transition-colors hover:bg-[#1a2f4f] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
            >
              <Download className="h-4 w-4 text-[#9ed5ff]" />
              <span className="hidden sm:inline">Backup</span>
            </button>

            <button
              type="button"
              onClick={() => setAddModalOpen(true)}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-[#1599e6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1ca6f7] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
            >
              <Plus className="h-4 w-4" />
              Add account
            </button>
          </div>
        </header>

        {/* Summary stats row */}
        <section aria-label="Ledger totals" className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-[#22324c] bg-[#101b2e] px-5 py-4">
            <div className="text-xs font-medium text-[#91a4c4]">Total receivable</div>
            <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[#42d392] tabular-nums">
              {formatMoney(totals.receivable)}
            </div>
            <div className="mt-1 text-xs text-[#7c90b2]">
              Money others owe you · {totals.receivableCount}{' '}
              {totals.receivableCount === 1 ? 'account' : 'accounts'}
            </div>
          </div>

          <div className="rounded-2xl border border-[#22324c] bg-[#101b2e] px-5 py-4">
            <div className="text-xs font-medium text-[#91a4c4]">Total payable</div>
            <div className="mt-1.5 font-mono text-2xl font-bold tracking-tight text-[#ff788d] tabular-nums">
              {formatMoney(totals.payable)}
            </div>
            <div className="mt-1 text-xs text-[#7c90b2]">
              Money you owe others · {totals.payableCount}{' '}
              {totals.payableCount === 1 ? 'account' : 'accounts'}
            </div>
          </div>

          <div className="rounded-2xl border border-[#22324c] bg-[#101b2e] px-5 py-4">
            <div className="text-xs font-medium text-[#91a4c4]">Net position</div>
            <div
              className={`mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                totals.net > 0
                  ? 'text-[#42d392]'
                  : totals.net < 0
                    ? 'text-[#ff788d]'
                    : 'text-[#f3f7ff]'
              }`}
            >
              {totals.net < 0 ? '−' : ''}
              {formatMoney(Math.abs(totals.net))}
            </div>
            <div className="mt-1 text-xs text-[#7c90b2]">
              {totals.net > 0
                ? 'Net receivable balance'
                : totals.net < 0
                  ? 'Net payable balance'
                  : 'All accounts balanced'}
            </div>
          </div>
        </section>

        {/* Main 2-column ledger workspace */}
        <main className="mt-5 grid flex-1 grid-cols-1 gap-5 lg:grid-cols-12">
          <aside className="flex flex-col rounded-2xl border border-[#22324c] bg-[#101b2e] lg:col-span-4 lg:self-start">
            <div className="border-b border-[#1d2c44] p-4">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6f83a4]" />
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search people or businesses…"
                  aria-label="Search accounts"
                  className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] py-2.5 pl-9 pr-9 text-sm text-[#f3f7ff] placeholder-[#6c80a2] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-[#8196b8] hover:bg-[#172640] hover:text-[#f3f7ff]"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div
                role="tablist"
                aria-label="Filter accounts by type"
                className="mt-3 grid grid-cols-3 gap-1 rounded-xl bg-[#0b1526] p-1"
              >
                {([
                  { key: 'all', label: 'All' },
                  { key: 'receivable', label: 'Receivable' },
                  { key: 'payable', label: 'Payable' },
                ] as const).map((tab) => {
                  const isActive = roleFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setRoleFilter(tab.key)}
                      className={`h-8 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-[#1c2e4a] text-[#f3f7ff]'
                          : 'text-[#8ea3c3] hover:text-[#e1ecfd]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredAccounts.length === 0 ? (
              <div className="px-4 py-8 text-center text-sm text-[#8196b8]">
                {state.contacts.length === 0
                  ? 'No accounts yet. Click "Add account" to begin.'
                  : 'No accounts match your search or filter.'}
              </div>
            ) : (
              <>
                <div className="flex gap-2 overflow-x-auto p-3 lg:hidden">
                  {filteredAccounts.map((account) => {
                    const isSelected = account.id === activeId;
                    return (
                      <button
                        key={account.id}
                        type="button"
                        onClick={() => selectAccount(account.id)}
                        className={`shrink-0 rounded-xl border px-3.5 py-2 text-left transition-colors whitespace-nowrap ${
                          isSelected
                            ? 'border-[#56b8ff] bg-[#1a3354] text-[#f3f7ff]'
                            : 'border-[#24344f] bg-[#0d182b] text-[#c7d6ec] hover:bg-[#15243e]'
                        }`}
                      >
                        <div className="text-sm font-semibold">{account.name}</div>
                        <div
                          className={`font-mono text-xs tabular-nums ${
                            account.role === 'receivable' ? 'text-[#42d392]' : 'text-[#ff788d]'
                          }`}
                        >
                          {formatMoney(account.balance)}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <ul className="hidden max-h-[540px] divide-y divide-[#1b2940] overflow-y-auto lg:block">
                  {filteredAccounts.map((account) => {
                    const isSelected = account.id === activeId;
                    return (
                      <li key={account.id}>
                        <button
                          type="button"
                          onClick={() => selectAccount(account.id)}
                          className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ${
                            isSelected ? 'bg-[#192d4b]' : 'hover:bg-[#142238]'
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <div
                              className={`truncate text-sm font-semibold ${
                                isSelected ? 'text-white' : 'text-[#dce7f8]'
                              }`}
                            >
                              {account.name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 text-xs text-[#8196b8]">
                              <span
                                className={
                                  account.role === 'receivable'
                                    ? 'text-[#42d392]'
                                    : 'text-[#ff788d]'
                                }
                              >
                                {account.role === 'receivable' ? 'Receivable' : 'Payable'}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {account.history.length}{' '}
                                {account.history.length === 1 ? 'entry' : 'entries'}
                              </span>
                            </div>
                          </div>

                          <div
                            className={`shrink-0 font-mono text-sm font-semibold tabular-nums ${
                              account.role === 'receivable' ? 'text-[#42d392]' : 'text-[#ff788d]'
                            }`}
                          >
                            {formatMoney(account.balance)}
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </aside>

          <div className="min-w-0 space-y-5 lg:col-span-8">
            <CalculatorPanel
              account={activeAccount}
              operator={operator}
              operand={operand}
              calculatedExpression={calculatedExpression}
              note={note}
              error={calcError}
              onSelectOperator={handleSelectOperator}
              onAppendDigit={handleAppendDigit}
              onBackspace={handleBackspace}
              onClear={resetCalculator}
              onEquals={handleEquals}
              onNoteChange={setNote}
              onSaveTransaction={handleSaveTransaction}
              onSwitchRole={handleSwitchActiveRole}
              onEditAccount={() => {
                if (activeAccount) setEditingAccount(activeAccount);
              }}
              onOpenStatement={() => {
                if (activeAccount) setStatementOpen(true);
              }}
              onDeleteAccount={() => {
                if (activeAccount) setDeleteTarget(activeAccount);
              }}
              onAddAccount={() => setAddModalOpen(true)}
            />

            <TransactionHistory
              account={activeAccount}
              onViewReceipt={(tx) => {
                if (activeAccount) {
                  setReceiptTarget({ account: activeAccount, tx });
                }
              }}
              onRequestDeleteTx={(tx, index) => {
                if (!activeAccount) return;
                setDeleteTxTarget({ accountId: activeAccount.id, tx, index });
              }}
            />
          </div>
        </main>

        {/* Footer backup & export bar */}
        <footer className="mt-7 border-t border-[#1d2c44] pt-5">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <p className="text-xs text-[#7f93b5]">
              All records are stored free and locally on this device. Export JSON backups regularly to keep copies safe.
            </p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#263650] bg-[#122036] px-3 text-xs font-semibold text-[#d2dff4] hover:bg-[#1b2d4a] whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON backup
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#263650] bg-[#122036] px-3 text-xs font-semibold text-[#d2dff4] hover:bg-[#1b2d4a] whitespace-nowrap"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#263650] bg-[#122036] px-3 text-xs font-semibold text-[#d2dff4] hover:bg-[#1b2d4a] whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                Import backup
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>
        </footer>
      </div>

      {/* Modals */}
      <AddAccountModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        onCreate={handleCreateAccount}
      />

      <EditAccountModal
        account={editingAccount}
        onClose={() => setEditingAccount(null)}
        onSave={handleSaveAccountEdit}
      />

      <ReceiptModal
        open={Boolean(receiptTarget)}
        account={receiptTarget?.account ?? null}
        tx={receiptTarget?.tx ?? null}
        onClose={() => setReceiptTarget(null)}
        onNotify={showToast}
      />

      <StatementModal
        open={statementOpen}
        account={activeAccount}
        onClose={() => setStatementOpen(false)}
        onNotify={showToast}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete account?"
        description={
          deleteTarget
            ? `“${deleteTarget.name}” and all ${deleteTarget.history.length} transaction(s) will be permanently deleted from this device. Export a JSON backup first if you may need these records.`
            : ''
        }
        confirmLabel="Delete permanently"
        tone="danger"
        onConfirm={handleConfirmDeleteAccount}
        onClose={() => setDeleteTarget(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTxTarget)}
        title="Remove transaction?"
        description={
          deleteTxTarget
            ? `Remove this entry of ${formatMoney(deleteTxTarget.tx.amount)} (${deleteTxTarget.tx.note || 'Transaction'})? Running balances will recalculate automatically.`
            : ''
        }
        confirmLabel="Remove entry"
        tone="danger"
        onConfirm={handleConfirmDeleteTx}
        onClose={() => setDeleteTxTarget(null)}
      />

      <ConfirmModal
        open={Boolean(pendingImport)}
        title="Import JSON backup?"
        description={
          pendingImport
            ? `Warning: Importing this backup will replace your current ${state.contacts.length} account(s) on this device with ${pendingImport.contacts.length} account(s) and ${pendingImportTxCount} transaction(s) from the backup file.`
            : ''
        }
        confirmLabel="Replace & restore"
        tone="primary"
        onConfirm={handleConfirmImport}
        onClose={() => setPendingImport(null)}
      />

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-sm font-medium shadow-xl transition-opacity ${
            toast.kind === 'error'
              ? 'border-[#8f384e] bg-[#3a1a25] text-[#ffc7d1]'
              : toast.kind === 'success'
                ? 'border-[#276b56] bg-[#13352e] text-[#9ff0c8]'
                : 'border-[#2e486f] bg-[#142540] text-[#dce8fa]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}
