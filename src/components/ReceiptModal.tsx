import { useEffect, useState } from 'react';
import { Download, ExternalLink, Loader2, Share2, X } from 'lucide-react';
import { LedgerAccount, LedgerTransaction } from '../types/ledger';
import { balanceDirectionText, downloadBlob, formatMoney } from '../utils/ledger';
import {
  GeneratedJpg,
  generateTransactionReceiptJpg,
  shareJpgImage,
} from '../utils/receiptGenerator';

interface ReceiptModalProps {
  open: boolean;
  account: LedgerAccount | null;
  tx: LedgerTransaction | null;
  onClose: () => void;
  onNotify: (kind: 'success' | 'error' | 'info', text: string) => void;
}

export function ReceiptModal({
  open,
  account,
  tx,
  onClose,
  onNotify,
}: ReceiptModalProps) {
  const [jpg, setJpg] = useState<GeneratedJpg | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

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
    if (!open || !account || !tx) {
      setJpg(null);
      setError(null);
      return;
    }

    setIsGenerating(true);
    setError(null);
    generateTransactionReceiptJpg(account, tx)
      .then((result) => {
        if (!cancelled) setJpg(result);
      })
      .catch(() => {
        if (!cancelled) setError('Could not render receipt JPG on this device.');
      })
      .finally(() => {
        if (!cancelled) setIsGenerating(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, account, tx]);

  if (!open || !account || !tx) return null;

  const isMinus = tx.type === 'minus';
  const whatsappText = encodeURIComponent(
    `HisabKit Pro Receipt (${tx.id})\n` +
      `Account: ${account.name} (${account.role === 'receivable' ? 'Receivable' : 'Payable'})\n` +
      `Previous Balance: ${formatMoney(tx.previousBalance)}\n` +
      `${isMinus ? 'Money Subtracted' : 'Money Added'}: ${isMinus ? '−' : '+'}${formatMoney(tx.amount)}\n` +
      `New Current Balance: ${formatMoney(tx.balanceAfter)}\n` +
      `Note: ${tx.note || 'Transaction'}\n` +
      `${balanceDirectionText(account, tx.balanceAfter)}`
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
      `HisabKit Pro Receipt — ${tx.id}`,
      `Receipt for ${account.name}. New Current Balance: ${formatMoney(tx.balanceAfter)}.`
    );
    if (outcome === 'shared') {
      onNotify('success', 'Receipt JPG shared.');
    } else if (outcome === 'downloaded') {
      onNotify('info', 'Receipt JPG downloaded. Attach it directly in WhatsApp or your messaging app.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020711]/85 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Transaction Receipt JPG"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#2a3b58] bg-[#101b2e] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#1f304a] px-5 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-lg font-bold tracking-tight text-[#f3f7ff]">
              Transaction Receipt (JPG)
            </h3>
            <p className="mt-0.5 truncate font-mono text-xs text-[#8ea3c3] tabular-nums">
              {tx.id} · {account.name} · Current balance: {formatMoney(tx.balanceAfter)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close receipt dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[#91a4c4] transition-colors hover:bg-[#172640] hover:text-[#f3f7ff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* JPG Preview */}
        <div className="flex-1 overflow-y-auto bg-[#070e1b] p-4 sm:p-6">
          {isGenerating ? (
            <div className="flex flex-col items-center justify-center gap-3 py-16 text-sm text-[#91a4c4]">
              <Loader2 className="h-6 w-6 animate-spin text-[#56b8ff]" />
              Generating high-resolution JPG receipt…
            </div>
          ) : error ? (
            <div className="rounded-xl border border-[#ff788d]/30 bg-[#3c202b]/60 p-6 text-center text-sm text-[#ffb8c5]">
              {error}
            </div>
          ) : jpg ? (
            <div className="mx-auto max-w-[460px] overflow-hidden rounded-xl border border-[#223452] shadow-2xl">
              <img
                src={jpg.dataUrl}
                alt={`Transaction receipt ${tx.id} for ${account.name}`}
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
              Download JPG
            </button>

            <button
              type="button"
              disabled={!jpg}
              onClick={handleShare}
              className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-[#286d57] bg-[#153b34] px-4 text-sm font-semibold text-[#7de8b4] transition-colors hover:bg-[#1b4b42] disabled:opacity-45"
            >
              <Share2 className="h-4 w-4" />
              Share JPG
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
            <span>High-resolution JPEG · {jpg ? `${jpg.width}×${jpg.height}px` : 'Preparing'}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
