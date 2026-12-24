import { useEffect, useMemo } from 'react';
import { ArrowLeftRight, Delete, FileText, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { CalculatorOperator, LedgerAccount } from '../types/ledger';
import { computeAccountSummary, formatMoney, formatNumber, roundCurrency } from '../utils/ledger';

interface CalculatorPanelProps {
  account: LedgerAccount | null;
  operator: CalculatorOperator;
  operand: string;
  calculatedExpression: string | null;
  note: string;
  error: string | null;
  onSelectOperator: (op: '+' | '-') => void;
  onAppendDigit: (digit: string) => void;
  onBackspace: () => void;
  onClear: () => void;
  onEquals: () => void;
  onNoteChange: (value: string) => void;
  onSaveTransaction: () => void;
  onSwitchRole: () => void;
  onEditAccount: () => void;
  onOpenStatement: () => void;
  onDeleteAccount: () => void;
  onAddAccount: () => void;
}

export function CalculatorPanel({
  account,
  operator,
  operand,
  calculatedExpression,
  note,
  error,
  onSelectOperator,
  onAppendDigit,
  onBackspace,
  onClear,
  onEquals,
  onNoteChange,
  onSaveTransaction,
  onSwitchRole,
  onEditAccount,
  onOpenStatement,
  onDeleteAccount,
  onAddAccount,
}: CalculatorPanelProps) {
  const summary = useMemo(
    () => (account ? computeAccountSummary(account) : null),
    [account]
  );
  const baseBalance = account?.balance ?? 0;
  const activeOp: '+' | '-' = operator ?? '+';
  const parsedOperand = operand === '' || operand === '.' ? 0 : Number(operand);
  const hasPendingOperand = operand !== '' && operand !== '.' && Number.isFinite(parsedOperand) && parsedOperand > 0;
  const previewBalance = account
    ? roundCurrency(baseBalance + (activeOp === '-' ? -parsedOperand : parsedOperand))
    : 0;
  const isNegativePreview = account !== null && previewBalance < 0;
  const delta = account ? roundCurrency(previewBalance - baseBalance) : 0;
  const canSave = Boolean(account && hasPendingOperand && delta !== 0 && !isNegativePreview);

  useEffect(() => {
    if (!account) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTypingField =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isTypingField || event.metaKey || event.ctrlKey || event.altKey) return;

      if (event.key >= '0' && event.key <= '9') {
        event.preventDefault();
        onAppendDigit(event.key);
      } else if (event.key === '.') {
        event.preventDefault();
        onAppendDigit('.');
      } else if (event.key === '+') {
        event.preventDefault();
        onSelectOperator('+');
      } else if (event.key === '-') {
        event.preventDefault();
        onSelectOperator('-');
      } else if (event.key === 'Backspace') {
        event.preventDefault();
        onBackspace();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        onClear();
      } else if (event.key === '=') {
        event.preventDefault();
        onEquals();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [account, onAppendDigit, onBackspace, onClear, onEquals, onSelectOperator]);

  if (!account) {
    return (
      <section className="rounded-2xl border border-[#22324c] bg-[#101b2e] p-8 text-center">
        <h2 className="text-xl font-bold tracking-tight text-[#f3f7ff]">No account selected</h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-[#91a4c4]">
          Add a person or business account to start recording receivable and payable entries with the ledger calculator.
        </p>
        <button
          type="button"
          onClick={onAddAccount}
          className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1599e6] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1ca6f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
        >
          <Plus className="h-4 w-4" />
          Add first account
        </button>
      </section>
    );
  }

  const expressionText = calculatedExpression
    ? calculatedExpression
    : operand
      ? `${formatNumber(baseBalance)} ${activeOp === '-' ? '−' : '+'} ${operand}`
      : 'Current balance';

  const digitBtnClass =
    'flex h-12 sm:h-13 items-center justify-center rounded-xl border border-[#24344f] bg-[#152238] font-mono text-lg font-semibold text-[#f3f7ff] tabular-nums transition-colors duration-150 hover:bg-[#1c2e4a] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]';

  const utilityBtnClass =
    'flex h-12 sm:h-13 items-center justify-center rounded-xl border border-[#283c5c] bg-[#192b47] text-sm font-semibold text-[#9ed5ff] transition-colors duration-150 hover:bg-[#21385c] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]';

  return (
    <section className="rounded-2xl border border-[#22324c] bg-[#101b2e] p-4 sm:p-6">
      {/* Account header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="truncate text-xl font-bold tracking-tight text-[#f3f7ff]">{account.name}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#91a4c4]">
            <span className={account.role === 'receivable' ? 'font-semibold text-[#42d392]' : 'font-semibold text-[#ff788d]'}>
              {account.role === 'receivable' ? 'Receivable · they owe you' : 'Payable · you owe them'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {account.history.length} {account.history.length === 1 ? 'entry' : 'entries'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenStatement}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#2c4f78] bg-[#142c49] px-3 text-xs font-semibold text-[#8ed0ff] transition-colors hover:bg-[#1a3a61] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            <FileText className="h-3.5 w-3.5" />
            Statement JPG
          </button>
          <button
            type="button"
            onClick={onEditAccount}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#263650] bg-[#142238] px-3 text-xs font-semibold text-[#cddbf2] transition-colors hover:bg-[#1c2e4a] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit
          </button>
          <button
            type="button"
            onClick={onSwitchRole}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#263650] bg-[#142238] px-3 text-xs font-semibold text-[#cddbf2] transition-colors hover:bg-[#1c2e4a] whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            Switch type
          </button>
        </div>
      </div>

      {/* Inline account totals summary */}
      {summary && (
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[#1b2b44] pt-3 text-xs text-[#8ea3c3] tabular-nums">
          <span>
            Opening: <strong className="font-mono text-[#cfe0f8]">{formatMoney(summary.openingBalance)}</strong>
          </span>
          <span>
            Added: <strong className="font-mono text-[#42d392]">+{formatMoney(summary.totalAdded)}</strong>
          </span>
          <span>
            Subtracted: <strong className="font-mono text-[#ff788d]">−{formatMoney(summary.totalSubtracted)}</strong>
          </span>
        </div>
      )}

      {/* Balance readout screen */}
      <div className="mt-4 rounded-xl border border-[#253652] bg-[#080f1d] px-4 py-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[#8196b8]">
          <span className="truncate font-mono tabular-nums">{expressionText}</span>
          {hasPendingOperand && (
            <span
              className={`shrink-0 font-mono font-semibold tabular-nums ${
                isNegativePreview
                  ? 'text-[#ff788d]'
                  : activeOp === '-'
                    ? 'text-[#ff9bad]'
                    : 'text-[#5ae0a5]'
              }`}
            >
              {activeOp === '-' ? '−' : '+'}
              {formatNumber(parsedOperand)}
            </span>
          )}
        </div>
        <div
          className={`mt-1.5 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl ${
            isNegativePreview ? 'text-[#ff788d]' : 'text-[#f5c75e]'
          }`}
        >
          {formatMoney(previewBalance)}
        </div>
        {isNegativePreview && (
          <p className="mt-1.5 text-xs text-[#ff9cad]">
            Deduction exceeds the current balance of {formatMoney(baseBalance)}.
          </p>
        )}
      </div>

      {/* Operation selector */}
      <div
        role="group"
        aria-label="Transaction operation"
        className="mt-3 grid grid-cols-2 gap-1.5 rounded-xl bg-[#0b1526] p-1"
      >
        <button
          type="button"
          onClick={() => onSelectOperator('+')}
          aria-pressed={activeOp === '+'}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42d392] ${
            activeOp === '+'
              ? 'bg-[#153b34] text-[#7de8b4]'
              : 'text-[#8ea3c3] hover:bg-[#132037] hover:text-[#e5eefb]'
          }`}
        >
          <Plus className="h-4 w-4" />
          Add amount
        </button>
        <button
          type="button"
          onClick={() => onSelectOperator('-')}
          aria-pressed={activeOp === '-'}
          className={`flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff788d] ${
            activeOp === '-'
              ? 'bg-[#3f202c] text-[#ffa3b3]'
              : 'text-[#8ea3c3] hover:bg-[#132037] hover:text-[#e5eefb]'
          }`}
        >
          <Minus className="h-4 w-4" />
          Subtract / repayment
        </button>
      </div>

      {/* Calculator keypad */}
      <div className="mt-3 grid grid-cols-4 gap-2">
        <button type="button" onClick={() => onAppendDigit('7')} className={digitBtnClass}>
          7
        </button>
        <button type="button" onClick={() => onAppendDigit('8')} className={digitBtnClass}>
          8
        </button>
        <button type="button" onClick={() => onAppendDigit('9')} className={digitBtnClass}>
          9
        </button>
        <button
          type="button"
          onClick={onBackspace}
          aria-label="Backspace"
          className={utilityBtnClass}
        >
          <Delete className="h-4 w-4" />
        </button>

        <button type="button" onClick={() => onAppendDigit('4')} className={digitBtnClass}>
          4
        </button>
        <button type="button" onClick={() => onAppendDigit('5')} className={digitBtnClass}>
          5
        </button>
        <button type="button" onClick={() => onAppendDigit('6')} className={digitBtnClass}>
          6
        </button>
        <button
          type="button"
          onClick={onClear}
          className={utilityBtnClass}
          title="Clear current input (Esc)"
        >
          C
        </button>

        <button type="button" onClick={() => onAppendDigit('1')} className={digitBtnClass}>
          1
        </button>
        <button type="button" onClick={() => onAppendDigit('2')} className={digitBtnClass}>
          2
        </button>
        <button type="button" onClick={() => onAppendDigit('3')} className={digitBtnClass}>
          3
        </button>
        <button
          type="button"
          onClick={onEquals}
          aria-label="Calculate preview"
          className="row-span-2 flex items-center justify-center rounded-xl bg-[#56b8ff] font-mono text-2xl font-bold text-[#07182a] transition-colors duration-150 hover:bg-[#70c4ff] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a8dcff]"
        >
          =
        </button>

        <button type="button" onClick={() => onAppendDigit('0')} className={digitBtnClass}>
          0
        </button>
        <button type="button" onClick={() => onAppendDigit('00')} className={digitBtnClass}>
          00
        </button>
        <button type="button" onClick={() => onAppendDigit('.')} className={digitBtnClass}>
          .
        </button>
      </div>

      {/* Note + actions */}
      <form
        className="mt-4 space-y-2.5"
        onSubmit={(event) => {
          event.preventDefault();
          onSaveTransaction();
        }}
      >
        <input
          type="text"
          maxLength={120}
          value={note}
          onChange={(event) => onNoteChange(event.target.value)}
          placeholder="Description (e.g. cash received, purchase, repayment)"
          aria-label="Transaction description"
          className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] px-3.5 py-2.5 text-sm text-[#f3f7ff] placeholder-[#6c80a2] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
        />

        {error && (
          <p role="alert" className="rounded-lg border border-[#ff788d]/30 bg-[#3c202b]/70 px-3 py-2 text-xs text-[#ffb0be]">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="submit"
            disabled={!canSave}
            className="h-11 rounded-xl border border-[#286d57] bg-[#153b34] px-4 text-sm font-semibold text-[#7de8b4] transition-colors hover:bg-[#1b4a41] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#42d392]"
          >
            Save transaction
          </button>
          <button
            type="button"
            onClick={onDeleteAccount}
            className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border border-[#6e3042] bg-[#361c26] px-4 text-sm font-semibold text-[#ff9cad] transition-colors hover:bg-[#472431] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff788d]"
          >
            <Trash2 className="h-4 w-4" />
            Delete account
          </button>
        </div>
      </form>
    </section>
  );
}
