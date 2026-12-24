import { useEffect, useMemo, useState } from 'react';
import { Download, ExternalLink, Loader2, Share2, X } from 'lucide-react';
import { LedgerAccount } from '../types/ledger';
import {
  balanceDirectionText,
  computeAccountSummary,
  downloadBlob,
  formatDateOnly,
  formatMoney,
} from '../utils/ledger';
import {
  GeneratedJpg,
  generateAccountStatementJpg,
  shareJpgImage,
} from '../utils/receiptGenerator';

interface StatementModalProps {
  open: boolean;
  account: LedgerAccount | null;
  onClose: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', text: string) => void;
}

export function StatementModal({
  open,
  account,
  onClose,
  onNotify,
}: StatementModalProps) {
  const [jpg, setJpg] = useState<GeneratedJpg | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const summary = useMemo(
    () => (account ? computeAccountSummary(account) : null),
    [account]
  );

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    let cancelled = false;
    if (!open || !account) {
      setJpg(null);
      setError(null);
      return;
    }

    setIsGenerating(true);
    setError(null);
    generateAccountStatementJpg(account)
      .then((result) => {
        if (!cancelled) setJpg(result);
      })
      .catch(() => {
        if (!cancelled) setError('Could not generate the account statement JPG.');
      })
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, account]);

  if (!open || !account || !summary) return null;

  const whatsappText = encodeURIComponent(
    `HisabKit Pro Account Statement\n` +
      `Account: ${account.name} (${account.role === 'receivable' ? 'Receivable' : 'Payable'})\n` +
      `Opening Balance: ${formatMoney(summary.openingBalance)}\n` +
      `Total Added: +${formatMoney(summary.totalAdded)}\n` +
      `Total Subtracted: −${formatMoney(summary.totalSubtracted)}\n` +
      `Current Outstanding Balance: ${formatMoney(summary.currentBalance)}\n` +
      `Transactions: ${summary.transactionCount}\n` +
      `${balanceDirectionText(account, summary.currentBalance)}`
  );

  const handleDownload = () => {
    if (!jpg) return;
    downloadBlob(jpg.filename, jpg.blob);
    onNotify('success', `Downloaded ${jpg.filename}`);
  };

  const handleShare = async () => {
    if (!jpg) return;
    const outcome = await shareJpgImage(
      jpg,
      `Account Statement — ${account.name}`,
      `Full statement for ${account.name}. Current Balance: ${formatMoney(summary.currentBalance)}.`
    );
    if (outcome === 'shared') {
      onNotify('success', 'Statement JPG shared.');
    } else if (outcome === 'downloaded') {
      onNotify('info', 'Statement JPG downloaded. Attach it directly in WhatsApp.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020711]/85 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Full Account Statement JPG"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#2a3b58] bg-[#101b2e] shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#1f304a] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold tracking-tight text-[#f3f7ff]">
              Full Account Statement — {account.name}
            </h3>
            <p className="mt-0.5 text-xs text-[#8ea3c3] tabular-nums">
              {account.role === 'receivable' ? 'Receivable' : 'Payable'} · {summary.transactionCount}{' '}
              {summary.transactionCount === 1 ? 'transaction' : 'transactions'}
              {summary.firstDate ? ` · Since ${formatDateOnly(summary.firstDate)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close statement dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#91a4c4] transition-colors hover:bg-[#172640] hover:text-[#f3f7ff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-2 gap-3 border-b border-[#1f304a] bg-[#0c1626] px-5 py-3.5 sm:grid-cols-4">
          <div>
            <div className="text-xs text-[#8196b8]">Opening balance</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#9ed5ff] tabular-nums">
              {formatMoney(summary.openingBalance)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8196b8]">Total added</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#42d392] tabular-nums">
              +{formatMoney(summary.totalAdded)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8196b8]">Total subtracted</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#ff788d] tabular-nums">
              −{formatMoney(summary.totalSubtracted)}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#8196b8]">Current balance</div>
            <div className="mt-0.5 font-mono text-sm font-bold text-[#f5c75e] tabular-nums">
              {formatMoney(summary.currentBalance)}
            </div>
          </div>
        </div>

        {/* Preview canvas JPG */}
        <div className="flex-1 overflow-y-auto bg-[#070e1b] p-4 sm:p-6">
          {isGenerating ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-[#91a4c4]">
              <Loader2 className="h-6 w-6 animate-spin text-[#56b8ff]" />
              Building full account statement JPG…
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[#ff788d]/30 bg-[#3c202b]/60 p-6 text-center text-sm text-[#ffb8c5]">
              {error}
            </div>
          ) : jpg ? (
            <div className="mx-auto max-w-[780px] overflow-hidden rounded-xl border border-[#223452] shadow-2xl">
              <img
                src={jpg.dataUrl}
                alt={`Full account statement for ${account.name}`}
                className="block h-auto w-full"
              />
            </div>
          ) : null}
        </div>

        {/* Actions */}
        <div className="border-t border-[#1f304a] bg-[#101b2e] px-5 py-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              disabled={!jpg}
              onClick={handleDownload}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-[#1599e6] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1ca6f7] disabled:opacity-45"
            >
              <Download className="h-4 w-4" />
              Download Full Account Statement (JPG)
            </button>

            <button
              type="button"
              disabled={!jpg}
              onClick={handleShare}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#286d57] bg-[#153b34] px-4 text-sm font-semibold text-[#7de8b4] transition-colors hover:bg-[#1b4b42] disabled:opacity-45"
            >
              <Share2 className="h-4 w-4" />
              Share via WhatsApp / Apps
            </button>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#8ea3c3]">
            <a
              href={`https://wa.me/?text=${whatsappText}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-medium text-[#5ae0a5] hover:underline"
            >
              Open WhatsApp summary message
              <ExternalLink className="h-3 w-3" />
            </a>
            <span>{balanceDirectionText(account, summary.currentBalance)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
