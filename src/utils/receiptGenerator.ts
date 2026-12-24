import { LedgerAccount, LedgerTransaction } from '../types/ledger';
import {
  balanceDirectionText,
  computeAccountSummary,
  formatDateOnly,
  formatMoney,
  formatTimeOnly,
  sanitizeFilename,
} from './ledger';

export interface GeneratedJpg {
  blob: Blob;
  dataUrl: string;
  filename: string;
  width: number;
  height: number;
}

const FONT_SANS = '"Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

async function ensureFontsReady(): Promise<void> {
  try {
    if (document.fonts && document.fonts.ready) {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => window.setTimeout(resolve, 1200)),
      ]);
    }
  } catch {
    // Fallback fonts render cleanly offline.
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const cleaned = String(text || '').trim();
  if (!cleaned) return ['—'];
  const words = cleaned.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  words.forEach((word) => {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Handle very long single tokens
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  });

  if (current) lines.push(current);
  return lines;
}

function drawBrandLogo(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const grad = ctx.createLinearGradient(x, y, x + size, y + size);
  grad.addColorStop(0, '#1e8bd5');
  grad.addColorStop(1, '#3b5bdb');
  drawRoundedRect(ctx, x, y, size, size, size * 0.28);
  ctx.fillStyle = grad;
  ctx.fill();

  // Crisp H mark
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${Math.round(size * 0.56)}px ${FONT_SANS}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('H', x + size / 2, y + size / 2 + size * 0.02);

  // Restore defaults
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
}

function canvasToJpg(
  canvas: HTMLCanvasElement,
  filename: string,
  quality: number
): Promise<GeneratedJpg> {
  return new Promise((resolve, reject) => {
    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Could not generate JPG image.'));
          return;
        }
        resolve({
          blob,
          dataUrl,
          filename,
          width: canvas.width,
          height: canvas.height,
        });
      },
      'image/jpeg',
      quality
    );
  });
}

function drawBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#071122');
  bg.addColorStop(0.5, '#0b1830');
  bg.addColorStop(1, '#060d1b');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle top radial blue glow
  const glow = ctx.createRadialGradient(width * 0.5, 0, 40, width * 0.5, 0, width * 0.72);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.16)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 460);
}

export async function generateTransactionReceiptJpg(
  account: LedgerAccount,
  tx: LedgerTransaction
): Promise<GeneratedJpg> {
  await ensureFontsReady();

  const W = 1080;
  const PAD = 64;
  const CARD_X = PAD;
  const CARD_W = W - PAD * 2;
  const INNER_PAD = 56;
  const INNER_W = CARD_W - INNER_PAD * 2;

  // Measure note lines first so canvas height adapts cleanly to long notes
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;
  mctx.font = `500 30px ${FONT_SANS}`;
  const noteLines = wrapText(mctx, tx.note || 'Transaction', INNER_W - 40);
  const noteBoxH = Math.max(120, 74 + noteLines.length * 42 + 26);

  const directionLines = (() => {
    mctx.font = `600 26px ${FONT_SANS}`;
    return wrapText(mctx, balanceDirectionText(account, tx.balanceAfter), INNER_W - 48);
  })();

  const H = Math.max(1500, 1210 + noteBoxH + directionLines.length * 36);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  drawBackground(ctx, W, H);

  // Main receipt card
  const cardY = 64;
  const cardH = H - 128;
  drawRoundedRect(ctx, CARD_X, cardY, CARD_W, cardH, 36);
  ctx.fillStyle = '#0f1c33';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#253959';
  ctx.stroke();

  // Top accent strip inside card
  drawRoundedRect(ctx, CARD_X, cardY, CARD_W, 12, 6);
  const stripGrad = ctx.createLinearGradient(CARD_X, 0, CARD_X + CARD_W, 0);
  stripGrad.addColorStop(0, '#1599e6');
  stripGrad.addColorStop(1, '#4f6bff');
  ctx.fillStyle = stripGrad;
  ctx.fill();

  const lx = CARD_X + INNER_PAD;
  let y = cardY + 72;

  // Brand header
  drawBrandLogo(ctx, lx, y, 78);

  ctx.fillStyle = '#f3f7ff';
  ctx.font = `800 44px ${FONT_SANS}`;
  ctx.fillText('HisabKit', lx + 100, y + 38);
  const hisabW = ctx.measureText('HisabKit ').width;
  ctx.fillStyle = '#56b8ff';
  ctx.fillText('Pro', lx + 100 + hisabW, y + 38);

  ctx.fillStyle = '#8aa1c4';
  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.fillText('OFFICIAL TRANSACTION RECEIPT', lx + 100, y + 70);

  // Receipt type label on right
  const isMinus = tx.type === 'minus';
  const isOpening = tx.type === 'opening';
  const txTypeLabel = isMinus
    ? 'Money Subtracted'
    : isOpening
      ? 'Opening Balance'
      : 'Money Added';
  const txColor = isMinus ? '#ff788d' : isOpening ? '#74c8ff' : '#42d392';
  const txSign = isMinus ? '−' : '+';

  ctx.textAlign = 'right';
  ctx.fillStyle = txColor;
  ctx.font = `700 24px ${FONT_SANS}`;
  ctx.fillText(txTypeLabel.toUpperCase(), CARD_X + CARD_W - INNER_PAD, y + 38);
  ctx.fillStyle = '#8aa1c4';
  ctx.font = `500 21px ${FONT_MONO}`;
  ctx.fillText(tx.id, CARD_X + CARD_W - INNER_PAD, y + 70);
  ctx.textAlign = 'left';

  y += 126;

  // Hairline divider
  ctx.fillStyle = '#213350';
  ctx.fillRect(lx, y, INNER_W, 2);
  y += 46;

  // Account holder info block
  ctx.fillStyle = '#8aa1c4';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillText('ACCOUNT HOLDER', lx, y);
  ctx.textAlign = 'right';
  ctx.fillText('ACCOUNT TYPE', lx + INNER_W, y);
  ctx.textAlign = 'left';
  y += 44;

  ctx.fillStyle = '#f3f7ff';
  ctx.font = `700 40px ${FONT_SANS}`;
  const holderLines = wrapText(ctx, account.name, INNER_W * 0.65);
  ctx.fillText(holderLines[0] || account.name, lx, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = account.role === 'receivable' ? '#42d392' : '#ff788d';
  ctx.font = `700 30px ${FONT_SANS}`;
  ctx.fillText(account.role === 'receivable' ? 'Receivable' : 'Payable', lx + INNER_W, y - 4);
  ctx.textAlign = 'left';

  y += 38;

  // Date & Time row
  ctx.fillStyle = '#8aa1c4';
  ctx.font = `500 23px ${FONT_SANS}`;
  ctx.fillText(
    `${formatDateOnly(tx.date)}   ·   ${formatTimeOnly(tx.date)}`,
    lx,
    y
  );

  y += 46;

  // Hero transaction amount panel
  drawRoundedRect(ctx, lx, y, INNER_W, 190, 24);
  ctx.fillStyle = '#081223';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = isMinus ? '#5e2938' : isOpening ? '#28527a' : '#1e5848';
  ctx.stroke();

  ctx.fillStyle = '#8aa1c4';
  ctx.font = `600 21px ${FONT_SANS}`;
  ctx.fillText(`TRANSACTION AMOUNT (${txTypeLabel.toUpperCase()})`, lx + 34, y + 54);

  ctx.fillStyle = txColor;
  ctx.font = `700 72px ${FONT_MONO}`;
  ctx.fillText(`${txSign} ${formatMoney(tx.amount)}`, lx + 34, y + 142);

  y += 230;

  // Financial breakdown rows
  const drawMetricRow = (
    label: string,
    value: string,
    valueColor = '#e6eefb',
    isBold = false
  ) => {
    ctx.fillStyle = '#99aecf';
    ctx.font = `${isBold ? 700 : 500} 27px ${FONT_SANS}`;
    ctx.fillText(label, lx + 8, y);

    ctx.textAlign = 'right';
    ctx.fillStyle = valueColor;
    ctx.font = `${isBold ? 700 : 600} 30px ${FONT_MONO}`;
    ctx.fillText(value, lx + INNER_W - 8, y);
    ctx.textAlign = 'left';
    y += 58;
  };

  drawMetricRow('Transaction ID', tx.id, '#d8e5f8');
  drawMetricRow('Date', formatDateOnly(tx.date), '#d8e5f8');
  drawMetricRow('Exact Time', formatTimeOnly(tx.date), '#d8e5f8');
  drawMetricRow('Previous Balance', formatMoney(tx.previousBalance), '#e8f0fc');
  drawMetricRow(
    isMinus ? 'Money Subtracted' : isOpening ? 'Opening Balance' : 'Money Added',
    `${txSign} ${formatMoney(tx.amount)}`,
    txColor,
    true
  );

  y += 8;

  // Highlighted NEW CURRENT BALANCE card
  const balanceBoxH = 170 + (directionLines.length - 1) * 34;
  drawRoundedRect(ctx, lx, y, INNER_W, balanceBoxH, 24);
  const balGrad = ctx.createLinearGradient(lx, y, lx + INNER_W, y + balanceBoxH);
  balGrad.addColorStop(0, '#132744');
  balGrad.addColorStop(1, '#10213b');
  ctx.fillStyle = balGrad;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#3b6ea5';
  ctx.stroke();

  ctx.fillStyle = '#9bc6f5';
  ctx.font = `700 22px ${FONT_SANS}`;
  ctx.fillText('NEW CURRENT BALANCE', lx + 34, y + 50);

  ctx.fillStyle = '#f5c75e';
  ctx.font = `700 64px ${FONT_MONO}`;
  ctx.fillText(formatMoney(tx.balanceAfter), lx + 34, y + 120);

  ctx.fillStyle = '#d3e4fa';
  ctx.font = `600 25px ${FONT_SANS}`;
  let dy = y + 158;
  directionLines.forEach((line) => {
    ctx.fillText(line, lx + 34, dy);
    dy += 34;
  });

  y += balanceBoxH + 34;

  // Description / Note box
  drawRoundedRect(ctx, lx, y, INNER_W, noteBoxH, 20);
  ctx.fillStyle = '#091426';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#223452';
  ctx.stroke();

  ctx.fillStyle = '#8aa1c4';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillText('DESCRIPTION / NOTE', lx + 28, y + 42);

  ctx.fillStyle = '#e8f0fc';
  ctx.font = `500 29px ${FONT_SANS}`;
  let ny = y + 88;
  noteLines.forEach((line) => {
    ctx.fillText(line, lx + 28, ny);
    ny += 42;
  });

  // Footer
  const footerY = cardY + cardH - 54;
  ctx.fillStyle = '#213350';
  ctx.fillRect(lx, footerY - 36, INNER_W, 2);

  ctx.fillStyle = '#7990b5';
  ctx.font = `500 20px ${FONT_SANS}`;
  ctx.fillText('Generated by HisabKit Pro Smart Ledger', lx, footerY);

  ctx.textAlign = 'right';
  ctx.fillText(
    `Ref: ${tx.id} · ${formatDateOnly(new Date().toISOString())}`,
    lx + INNER_W,
    footerY
  );
  ctx.textAlign = 'left';

  const filename = `${sanitizeFilename(tx.id)}_${sanitizeFilename(account.name)}.jpg`;
  return canvasToJpg(canvas, filename, 0.94);
}

export async function generateAccountStatementJpg(
  account: LedgerAccount
): Promise<GeneratedJpg> {
  await ensureFontsReady();

  const summary = computeAccountSummary(account);
  const chronological = [...account.history].reverse();

  const W = 1200;
  const PAD = 56;
  const CARD_X = PAD;
  const CARD_W = W - PAD * 2;
  const INNER_PAD = 48;
  const INNER_W = CARD_W - INNER_PAD * 2;

  const ROW_HEIGHT = 76;
  const maxRowsToRender = Math.min(chronological.length, 60);
  const hiddenCount = chronological.length - maxRowsToRender;
  const tableRowsH = Math.max(120, maxRowsToRender * ROW_HEIGHT + (hiddenCount > 0 ? 52 : 0));

  const H = Math.max(1240, 760 + tableRowsH);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  drawBackground(ctx, W, H);

  const cardY = 52;
  const cardH = H - 104;
  drawRoundedRect(ctx, CARD_X, cardY, CARD_W, cardH, 32);
  ctx.fillStyle = '#0f1c33';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#253959';
  ctx.stroke();

  // Top accent bar
  drawRoundedRect(ctx, CARD_X, cardY, CARD_W, 10, 5);
  const stripGrad = ctx.createLinearGradient(CARD_X, 0, CARD_X + CARD_W, 0);
  stripGrad.addColorStop(0, '#1599e6');
  stripGrad.addColorStop(1, '#4f6bff');
  ctx.fillStyle = stripGrad;
  ctx.fill();

  const lx = CARD_X + INNER_PAD;
  let y = cardY + 60;

  // Header
  drawBrandLogo(ctx, lx, y, 70);
  ctx.fillStyle = '#f3f7ff';
  ctx.font = `800 38px ${FONT_SANS}`;
  ctx.fillText('HisabKit', lx + 88, y + 34);
  const hw = ctx.measureText('HisabKit ').width;
  ctx.fillStyle = '#56b8ff';
  ctx.fillText('Pro', lx + 88 + hw, y + 34);

  ctx.fillStyle = '#8aa1c4';
  ctx.font = `600 20px ${FONT_SANS}`;
  ctx.fillText('FULL ACCOUNT STATEMENT', lx + 88, y + 62);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#d8e5f8';
  ctx.font = `600 22px ${FONT_SANS}`;
  ctx.fillText(`Issued: ${formatDateOnly(new Date().toISOString())}`, lx + INNER_W, y + 32);
  ctx.fillStyle = '#8aa1c4';
  ctx.font = `500 19px ${FONT_SANS}`;
  ctx.fillText(
    `${summary.transactionCount} ${summary.transactionCount === 1 ? 'Transaction' : 'Transactions'}`,
    lx + INNER_W,
    y + 60
  );
  ctx.textAlign = 'left';

  y += 108;
  ctx.fillStyle = '#213350';
  ctx.fillRect(lx, y, INNER_W, 2);
  y += 42;

  // Account identity
  ctx.fillStyle = '#f3f7ff';
  ctx.font = `800 44px ${FONT_SANS}`;
  ctx.fillText(account.name, lx, y);

  ctx.textAlign = 'right';
  ctx.fillStyle = account.role === 'receivable' ? '#42d392' : '#ff788d';
  ctx.font = `700 26px ${FONT_SANS}`;
  ctx.fillText(
    account.role === 'receivable' ? 'RECEIVABLE ACCOUNT' : 'PAYABLE ACCOUNT',
    lx + INNER_W,
    y - 4
  );
  ctx.textAlign = 'left';
  y += 34;

  ctx.fillStyle = '#91a4c4';
  ctx.font = `500 22px ${FONT_SANS}`;
  ctx.fillText(balanceDirectionText(account, account.balance), lx, y);

  y += 36;

  // 4-card summary grid
  const gap = 16;
  const boxW = (INNER_W - gap * 3) / 4;
  const boxH = 122;
  const metrics = [
    { label: 'OPENING BALANCE', value: formatMoney(summary.openingBalance), color: '#9ed5ff' },
    { label: 'TOTAL ADDED', value: `+${formatMoney(summary.totalAdded)}`, color: '#42d392' },
    { label: 'TOTAL SUBTRACTED', value: `−${formatMoney(summary.totalSubtracted)}`, color: '#ff788d' },
    { label: 'CURRENT BALANCE', value: formatMoney(summary.currentBalance), color: '#f5c75e' },
  ];

  metrics.forEach((m, idx) => {
    const bx = lx + idx * (boxW + gap);
    drawRoundedRect(ctx, bx, y, boxW, boxH, 16);
    ctx.fillStyle = idx === 3 ? '#132744' : '#091426';
    ctx.fill();
    ctx.lineWidth = idx === 3 ? 2 : 1.5;
    ctx.strokeStyle = idx === 3 ? '#3b6ea5' : '#223452';
    ctx.stroke();

    ctx.fillStyle = '#8aa1c4';
    ctx.font = `600 15px ${FONT_SANS}`;
    ctx.fillText(m.label, bx + 20, y + 38);

    ctx.fillStyle = m.color;
    ctx.font = `700 26px ${FONT_MONO}`;
    const text = m.value;
    ctx.fillText(text, bx + 20, y + 86);
  });

  y += boxH + 40;

  // Period metadata
  if (summary.firstDate) {
    ctx.fillStyle = '#8aa1c4';
    ctx.font = `500 20px ${FONT_SANS}`;
    const periodText = summary.lastDate
      ? `Statement period: ${formatDateOnly(summary.firstDate)} — ${formatDateOnly(summary.lastDate)}`
      : `Opened: ${formatDateOnly(summary.firstDate)}`;
    ctx.fillText(periodText, lx, y);
    y += 30;
  }

  // Table header
  const colDate = lx + 16;
  const colType = lx + 210;
  const colNote = lx + 355;
  const colAmount = lx + INNER_W - 225;
  const colBal = lx + INNER_W - 16;

  drawRoundedRect(ctx, lx, y, INNER_W, 52, 12);
  ctx.fillStyle = '#172947';
  ctx.fill();

  ctx.fillStyle = '#b4c7e4';
  ctx.font = `700 17px ${FONT_SANS}`;
  ctx.fillText('DATE & TIME', colDate, y + 32);
  ctx.fillText('TYPE', colType, y + 32);
  ctx.fillText('DESCRIPTION / ID', colNote, y + 32);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT', colAmount, y + 32);
  ctx.fillText('BALANCE', colBal, y + 32);
  ctx.textAlign = 'left';

  y += 62;

  const displayedRows =
    hiddenCount > 0 ? chronological.slice(chronological.length - maxRowsToRender) : chronological;

  if (hiddenCount > 0) {
    ctx.fillStyle = '#8aa1c4';
    ctx.font = `500 18px ${FONT_SANS}`;
    ctx.fillText(
      `Showing the most recent ${maxRowsToRender} of ${chronological.length} transactions.`,
      lx + 16,
      y + 28
    );
    y += 46;
  }

  if (displayedRows.length === 0) {
    ctx.fillStyle = '#8aa1c4';
    ctx.font = `500 22px ${FONT_SANS}`;
    ctx.textAlign = 'center';
    ctx.fillText('No transactions recorded for this account yet.', lx + INNER_W / 2, y + 58);
    ctx.textAlign = 'left';
  } else {
    displayedRows.forEach((tx, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = 'rgba(20, 35, 62, 0.55)';
        ctx.fillRect(lx, y, INNER_W, ROW_HEIGHT);
      }

      ctx.fillStyle = '#d6e3f7';
      ctx.font = `600 18px ${FONT_SANS}`;
      ctx.fillText(formatDateOnly(tx.date), colDate, y + 31);
      ctx.fillStyle = '#7e95ba';
      ctx.font = `500 16px ${FONT_MONO}`;
      ctx.fillText(formatTimeOnly(tx.date), colDate, y + 55);

      const isMinus = tx.type === 'minus';
      const isOpening = tx.type === 'opening';
      ctx.fillStyle = isMinus ? '#ff788d' : isOpening ? '#74c8ff' : '#42d392';
      ctx.font = `700 17px ${FONT_SANS}`;
      ctx.fillText(
        isMinus ? 'Subtracted' : isOpening ? 'Opening' : 'Added',
        colType,
        y + 42
      );

      ctx.fillStyle = '#e5eefb';
      ctx.font = `500 18px ${FONT_SANS}`;
      const shortNote = (tx.note || 'Transaction').slice(0, 30) + ((tx.note || '').length > 30 ? '…' : '');
      ctx.fillText(shortNote, colNote, y + 31);
      ctx.fillStyle = '#7a92b8';
      ctx.font = `500 14px ${FONT_MONO}`;
      ctx.fillText(tx.id, colNote, y + 55);

      ctx.textAlign = 'right';
      ctx.fillStyle = isMinus ? '#ff788d' : isOpening ? '#74c8ff' : '#42d392';
      ctx.font = `700 20px ${FONT_MONO}`;
      ctx.fillText(`${isMinus ? '−' : '+'}${formatMoney(tx.amount)}`, colAmount, y + 43);

      ctx.fillStyle = '#f5c75e';
      ctx.font = `700 20px ${FONT_MONO}`;
      ctx.fillText(formatMoney(tx.balanceAfter), colBal, y + 43);
      ctx.textAlign = 'left';

      ctx.fillStyle = '#1b2c47';
      ctx.fillRect(lx, y + ROW_HEIGHT - 1, INNER_W, 1);

      y += ROW_HEIGHT;
    });
  }

  // Footer
  const footerY = cardY + cardH - 44;
  ctx.fillStyle = '#213350';
  ctx.fillRect(lx, footerY - 34, INNER_W, 2);
  ctx.fillStyle = '#7e95ba';
  ctx.font = `500 19px ${FONT_SANS}`;
  ctx.fillText('HisabKit Pro · Private Account Statement', lx, footerY);
  ctx.textAlign = 'right';
  ctx.fillText(`Current Balance: ${formatMoney(account.balance)}`, lx + INNER_W, footerY);
  ctx.textAlign = 'left';

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = `Statement_${sanitizeFilename(account.name)}_${dateStamp}.jpg`;
  return canvasToJpg(canvas, filename, 0.92);
}

export async function shareJpgImage(
  jpg: GeneratedJpg,
  title: string,
  text: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = new File([jpg.blob], jpg.filename, { type: 'image/jpeg' });
  const nav = navigator as Navigator & {
    canShare?: (data: ShareData) => boolean;
  };

  if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        title,
        text,
        files: [file],
      });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  // Fallback for desktop browsers that do not support Web Share with files: download the JPG
  const url = URL.createObjectURL(jpg.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = jpg.filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  return 'downloaded';
}
