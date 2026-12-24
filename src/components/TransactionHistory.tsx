import { FileImage, Trash2 } from 'lucide-react';
import { LedgerAccount, LedgerTransaction } from '../types/ledger';
import { formatDate, formatMoney } from '../utils/ledger';

interface TransactionHistoryProps {
  account: LedgerAccount | null;
  onViewReceipt: (tx: LedgerTransaction) => void;
  onRequestDeleteTx: (tx: LedgerTransaction, index: number) => void;
}

function txLabel(type: LedgerTransaction['type']): { text: string; prefix: string; colorClass: string } {
  if (type === 'minus') {
    return { text: 'Money subtracted', prefix: '−', colorClass: 'text-[#ff788d]' };
  }
  if (type === 'opening') {
    return { text: 'Opening balance', prefix: '+', colorClass: 'text-[#91d6ff]' };
  }
  return { text: 'Money added', prefix: '+', colorClass: 'text-[#42d392]' };
}

export function TransactionHistory({
  account,
  onViewReceipt,
  onRequestDeleteTx,
}: TransactionHistoryProps) {
  const history = account?.history ?? [];

  return (
    <section className="rounded-2xl border border-[#22324c] bg-[#101b2e]">
      <div className="flex items-center justify-between gap-4 border-b border-[#1d2c44] px-5 py-3.5">
        <h3 className="text-sm font-semibold text-[#f3f7ff]">Transaction history</h3>
        <span className="text-xs text-[#91a4c4] tabular-nums">
          {history.length} {history.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {!account ? (
        <div className="px-5 py-10 text-center text-sm text-[#8fa2c2]">
          Select an account to view its recorded transactions.
        </div>
      ) : history.length === 0 ? (
        <div className="px-5 py-10 text-center text-sm text-[#8fa2c2]">
          No transactions yet. Use the calculator above to record the first entry.
        </div>
      ) : (
        <ul className="divide-y divide-[#1b2940]">
          {history.map((entry, index) => {
            const meta = txLabel(entry.type);
            return (
              <li
                key={entry.id}
                className="group flex flex-col gap-2.5 px-4 py-3.5 transition-colors hover:bg-[#142239] sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className={`font-mono text-sm font-semibold tabular-nums ${meta.colorClass}`}>
                      {meta.prefix}
                      {formatMoney(entry.amount)}
                    </span>
                    <span className="text-xs text-[#8196b8]">{meta.text}</span>
                  </div>
                  <p className="mt-0.5 truncate text-sm text-[#d6e2f5]">
                    {entry.note || 'Transaction'}
                  </p>
                  <p className="mt-0.5 truncate font-mono text-[11px] text-[#6f83a4] tabular-nums">
                    {entry.id} · Prev: {formatMoney(entry.previousBalance)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-2.5 sm:justify-end">
                  <div className="text-left sm:text-right">
                    <p className="font-mono text-xs font-semibold text-[#f5c75e] tabular-nums">
                      Balance: {formatMoney(entry.balanceAfter)}
                    </p>
                    <p className="mt-0.5 text-xs text-[#8196b8] tabular-nums">
                      {formatDate(entry.date)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onViewReceipt(entry)}
                      title="View or download receipt JPG"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#263b5a] bg-[#14253e] px-2.5 text-xs font-semibold text-[#8ed0ff] transition-colors hover:bg-[#1c3456] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
                    >
                      <FileImage className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">Receipt</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRequestDeleteTx(entry, index)}
                      aria-label={`Remove transaction of ${formatMoney(entry.amount)}`}
                      title="Remove entry"
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-[#6f83a4] opacity-75 transition-colors hover:bg-[#3c202b] hover:text-[#ff9cad] hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff788d]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
