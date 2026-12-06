/**
 * Dynamic 2D Canvas Texture Generator for the 3D Office Task Board.
 * Renders a rich, cel-shaded-friendly Kanban board onto a 1024×614 offscreen canvas
 * (matching TASK_BOARD's 2.0m × 1.2m aspect ratio) with live tasks, agent badges,
 * sprint progress bar, cork/grid backing, and synchronized 3D push-pin coordinates.
 */
import * as THREE from 'three';
import type { Agent, Task } from '@creature/shared';
import { getSafe2dContext } from './tv/CctvChannel.js';

export const TASK_BOARD_CANVAS_WIDTH = 1024;
export const TASK_BOARD_CANVAS_HEIGHT = 614;
export const TASK_BOARD_MAX_CARDS_PER_COL = 3;

export type BoardColumnKey = 'todo' | 'in_progress' | 'done';

export interface BoardCardDescriptor {
  id: string;
  column: BoardColumnKey;
  title: string;
  assigneeName: string | null;
  issueNumber: number | null;
  variant: 'pending' | 'in_progress' | 'completed' | 'failed' | 'placeholder';
  pinColor: string;
}

export interface BoardPinPlacement {
  id: string;
  /** Normalized horizontal coordinate [0..1] from left (-Z) to right (+Z) of board face. */
  u: number;
  /** Normalized vertical coordinate [0..1] from top (+Y) to bottom (-Y) of board face. */
  v: number;
  color: string;
}

export interface BoardLayoutSummary {
  columns: Record<BoardColumnKey, { cards: BoardCardDescriptor[]; overflow: number; total: number }>;
  totalActive: number;
  completedCount: number;
  failedCount: number;
  completionPercent: number;
  isPlaceholder: boolean;
  pins: BoardPinPlacement[];
}

const COLUMN_META: readonly {
  key: BoardColumnKey;
  label: string;
  headerBg: string;
  headerText: string;
  trayBg: string;
  trayBorder: string;
  accent: string;
  pinColor: string;
}[] = [
  {
    key: 'todo',
    label: 'TO DO',
    headerBg: '#f59e0b',
    headerText: '#fffbeb',
    trayBg: 'rgba(255, 250, 238, 0.80)',
    trayBorder: '#e2c499',
    accent: '#d97706',
    pinColor: '#ff6b6b'
  },
  {
    key: 'in_progress',
    label: 'IN PROGRESS',
    headerBg: '#0284c7',
    headerText: '#f0f9ff',
    trayBg: 'rgba(240, 249, 255, 0.84)',
    trayBorder: '#bae6fd',
    accent: '#0284c7',
    pinColor: '#38bdf8'
  },
  {
    key: 'done',
    label: 'DONE',
    headerBg: '#10b981',
    headerText: '#ecfdf5',
    trayBg: 'rgba(236, 253, 245, 0.82)',
    trayBorder: '#a7f3d0',
    accent: '#059669',
    pinColor: '#34d399'
  }
];

const CARD_PALETTES = {
  pending: { bg: '#fffbeb', stripe: '#f59e0b', badgeBg: '#fef3c7', badgeText: '#92400e', pin: '#ff6b6b' },
  in_progress: { bg: '#ffffff', stripe: '#0ea5e9', badgeBg: '#e0f2fe', badgeText: '#075985', pin: '#38bdf8' },
  completed: { bg: '#f0fdf4', stripe: '#10b981', badgeBg: '#d1fae5', badgeText: '#065f46', pin: '#34d399' },
  failed: { bg: '#fff1f2', stripe: '#e11d48', badgeBg: '#ffe4e6', badgeText: '#9f1239', pin: '#f43f5e' },
  placeholder: { bg: '#fffdf5', stripe: '#a78bfa', badgeBg: '#ede9fe', badgeText: '#5b21b6', pin: '#fbbf24' }
} as const;

const LAYOUT = {
  marginX: 24,
  headerY: 16,
  headerH: 82,
  colTopY: 112,
  colBottomMargin: 18,
  colGap: 18,
  colHeaderH: 40,
  cardGap: 12,
  cardH: 118,
  cardPadX: 12
} as const;

const COL_WIDTH =
  (TASK_BOARD_CANVAS_WIDTH - LAYOUT.marginX * 2 - LAYOUT.colGap * (COLUMN_META.length - 1)) /
  COLUMN_META.length;

function getSafeBoardContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = getSafe2dContext(canvas);
  const noop = () => {};
  const anyCtx = ctx as unknown as Record<string, unknown>;
  if (!anyCtx.roundRect) {
    anyCtx.roundRect = (x: number, y: number, w: number, h: number) => {
      if (typeof ctx.rect === 'function') ctx.rect(x, y, w, h);
    };
  }
  if (!anyCtx.setLineDash) anyCtx.setLineDash = noop;
  if (!anyCtx.quadraticCurveTo) anyCtx.quadraticCurveTo = noop;
  return ctx;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        current = '';
        break;
      }
      current = word;
    } else {
      current = word;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }

  // Ellipsize if truncated or last line overflows
  const joined = lines.join(' ');
  const truncated = lines.length === maxLines && joined.length < trimmed.length;
  if (lines.length > 0) {
    const lastIdx = lines.length - 1;
    let last = lines[lastIdx]!;
    if (truncated || ctx.measureText(last).width > maxWidth) {
      while (last.length > 1 && ctx.measureText(`${last}…`).width > maxWidth) {
        last = last.slice(0, -1);
      }
      lines[lastIdx] = `${last.trimEnd()}…`;
    }
  }
  return lines;
}

/**
 * Computes the structured board layout and synchronized 3D push-pin coordinates
 * from the live backend tasks and agents lists.
 */
export function buildTaskBoardLayout(
  tasks: readonly Task[] = [],
  agents: readonly Agent[] = []
): BoardLayoutSummary {
  const agentNameById = new Map<string, string>();
  for (const agent of agents) {
    agentNameById.set(agent.id, agent.name);
  }

  const activeTasks = tasks.filter((t) => t.status !== 'cancelled');
  const isPlaceholder = activeTasks.length === 0;

  const grouped: Record<BoardColumnKey, BoardCardDescriptor[]> = {
    todo: [],
    in_progress: [],
    done: []
  };

  if (isPlaceholder) {
    grouped.todo.push({
      id: 'placeholder-todo',
      column: 'todo',
      title: 'Press [E] to add your first office task',
      assigneeName: 'Quick Tip',
      issueNumber: null,
      variant: 'placeholder',
      pinColor: '#ff6b6b'
    });
    grouped.in_progress.push({
      id: 'placeholder-progress',
      column: 'in_progress',
      title: 'Hire a creature at a desk & assign work',
      assigneeName: 'Ready',
      issueNumber: null,
      variant: 'placeholder',
      pinColor: '#38bdf8'
    });
    grouped.done.push({
      id: 'placeholder-done',
      column: 'done',
      title: 'Welcome to AI Creature Office!',
      assigneeName: 'Sprint #1',
      issueNumber: null,
      variant: 'placeholder',
      pinColor: '#34d399'
    });
  } else {
    for (const task of activeTasks) {
      const assigneeName = task.assignedAgentId
        ? (agentNameById.get(task.assignedAgentId) ?? null)
        : null;
      let column: BoardColumnKey = 'todo';
      let variant: BoardCardDescriptor['variant'] = 'pending';
      if (task.status === 'in_progress') {
        column = 'in_progress';
        variant = 'in_progress';
      } else if (task.status === 'failed') {
        column = 'in_progress';
        variant = 'failed';
      } else if (task.status === 'completed') {
        column = 'done';
        variant = 'completed';
      }
      grouped[column].push({
        id: task.id,
        column,
        title: task.title,
        assigneeName,
        issueNumber: task.issueNumber ?? null,
        variant,
        pinColor: CARD_PALETTES[variant].pin
      });
    }
  }

  const columns = {
    todo: {
      cards: grouped.todo.slice(0, TASK_BOARD_MAX_CARDS_PER_COL),
      overflow: Math.max(0, grouped.todo.length - TASK_BOARD_MAX_CARDS_PER_COL),
      total: isPlaceholder ? 0 : grouped.todo.length
    },
    in_progress: {
      cards: grouped.in_progress.slice(0, TASK_BOARD_MAX_CARDS_PER_COL),
      overflow: Math.max(0, grouped.in_progress.length - TASK_BOARD_MAX_CARDS_PER_COL),
      total: isPlaceholder ? 0 : grouped.in_progress.length
    },
    done: {
      cards: grouped.done.slice(0, TASK_BOARD_MAX_CARDS_PER_COL),
      overflow: Math.max(0, grouped.done.length - TASK_BOARD_MAX_CARDS_PER_COL),
      total: isPlaceholder ? 0 : grouped.done.length
    }
  };

  const completedCount = isPlaceholder
    ? 0
    : activeTasks.filter((t) => t.status === 'completed').length;
  const failedCount = isPlaceholder
    ? 0
    : activeTasks.filter((t) => t.status === 'failed').length;
  const totalActive = activeTasks.length;
  const completionPercent =
    totalActive > 0 ? Math.round((completedCount / totalActive) * 100) : 0;

  // Compute exact 3D push-pin coordinates matching the top-center of each rendered card
  const pins: BoardPinPlacement[] = [];
  COLUMN_META.forEach((col, colIdx) => {
    const colX = LAYOUT.marginX + colIdx * (COL_WIDTH + LAYOUT.colGap);
    const cardsStartY = LAYOUT.colTopY + LAYOUT.colHeaderH + 14;
    const colData = columns[col.key];
    colData.cards.forEach((card, cardIdx) => {
      const cardCenterX = colX + COL_WIDTH / 2;
      const cardPinY = cardsStartY + cardIdx * (LAYOUT.cardH + LAYOUT.cardGap) + 10;
      pins.push({
        id: card.id,
        u: cardCenterX / TASK_BOARD_CANVAS_WIDTH,
        v: cardPinY / TASK_BOARD_CANVAS_HEIGHT,
        color: card.pinColor
      });
    });
  });

  return {
    columns,
    totalActive,
    completedCount,
    failedCount,
    completionPercent,
    isPlaceholder,
    pins
  };
}

/**
 * Renders the full Kanban board surface onto a 2D canvas context.
 */
export function renderTaskBoardToContext(
  ctx: CanvasRenderingContext2D,
  tasks: readonly Task[] = [],
  agents: readonly Agent[] = []
): BoardLayoutSummary {
  const W = TASK_BOARD_CANVAS_WIDTH;
  const H = TASK_BOARD_CANVAS_HEIGHT;
  const summary = buildTaskBoardLayout(tasks, agents);

  ctx.clearRect(0, 0, W, H);

  // 1. Warm textured corkboard gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, W, H);
  bgGrad.addColorStop(0, '#edd4ad');
  bgGrad.addColorStop(0.5, '#e3c291');
  bgGrad.addColorStop(1, '#d8b17b');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle deterministic cork grain & fine dot grid for tactile texture
  for (let i = 0; i < 240; i++) {
    const px = ((i * 197 + 41) % (W - 12)) + 6;
    const py = ((i * 131 + 29) % (H - 12)) + 6;
    const r = (i % 3) + 1.2;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(130, 84, 42, 0.10)' : 'rgba(255, 245, 225, 0.14)';
    ctx.fillRect(px, py, r * 1.8, r);
  }

  // Subtle inner recessed shadow along outer edges
  ctx.strokeStyle = 'rgba(74, 46, 22, 0.25)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, W - 10, H - 10);

  // 2. Top Header Banner
  const hx = LAYOUT.marginX;
  const hy = LAYOUT.headerY;
  const hw = W - LAYOUT.marginX * 2;
  const hh = LAYOUT.headerH;

  // Header drop shadow
  ctx.fillStyle = 'rgba(43, 36, 48, 0.18)';
  drawRoundedRect(ctx, hx + 2, hy + 4, hw, hh, 14);
  ctx.fill();

  // Header body (warm espresso slate)
  const headerGrad = ctx.createLinearGradient(hx, hy, hx + hw, hy);
  headerGrad.addColorStop(0, '#2e2636');
  headerGrad.addColorStop(1, '#3b3047');
  ctx.fillStyle = headerGrad;
  drawRoundedRect(ctx, hx, hy, hw, hh, 14);
  ctx.fill();

  // Gold accent strip along bottom of header
  ctx.fillStyle = '#f59e0b';
  drawRoundedRect(ctx, hx + 16, hy + hh - 6, hw - 32, 4, 2);
  ctx.fill();

  // Left icon badge
  ctx.fillStyle = '#fbbf24';
  drawRoundedRect(ctx, hx + 18, hy + 17, 44, 44, 10);
  ctx.fill();
  // Mini kanban bars inside icon badge
  ctx.fillStyle = '#2e2636';
  ctx.fillRect(hx + 26, hy + 26, 7, 24);
  ctx.fillRect(hx + 36, hy + 26, 7, 17);
  ctx.fillRect(hx + 46, hy + 26, 7, 11);

  // Board Title & Subtitle
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fffbeb';
  ctx.font = 'bold 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('OFFICE TASK BOARD', hx + 76, hy + 16);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '600 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const subtitle = summary.isPlaceholder
    ? 'PRESS [E] TO MANAGE SPRINT TASKS'
    : `${summary.totalActive} ACTIVE TASK${summary.totalActive === 1 ? '' : 'S'}  ·  LIVE SYNC`;
  ctx.fillText(subtitle, hx + 76, hy + 48);

  // Sprint Progress Bar (right-center of header)
  const barW = 210;
  const barH = 14;
  const barX = hx + hw - barW - 220;
  const barY = hy + 44;

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SPRINT PROGRESS', barX, hy + 21);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#34d399';
  ctx.fillText(`${summary.completionPercent}%`, barX + barW, hy + 21);
  ctx.textAlign = 'left';

  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  drawRoundedRect(ctx, barX, barY, barW, barH, 7);
  ctx.fill();

  const fillW = Math.max(summary.completionPercent > 0 ? 14 : 0, (barW * summary.completionPercent) / 100);
  if (fillW > 0) {
    const progGrad = ctx.createLinearGradient(barX, barY, barX + barW, barY);
    progGrad.addColorStop(0, '#38bdf8');
    progGrad.addColorStop(1, '#34d399');
    ctx.fillStyle = progGrad;
    drawRoundedRect(ctx, barX, barY, fillW, barH, 7);
    ctx.fill();
  }

  // Right summary stat chips
  const statChips = [
    { label: 'TODO', value: summary.columns.todo.total, bg: 'rgba(245, 158, 11, 0.22)', text: '#fcd34d' },
    { label: 'LIVE', value: summary.columns.in_progress.total, bg: 'rgba(56, 189, 248, 0.22)', text: '#7dd3fc' },
    { label: 'DONE', value: summary.columns.done.total, bg: 'rgba(16, 185, 129, 0.22)', text: '#6ee7b7' }
  ];
  statChips.forEach((chip, idx) => {
    const cx = hx + hw - 198 + idx * 62;
    const cy = hy + 16;
    ctx.fillStyle = chip.bg;
    drawRoundedRect(ctx, cx, cy, 56, 46, 10);
    ctx.fill();

    ctx.textAlign = 'center';
    ctx.fillStyle = chip.text;
    ctx.font = 'bold 20px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(String(chip.value), cx + 28, cy + 7);
    ctx.font = 'bold 10px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(chip.label, cx + 28, cy + 30);
  });
  ctx.textAlign = 'left';

  // 3. Three Kanban Columns
  const colH = H - LAYOUT.colTopY - LAYOUT.colBottomMargin;

  COLUMN_META.forEach((col, colIdx) => {
    const colX = LAYOUT.marginX + colIdx * (COL_WIDTH + LAYOUT.colGap);
    const colY = LAYOUT.colTopY;
    const colData = summary.columns[col.key];

    // Column tray background
    ctx.fillStyle = col.trayBg;
    drawRoundedRect(ctx, colX, colY, COL_WIDTH, colH, 14);
    ctx.fill();
    ctx.strokeStyle = col.trayBorder;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Column header pill
    ctx.fillStyle = col.headerBg;
    drawRoundedRect(ctx, colX + 8, colY + 8, COL_WIDTH - 16, LAYOUT.colHeaderH - 4, 10);
    ctx.fill();

    // Header label
    ctx.fillStyle = col.headerText;
    ctx.font = 'bold 17px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(col.label, colX + 22, colY + 8 + (LAYOUT.colHeaderH - 4) / 2);

    // Count circle badge on right of column header
    const badgeCx = colX + COL_WIDTH - 28;
    const badgeCy = colY + 8 + (LAYOUT.colHeaderH - 4) / 2;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(colData.total), badgeCx, badgeCy + 0.5);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';

    // Cards inside column
    const cardsStartY = colY + LAYOUT.colHeaderH + 14;
    if (colData.cards.length === 0) {
      // Subtle empty-lane dashed outline
      ctx.save();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.28)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      drawRoundedRect(ctx, colX + 16, cardsStartY + 12, COL_WIDTH - 32, 92, 12);
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 15px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No tasks here yet', colX + COL_WIDTH / 2, cardsStartY + 48);
      ctx.textAlign = 'left';
    } else {
      colData.cards.forEach((card, cardIdx) => {
        const cardX = colX + LAYOUT.cardPadX;
        const cardY = cardsStartY + cardIdx * (LAYOUT.cardH + LAYOUT.cardGap);
        const cardW = COL_WIDTH - LAYOUT.cardPadX * 2;
        const cardH = LAYOUT.cardH;
        const palette = CARD_PALETTES[card.variant];

        // Card drop shadow
        ctx.fillStyle = 'rgba(30, 41, 59, 0.14)';
        drawRoundedRect(ctx, cardX + 3, cardY + 5, cardW, cardH, 11);
        ctx.fill();

        // Card paper body
        ctx.fillStyle = palette.bg;
        drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 11);
        ctx.fill();
        ctx.strokeStyle = 'rgba(30, 41, 59, 0.12)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        // Left colored accent stripe
        ctx.fillStyle = palette.stripe;
        drawRoundedRect(ctx, cardX + 5, cardY + 8, 7, cardH - 16, 4);
        ctx.fill();

        // Subtle push-pin shadow dot at top-center (aligns with 3D pin)
        ctx.fillStyle = 'rgba(30, 41, 59, 0.22)';
        ctx.beginPath();
        ctx.arc(cardX + cardW / 2 + 2, cardY + 12, 5.5, 0, Math.PI * 2);
        ctx.fill();

        // Card title (2 wrapped lines)
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 17px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const lines = wrapTextLines(ctx, card.title, cardW - 34, 2);
        lines.forEach((line, lineIdx) => {
          ctx.fillText(line, cardX + 20, cardY + 24 + lineIdx * 23);
        });

        // Bottom metadata bar: Assignee pill on left, Issue/Status pill on right
        const metaY = cardY + cardH - 32;
        const assigneeLabel = card.assigneeName ?? 'Unassigned';
        ctx.font = 'bold 12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        const pillTextW = Math.min(145, ctx.measureText(assigneeLabel).width + 24);

        ctx.fillStyle = palette.badgeBg;
        drawRoundedRect(ctx, cardX + 20, metaY, pillTextW, 22, 11);
        ctx.fill();

        // Tiny status dot inside assignee pill
        ctx.fillStyle = palette.stripe;
        ctx.beginPath();
        ctx.arc(cardX + 30, metaY + 11, 4, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = palette.badgeText;
        const clippedAssignee =
          wrapTextLines(ctx, assigneeLabel, pillTextW - 22, 1)[0] ?? assigneeLabel;
        ctx.fillText(clippedAssignee, cardX + 39, metaY + 5);

        // Right-hand badge (GitHub #issue or status label)
        const rightLabel =
          card.issueNumber !== null
            ? `#${card.issueNumber}`
            : card.variant === 'failed'
              ? 'FAILED'
              : card.variant === 'in_progress'
                ? 'LIVE'
                : card.variant === 'completed'
                  ? 'DONE'
                  : null;
        if (rightLabel) {
          const rw = ctx.measureText(rightLabel).width + 16;
          const rx = cardX + cardW - rw - 10;
          ctx.fillStyle = card.variant === 'failed' ? '#e11d48' : 'rgba(30, 41, 59, 0.08)';
          drawRoundedRect(ctx, rx, metaY, rw, 22, 11);
          ctx.fill();

          ctx.fillStyle = card.variant === 'failed' ? '#ffffff' : '#475569';
          ctx.textAlign = 'center';
          ctx.fillText(rightLabel, rx + rw / 2, metaY + 5);
          ctx.textAlign = 'left';
        }
      });

      // Overflow indicator if more than 3 cards in this column
      if (colData.overflow > 0) {
        const overY = colY + colH - 30;
        ctx.fillStyle = 'rgba(30, 41, 59, 0.10)';
        drawRoundedRect(ctx, colX + COL_WIDTH / 2 - 64, overY, 128, 22, 11);
        ctx.fill();

        ctx.fillStyle = '#475569';
        ctx.font = 'bold 12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`+${colData.overflow} more tasks`, colX + COL_WIDTH / 2, overY + 5);
        ctx.textAlign = 'left';
      }
    }
  });

  return summary;
}

/**
 * Lifecycle manager for the offscreen Task Board canvas and `THREE.CanvasTexture`.
 */
export class TaskBoardTextureManager {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D;
  private disposed = false;

  constructor(tasks: readonly Task[] = [], agents: readonly Agent[] = []) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = TASK_BOARD_CANVAS_WIDTH;
    this.canvas.height = TASK_BOARD_CANVAS_HEIGHT;
    this.ctx = getSafeBoardContext(this.canvas);

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.colorSpace = THREE.SRGBColorSpace;

    this.update(tasks, agents);
  }

  public update(tasks: readonly Task[], agents: readonly Agent[]): BoardLayoutSummary {
    const summary = renderTaskBoardToContext(this.ctx, tasks, agents);
    if (!this.disposed) {
      this.texture.needsUpdate = true;
    }
    return summary;
  }

  public isDisposed(): boolean {
    return this.disposed;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.texture.dispose();
  }
}

export function createTaskBoardTexture(
  tasks: readonly Task[] = [],
  agents: readonly Agent[] = []
): TaskBoardTextureManager {
  return new TaskBoardTextureManager(tasks, agents);
}
