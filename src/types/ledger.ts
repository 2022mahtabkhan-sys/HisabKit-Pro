export type AccountRole = 'receivable' | 'payable';

export type TransactionType = 'opening' | 'plus' | 'minus';

export interface LedgerTransaction {
  id: string;
  type: TransactionType;
  amount: number;
  previousBalance: number;
  balanceAfter: number;
  note: string;
  date: string;
}

export interface LedgerAccount {
  id: string;
  name: string;
  role: AccountRole;
  openingBalance: number;
  balance: number;
  createdAt: string;
  history: LedgerTransaction[];
}

export interface LedgerState {
  version: number;
  contacts: LedgerAccount[];
}

export type RoleFilter = 'all' | AccountRole;

export type CalculatorOperator = '+' | '-' | null;

export interface ToastMessage {
  id: number;
  kind: 'success' | 'error' | 'info';
  text: string;
}

export interface AccountSummaryMetrics {
  openingBalance: number;
  totalAdded: number;
  totalSubtracted: number;
  currentBalance: number;
  transactionCount: number;
  firstDate: string | null;
  lastDate: string | null;
}
