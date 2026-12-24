import { FormEvent, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AccountRole, LedgerAccount } from '../types/ledger';

interface BaseModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

function ModalShell({ open, onClose, title, children }: BaseModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#020711]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-[#2a3b58] bg-[#111c30] p-6 shadow-2xl">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h3 className="text-lg font-bold tracking-tight text-[#f3f7ff]">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-[#91a4c4] transition-colors hover:border-[#2a3b58] hover:bg-[#172640] hover:text-[#f3f7ff] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

interface AddAccountModalProps {
  open: boolean;
  onClose: () => void;
  onCreate: (name: string, role: AccountRole, openingBalance: number) => void;
}

export function AddAccountModal({ open, onClose, onCreate }: AddAccountModalProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<AccountRole>('receivable');
  const [opening, setOpening] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName('');
      setRole('receivable');
      setOpening('');
      setError('');
    }
  }, [open]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Please enter a person or business name.');
      return;
    }
    const parsedOpening = opening.trim() === '' ? 0 : Number(opening);
    if (!Number.isFinite(parsedOpening) || parsedOpening < 0) {
      setError('Enter a valid non-negative opening balance.');
      return;
    }
    onCreate(trimmed, role, parsedOpening);
    onClose();
  };

  return (
    <ModalShell open={open} onClose={onClose} title="Add new account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="hk-new-name" className="mb-1.5 block text-xs font-semibold text-[#91a4c4]">
            Person or business name
          </label>
          <input
            id="hk-new-name"
            type="text"
            autoFocus
            maxLength={80}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
            placeholder="e.g. Ahmed Traders"
            className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] px-3.5 py-2.5 text-sm text-[#f3f7ff] placeholder-[#677b9c] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
          />
        </div>

        <div>
          <label htmlFor="hk-new-role" className="mb-1.5 block text-xs font-semibold text-[#91a4c4]">
            Account type
          </label>
          <select
            id="hk-new-role"
            value={role}
            onChange={(event) => setRole(event.target.value as AccountRole)}
            className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] px-3.5 py-2.5 text-sm text-[#f3f7ff] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
          >
            <option value="receivable">Receivable — they owe me</option>
            <option value="payable">Payable — I owe them</option>
          </select>
        </div>

        <div>
          <label htmlFor="hk-opening" className="mb-1.5 block text-xs font-semibold text-[#91a4c4]">
            Opening balance (PKR)
          </label>
          <input
            id="hk-opening"
            type="number"
            min="0"
            step="0.01"
            inputMode="decimal"
            value={opening}
            onChange={(event) => {
              setOpening(event.target.value);
              if (error) setError('');
            }}
            placeholder="0.00"
            className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] px-3.5 py-2.5 font-mono text-sm tabular-nums text-[#f3f7ff] placeholder-[#677b9c] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
          />
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-[#ff788d]/30 bg-[#3c202b]/70 px-3 py-2 text-xs text-[#ffb0be]">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#263650] bg-[#16233a] px-4 py-2.5 text-sm font-semibold text-[#dbe7fa] transition-colors hover:bg-[#1e2f4c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#1599e6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1ca6f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            Create account
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface EditAccountModalProps {
  account: LedgerAccount | null;
  onClose: () => void;
  onSave: (id: string, name: string, role: AccountRole) => void;
}

export function EditAccountModal({ account, onClose, onSave }: EditAccountModalProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<AccountRole>('receivable');
  const [error, setError] = useState('');

  useEffect(() => {
    if (account) {
      setName(account.name);
      setRole(account.role);
      setError('');
    }
  }, [account]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!account) return;
    const trimmed = name.trim();
    if (!trimmed) {
      setError('Account name cannot be empty.');
      return;
    }
    onSave(account.id, trimmed, role);
    onClose();
  };

  return (
    <ModalShell open={Boolean(account)} onClose={onClose} title="Edit account">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="hk-edit-name" className="mb-1.5 block text-xs font-semibold text-[#91a4c4]">
            Person or business name
          </label>
          <input
            id="hk-edit-name"
            type="text"
            autoFocus
            maxLength={80}
            value={name}
            onChange={(event) => {
              setName(event.target.value);
              if (error) setError('');
            }}
            className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] px-3.5 py-2.5 text-sm text-[#f3f7ff] placeholder-[#677b9c] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
          />
        </div>

        <div>
          <label htmlFor="hk-edit-role" className="mb-1.5 block text-xs font-semibold text-[#91a4c4]">
            Account type
          </label>
          <select
            id="hk-edit-role"
            value={role}
            onChange={(event) => setRole(event.target.value as AccountRole)}
            className="w-full rounded-xl border border-[#2a3b58] bg-[#0b1527] px-3.5 py-2.5 text-sm text-[#f3f7ff] outline-none transition-colors focus:border-[#56b8ff] focus:ring-2 focus:ring-[#56b8ff]/20"
          >
            <option value="receivable">Receivable — they owe me</option>
            <option value="payable">Payable — I owe them</option>
          </select>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-[#ff788d]/30 bg-[#3c202b]/70 px-3 py-2 text-xs text-[#ffb0be]">
            {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2.5 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#263650] bg-[#16233a] px-4 py-2.5 text-sm font-semibold text-[#dbe7fa] transition-colors hover:bg-[#1e2f4c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-xl bg-[#1599e6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1ca6f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
          >
            Save changes
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

interface ConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  tone = 'danger',
  onConfirm,
  onClose,
}: ConfirmModalProps) {
  return (
    <ModalShell open={open} onClose={onClose} title={title}>
      <p className="text-sm leading-relaxed text-[#a8b8d4]">{description}</p>
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-[#263650] bg-[#16233a] px-4 py-2.5 text-sm font-semibold text-[#dbe7fa] transition-colors hover:bg-[#1e2f4c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className={
            tone === 'danger'
              ? 'rounded-xl border border-[#8f384e] bg-[#4a1e2c] px-4 py-2.5 text-sm font-semibold text-[#ffc2cd] transition-colors hover:bg-[#5c2536] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff788d]'
              : 'rounded-xl bg-[#1599e6] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#1ca6f7] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56b8ff]'
          }
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}
