import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { soundEngine } from '../../audio/soundEngine.js';

export type MiniGameId = '2048' | 'minesweeper' | 'typing';

/* ============================================================================
 * 1. 2048 GAME
 * ========================================================================== */

type Board2048 = number[][];

function createEmptyBoard(): Board2048 {
  return Array.from({ length: 4 }, () => [0, 0, 0, 0]);
}

function addRandomTile(board: Board2048): Board2048 {
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (board[r]![c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return board;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)]!;
  const next = board.map((row) => [...row]);
  next[r]![c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; moved: boolean } {
  const nonZero = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const merged = nonZero[i]! * 2;
      out.push(merged);
      gained += merged;
      i++;
    } else {
      out.push(nonZero[i]!);
    }
  }
  while (out.length < 4) out.push(0);
  const moved = out.some((v, idx) => v !== row[idx]);
  return { row: out, gained, moved };
}

function rotateClockwise(board: Board2048): Board2048 {
  const next = createEmptyBoard();
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      next[c]![3 - r] = board[r]![c]!;
    }
  }
  return next;
}

function move2048(
  board: Board2048,
  dir: 'left' | 'right' | 'up' | 'down'
): { board: Board2048; gained: number; moved: boolean } {
  const rotations = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
  let working = board.map((r) => [...r]);
  for (let i = 0; i < rotations; i++) working = rotateClockwise(working);

  let totalGained = 0;
  let anyMoved = false;
  working = working.map((r) => {
    const res = slideRowLeft(r);
    totalGained += res.gained;
    if (res.moved) anyMoved = true;
    return res.row;
  });

  for (let i = 0; i < (4 - rotations) % 4; i++) working = rotateClockwise(working);
  return { board: anyMoved ? addRandomTile(working) : working, gained: totalGained, moved: anyMoved };
}

function canMove2048(board: Board2048): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = board[r]![c]!;
      if (v === 0) return true;
      if (r < 3 && board[r + 1]![c] === v) return true;
      if (c < 3 && board[r]![c + 1] === v) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, { bg: string; fg: string }> = {
  0: { bg: 'rgba(255,255,255,0.06)', fg: 'transparent' },
  2: { bg: '#e2e8f0', fg: '#0f172a' },
  4: { bg: '#fde68a', fg: '#0f172a' },
  8: { bg: '#fdba74', fg: '#0f172a' },
  16: { bg: '#fb923c', fg: '#ffffff' },
  32: { bg: '#f87171', fg: '#ffffff' },
  64: { bg: '#ef4444', fg: '#ffffff' },
  128: { bg: '#facc15', fg: '#0f172a' },
  256: { bg: '#38bdf8', fg: '#0f172a' },
  512: { bg: '#818cf8', fg: '#ffffff' },
  1024: { bg: '#c084fc', fg: '#ffffff' },
  2048: { bg: '#34d399', fg: '#0f172a' }
};

function Game2048(): React.JSX.Element {
  const [board, setBoard] = useState<Board2048>(() => addRandomTile(addRandomTile(createEmptyBoard())));
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('personal_os_2048_best') ?? '0') || 0;
    } catch {
      return 0;
    }
  });

  const gameOver = useMemo(() => !canMove2048(board), [board]);

  const handleMove = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      setBoard((prev) => {
        const res = move2048(prev, dir);
        if (!res.moved) return prev;
        if (res.gained > 0) {
          soundEngine.play('activate');
          setScore((s) => {
            const next = s + res.gained;
            setBest((b) => {
              const updated = Math.max(b, next);
              try {
                localStorage.setItem('personal_os_2048_best', String(updated));
              } catch {
                /* ignore */
              }
              return updated;
            });
            return next;
          });
        }
        return res.board;
      });
    },
    []
  );

  const reset = (): void => {
    setBoard(addRandomTile(addRandomTile(createEmptyBoard())));
    setScore(0);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleMove('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleMove('right');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleMove('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleMove('down');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleMove]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{ padding: '6px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.08)' }}>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>SCORE </span>
          <strong style={{ fontSize: 16, color: '#f8fafc' }}>{score}</strong>
        </div>
        <div style={{ padding: '6px 14px', borderRadius: 8, background: 'rgba(255,255,255,0.08)' }}>
          <span style={{ fontSize: 11, color: '#94a3b8' }}>BEST </span>
          <strong style={{ fontSize: 16, color: '#fbbf24' }}>{best}</strong>
        </div>
        <button
          type="button"
          onClick={reset}
          style={{
            padding: '6px 14px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(99,102,241,0.25)',
            color: '#f8fafc',
            cursor: 'pointer',
            fontWeight: 600
          }}
        >
          New Game
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 68px)',
          gap: 8,
          padding: 10,
          borderRadius: 12,
          background: 'rgba(15,23,42,0.85)',
          border: '1px solid rgba(255,255,255,0.12)'
        }}
      >
        {board.flatMap((row, r) =>
          row.map((val, c) => {
            const style = TILE_COLORS[val] ?? { bg: '#10b981', fg: '#ffffff' };
            return (
              <div
                key={`${r}-${c}`}
                style={{
                  width: 68,
                  height: 68,
                  borderRadius: 8,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: val >= 1024 ? 18 : 22,
                  background: style.bg,
                  color: style.fg,
                  transition: 'background 0.12s ease'
                }}
              >
                {val > 0 ? val : ''}
              </div>
            );
          })
        )}
      </div>

      {gameOver && (
        <div style={{ color: '#fb7185', fontWeight: 700, fontSize: 14 }}>
          No moves left! Click New Game to play again.
        </div>
      )}
      <div style={{ fontSize: 12, color: '#94a3b8' }}>Use Arrow Keys or WASD to merge tiles</div>
    </div>
  );
}

/* ============================================================================
 * 2. MINESWEEPER (9x9, 10 Mines)
 * ========================================================================== */

interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

const MINE_SIZE = 9;
const MINE_COUNT = 10;

function createMineBoard(): MineCell[][] {
  const grid: MineCell[][] = Array.from({ length: MINE_SIZE }, () =>
    Array.from({ length: MINE_SIZE }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0
    }))
  );
  let placed = 0;
  while (placed < MINE_COUNT) {
    const r = Math.floor(Math.random() * MINE_SIZE);
    const c = Math.floor(Math.random() * MINE_SIZE);
    if (!grid[r]![c]!.mine) {
      grid[r]![c]!.mine = true;
      placed++;
    }
  }
  for (let r = 0; r < MINE_SIZE; r++) {
    for (let c = 0; c < MINE_SIZE; c++) {
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < MINE_SIZE && nc >= 0 && nc < MINE_SIZE && grid[nr]![nc]!.mine) {
            count++;
          }
        }
      }
      grid[r]![c]!.adjacent = count;
    }
  }
  return grid;
}

function MinesweeperGame(): React.JSX.Element {
  const [grid, setGrid] = useState<MineCell[][]>(() => createMineBoard());
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');
  const [flagMode, setFlagMode] = useState(false);

  const flagsLeft = useMemo(() => {
    let used = 0;
    for (const row of grid) for (const cell of row) if (cell.flagged) used++;
    return MINE_COUNT - used;
  }, [grid]);

  const reset = (): void => {
    setGrid(createMineBoard());
    setStatus('playing');
  };

  const toggleFlag = (r: number, c: number): void => {
    if (status !== 'playing') return;
    setGrid((prev) => {
      const cell = prev[r]![c]!;
      if (cell.revealed) return prev;
      const next = prev.map((row) => row.map((item) => ({ ...item })));
      next[r]![c]!.flagged = !next[r]![c]!.flagged;
      return next;
    });
  };

  const revealCell = (r: number, c: number): void => {
    if (status !== 'playing') return;
    if (flagMode) {
      toggleFlag(r, c);
      return;
    }
    setGrid((prev) => {
      const target = prev[r]![c]!;
      if (target.revealed || target.flagged) return prev;
      const next = prev.map((row) => row.map((item) => ({ ...item })));

      if (target.mine) {
        for (const row of next) for (const cell of row) if (cell.mine) cell.revealed = true;
        setStatus('lost');
        return next;
      }

      const stack: Array<[number, number]> = [[r, c]];
      while (stack.length > 0) {
        const [cr, cc] = stack.pop()!;
        const cell = next[cr]![cc]!;
        if (cell.revealed || cell.flagged) continue;
        cell.revealed = true;
        if (cell.adjacent === 0) {
          for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
              const nr = cr + dr;
              const nc = cc + dc;
              if (nr >= 0 && nr < MINE_SIZE && nc >= 0 && nc < MINE_SIZE && !next[nr]![nc]!.revealed) {
                stack.push([nr, nc]);
              }
            }
          }
        }
      }

      const unrevealedSafe = next
        .flat()
        .filter((cell) => !cell.mine && !cell.revealed).length;
      if (unrevealedSafe === 0) {
        setStatus('won');
        soundEngine.play('chime-complete');
      } else {
        soundEngine.play('activate');
      }
      return next;
    });
  };

  const numColor = ['', '#38bdf8', '#4ade80', '#f87171', '#a78bfa', '#fbbf24', '#2dd4bf', '#f472b6', '#e2e8f0'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ padding: '5px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.08)', fontSize: 13 }}>
          Mines left: <strong style={{ color: '#fb923c' }}>{flagsLeft}</strong>
        </div>
        <button
          type="button"
          onClick={() => setFlagMode((f) => !f)}
          style={{
            padding: '5px 12px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.2)',
            background: flagMode ? '#f59e0b' : 'rgba(255,255,255,0.08)',
            color: flagMode ? '#0f172a' : '#f8fafc',
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 12
          }}
        >
          {flagMode ? '🚩 Flag Mode ON' : '⛏️ Dig Mode'}
        </button>
        <button
          type="button"
          onClick={reset}
          style={{
            padding: '5px 12px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(99,102,241,0.25)',
            color: '#f8fafc',
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 12
          }}
        >
          Reset
        </button>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${MINE_SIZE}, 32px)`,
          gap: 3,
          padding: 8,
          borderRadius: 10,
          background: 'rgba(15,23,42,0.85)',
          border: '1px solid rgba(255,255,255,0.12)'
        }}
      >
        {grid.flatMap((row, r) =>
          row.map((cell, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => revealCell(r, c)}
              onContextMenu={(e) => {
                e.preventDefault();
                toggleFlag(r, c);
              }}
              style={{
                width: 32,
                height: 32,
                borderRadius: 5,
                border: 'none',
                cursor: status === 'playing' ? 'pointer' : 'default',
                fontWeight: 800,
                fontSize: 14,
                background: cell.revealed
                  ? cell.mine
                    ? '#ef4444'
                    : 'rgba(255,255,255,0.08)'
                  : 'rgba(148,163,184,0.28)',
                color: cell.revealed && !cell.mine ? numColor[cell.adjacent] : '#f8fafc'
              }}
            >
              {cell.revealed
                ? cell.mine
                  ? '💣'
                  : cell.adjacent > 0
                    ? cell.adjacent
                    : ''
                : cell.flagged
                  ? '🚩'
                  : ''}
            </button>
          ))
        )}
      </div>

      {status === 'won' && <div style={{ color: '#34d399', fontWeight: 700 }}>Board cleared! Nice work!</div>}
      {status === 'lost' && <div style={{ color: '#fb7185', fontWeight: 700 }}>Boom! Hit a mine. Try again!</div>}
      <div style={{ fontSize: 12, color: '#94a3b8' }}>Left-click to dig • Right-click (or Flag Mode) to flag</div>
    </div>
  );
}

/* ============================================================================
 * 3. CODE TYPING SPRINT
 * ========================================================================== */

const CODE_SNIPPETS: readonly string[] = [
  'const office = rooms.filter((r) => r.mood === "cozy");',
  'async function spawnAgent(taskId: string) { return await api.run(taskId); }',
  'export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));',
  'const score = hits.reduce((sum, hit) => sum + hit.points, 0);'
] as const;

function TypingSprintGame(): React.JSX.Element {
  const [snippetIdx, setSnippetIdx] = useState(0);
  const [typed, setTyped] = useState('');
  const [startMs, setStartMs] = useState<number | null>(null);
  const [finishedWpm, setFinishedWpm] = useState<number | null>(null);

  const snippet = CODE_SNIPPETS[snippetIdx % CODE_SNIPPETS.length]!;

  const accuracy = useMemo(() => {
    if (typed.length === 0) return 100;
    let correct = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === snippet[i]) correct++;
    }
    return Math.round((correct / typed.length) * 100);
  }, [typed, snippet]);

  const handleChange = (val: string): void => {
    if (startMs === null && val.length > 0) setStartMs(Date.now());
    setTyped(val);
    if (val === snippet && startMs !== null) {
      const elapsedMin = Math.max(0.02, (Date.now() - startMs) / 60000);
      const words = snippet.length / 5;
      setFinishedWpm(Math.round(words / elapsedMin));
      soundEngine.play('chime-complete');
    }
  };

  const nextSnippet = (): void => {
    setSnippetIdx((i) => (i + 1) % CODE_SNIPPETS.length);
    setTyped('');
    setStartMs(null);
    setFinishedWpm(null);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 560, margin: '0 auto' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 13, color: '#94a3b8' }}>
          Accuracy: <strong style={{ color: '#38bdf8' }}>{accuracy}%</strong>
        </span>
        {finishedWpm !== null && (
          <span style={{ fontSize: 14, color: '#34d399', fontWeight: 700 }}>
            Completed! {finishedWpm} WPM
          </span>
        )}
        <button
          type="button"
          onClick={nextSnippet}
          style={{
            padding: '5px 12px',
            borderRadius: 8,
            border: '1px solid rgba(255,255,255,0.2)',
            background: 'rgba(99,102,241,0.25)',
            color: '#f8fafc',
            cursor: 'pointer',
            fontWeight: 600,
            fontSize: 12
          }}
        >
          Next Snippet
        </button>
      </div>

      <div
        style={{
          padding: 16,
          borderRadius: 10,
          background: 'rgba(15,23,42,0.9)',
          border: '1px solid rgba(255,255,255,0.12)',
          fontFamily: 'monospace',
          fontSize: 16,
          lineHeight: 1.6,
          letterSpacing: 0.4
        }}
      >
        {snippet.split('').map((ch, idx) => {
          const isTyped = idx < typed.length;
          const isCorrect = isTyped && typed[idx] === ch;
          return (
            <span
              key={idx}
              style={{
                color: !isTyped ? '#64748b' : isCorrect ? '#34d399' : '#fb7185',
                background: idx === typed.length ? 'rgba(56,189,248,0.25)' : 'transparent',
                borderRadius: 2
              }}
            >
              {ch}
            </span>
          );
        })}
      </div>

      <input
        type="text"
        value={typed}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Start typing the code snippet above..."
        autoFocus
        style={{
          padding: '10px 14px',
          borderRadius: 8,
          border: '1px solid rgba(255,255,255,0.2)',
          background: 'rgba(15,23,42,0.75)',
          color: '#f8fafc',
          fontFamily: 'monospace',
          fontSize: 14,
          outline: 'none'
        }}
      />
    </div>
  );
}

/* ============================================================================
 * DESKTOP MINI-GAMES HUB
 * ========================================================================== */

export function MiniGamesApp(): React.JSX.Element {
  const [activeGame, setActiveGame] = useState<MiniGameId>('2048');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8 }}>
        {(
          [
            { id: '2048', label: '🧩 2048' },
            { id: 'minesweeper', label: '💣 Minesweeper' },
            { id: 'typing', label: '⌨️ Code Typing Sprint' }
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveGame(tab.id)}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.15)',
              background: activeGame === tab.id ? '#6366f1' : 'rgba(255,255,255,0.06)',
              color: '#f8fafc',
              cursor: 'pointer',
              fontWeight: 700,
              fontSize: 13
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        style={{
          padding: 18,
          borderRadius: 12,
          background: 'rgba(15,23,42,0.55)',
          border: '1px solid rgba(255,255,255,0.08)'
        }}
      >
        {activeGame === '2048' && <Game2048 />}
        {activeGame === 'minesweeper' && <MinesweeperGame />}
        {activeGame === 'typing' && <TypingSprintGame />}
      </div>
    </div>
  );
}
