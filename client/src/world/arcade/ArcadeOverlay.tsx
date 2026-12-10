import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { ArcadeGameId } from '../worldConfig.js';
import { soundEngine } from '../../audio/soundEngine.js';

export interface ArcadeOverlayProps {
  game: ArcadeGameId | null;
  onClose: () => void;
}

const SNAKE_GRID = 16;
const SNAKE_CELL = 20;
const CANVAS_SIZE = SNAKE_GRID * SNAKE_CELL; // 320x320

function readHighScore(key: string): number {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(key: string, score: number): void {
  try {
    window.localStorage.setItem(key, String(score));
  } catch {
    /* ignore storage errors in restricted environments */
  }
}

function NeonSnakeGame(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => readHighScore('creature_arcade_high_snake'));
  const [gameOver, setGameOver] = useState(false);

  const stateRef = useRef({
    snake: [
      { x: 8, y: 8 },
      { x: 7, y: 8 },
      { x: 6, y: 8 }
    ],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    food: { x: 12, y: 8 },
    score: 0,
    over: false
  });

  const resetGame = useCallback(() => {
    stateRef.current = {
      snake: [
        { x: 8, y: 8 },
        { x: 7, y: 8 },
        { x: 6, y: 8 }
      ],
      dir: { x: 1, y: 0 },
      nextDir: { x: 1, y: 0 },
      food: { x: 12, y: 8 },
      score: 0,
      over: false
    };
    setScore(0);
    setGameOver(false);
    soundEngine.play('activate');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const s = stateRef.current;
      if (s.over && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        resetGame();
        return;
      }
      if ((e.code === 'ArrowUp' || e.code === 'KeyW') && s.dir.y !== 1) {
        e.preventDefault();
        s.nextDir = { x: 0, y: -1 };
      } else if ((e.code === 'ArrowDown' || e.code === 'KeyS') && s.dir.y !== -1) {
        e.preventDefault();
        s.nextDir = { x: 0, y: 1 };
      } else if ((e.code === 'ArrowLeft' || e.code === 'KeyA') && s.dir.x !== 1) {
        e.preventDefault();
        s.nextDir = { x: -1, y: 0 };
      } else if ((e.code === 'ArrowRight' || e.code === 'KeyD') && s.dir.x !== -1) {
        e.preventDefault();
        s.nextDir = { x: 1, y: 0 };
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [resetGame]);

  useEffect(() => {
    const draw = (): void => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const s = stateRef.current;

      ctx.fillStyle = '#090d16';
      ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

      // Subtle grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 1;
      for (let i = 1; i < SNAKE_GRID; i++) {
        ctx.beginPath();
        ctx.moveTo(i * SNAKE_CELL, 0);
        ctx.lineTo(i * SNAKE_CELL, CANVAS_SIZE);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * SNAKE_CELL);
        ctx.lineTo(CANVAS_SIZE, i * SNAKE_CELL);
        ctx.stroke();
      }

      // Food
      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(
        s.food.x * SNAKE_CELL + SNAKE_CELL / 2,
        s.food.y * SNAKE_CELL + SNAKE_CELL / 2,
        SNAKE_CELL * 0.36,
        0,
        Math.PI * 2
      );
      ctx.fill();

      // Snake
      s.snake.forEach((seg, idx) => {
        ctx.fillStyle = idx === 0 ? '#38bdf8' : '#0ea5e9';
        ctx.fillRect(
          seg.x * SNAKE_CELL + 2,
          seg.y * SNAKE_CELL + 2,
          SNAKE_CELL - 4,
          SNAKE_CELL - 4
        );
      });
    };

    draw();
    const timer = window.setInterval(() => {
      const s = stateRef.current;
      if (s.over) return;
      s.dir = s.nextDir;
      const head = { x: s.snake[0].x + s.dir.x, y: s.snake[0].y + s.dir.y };
      const hitWall = head.x < 0 || head.x >= SNAKE_GRID || head.y < 0 || head.y >= SNAKE_GRID;
      const hitSelf = s.snake.some((seg) => seg.x === head.x && seg.y === head.y);
      if (hitWall || hitSelf) {
        s.over = true;
        setGameOver(true);
        soundEngine.play('chime-error');
        return;
      }

      const nextSnake = [head, ...s.snake];
      if (head.x === s.food.x && head.y === s.food.y) {
        s.score += 10;
        setScore(s.score);
        soundEngine.play('hover');
        setHighScore((prev) => {
          const nextBest = Math.max(prev, s.score);
          if (nextBest > prev) saveHighScore('creature_arcade_high_snake', nextBest);
          return nextBest;
        });
        // Pick unoccupied food cell
        const occupied = new Set(nextSnake.map((p) => `${p.x},${p.y}`));
        const free: Array<{ x: number; y: number }> = [];
        for (let y = 0; y < SNAKE_GRID; y++) {
          for (let x = 0; x < SNAKE_GRID; x++) {
            if (!occupied.has(`${x},${y}`)) free.push({ x, y });
          }
        }
        if (free.length > 0) {
          s.food = free[Math.floor(Math.random() * free.length)];
        }
      } else {
        nextSnake.pop();
      }
      s.snake = nextSnake;
      draw();
    }, 130);

    return () => window.clearInterval(timer);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', width: CANVAS_SIZE, fontFamily: 'monospace', fontSize: 13 }}>
        <span style={{ color: '#38bdf8' }}>SCORE: {score}</span>
        <span style={{ color: '#fbbf24' }}>BEST: {highScore}</span>
      </div>
      <div style={{ position: 'relative', width: CANVAS_SIZE, height: CANVAS_SIZE }}>
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          data-testid="arcade-snake-canvas"
          style={{ border: '2px solid #38bdf8', borderRadius: 8, display: 'block' }}
        />
        {gameOver && (
          <div
            data-testid="arcade-game-over"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(9, 13, 22, 0.84)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              borderRadius: 8
            }}
          >
            <div style={{ color: '#f43f5e', fontFamily: 'monospace', fontSize: 20, fontWeight: 700 }}>
              GAME OVER
            </div>
            <button type="button" className="game-btn game-btn-primary" onClick={resetGame}>
              Play Again (Space)
            </button>
          </div>
        )}
      </div>
      <div style={{ color: '#94a3b8', fontSize: 12, fontFamily: 'monospace' }}>
        WASD or Arrow Keys to steer
      </div>
    </div>
  );
}

const BRICK_ROWS = 4;
const BRICK_COLS = 8;
const BRICK_COLORS = ['#f43f5e', '#fb923c', '#facc15', '#34d399'] as const;

function PixelBreakerGame(): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => readHighScore('creature_arcade_high_breakout'));
  const [status, setStatus] = useState<'playing' | 'won' | 'lost'>('playing');

  const createBricks = () =>
    Array.from({ length: BRICK_ROWS * BRICK_COLS }, (_, idx) => {
      const row = Math.floor(idx / BRICK_COLS);
      const col = idx % BRICK_COLS;
      return {
        x: 12 + col * 38,
        y: 26 + row * 18,
        w: 32,
        h: 11,
        color: BRICK_COLORS[row % BRICK_COLORS.length],
        alive: true
      };
    });

  const stateRef = useRef({
    paddleX: 128,
    paddleW: 64,
    ballX: 160,
    ballY: 250,
    vx: 2.3,
    vy: -2.6,
    bricks: createBricks(),
    keys: { left: false, right: false },
    score: 0,
    status: 'playing' as 'playing' | 'won' | 'lost'
  });

  const resetGame = useCallback(() => {
    stateRef.current = {
      paddleX: 128,
      paddleW: 64,
      ballX: 160,
      ballY: 250,
      vx: 2.3,
      vy: -2.6,
      bricks: createBricks(),
      keys: { left: false, right: false },
      score: 0,
      status: 'playing'
    };
    setScore(0);
    setStatus('playing');
    soundEngine.play('activate');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      const s = stateRef.current;
      if (s.status !== 'playing' && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        resetGame();
        return;
      }
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') s.keys.left = true;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') s.keys.right = true;
    };
    const onKeyUp = (e: KeyboardEvent): void => {
      const s = stateRef.current;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') s.keys.left = false;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') s.keys.right = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [resetGame]);

  useEffect(() => {
    let rafId = 0;
    const step = (): void => {
      const canvas = canvasRef.current;
      const s = stateRef.current;
      if (s.status === 'playing') {
        if (s.keys.left) s.paddleX = Math.max(4, s.paddleX - 4.4);
        if (s.keys.right) s.paddleX = Math.min(CANVAS_SIZE - s.paddleW - 4, s.paddleX + 4.4);

        s.ballX += s.vx;
        s.ballY += s.vy;

        if (s.ballX <= 6 || s.ballX >= CANVAS_SIZE - 6) s.vx *= -1;
        if (s.ballY <= 6) s.vy = Math.abs(s.vy);

        // Paddle bounce
        if (
          s.vy > 0 &&
          s.ballY >= 286 &&
          s.ballY <= 296 &&
          s.ballX >= s.paddleX - 4 &&
          s.ballX <= s.paddleX + s.paddleW + 4
        ) {
          const hitOffset = (s.ballX - (s.paddleX + s.paddleW / 2)) / (s.paddleW / 2);
          s.vx = hitOffset * 3.4;
          s.vy = -Math.abs(s.vy);
          soundEngine.play('hover');
        }

        // Brick collisions
        for (const brick of s.bricks) {
          if (!brick.alive) continue;
          if (
            s.ballX >= brick.x - 4 &&
            s.ballX <= brick.x + brick.w + 4 &&
            s.ballY >= brick.y - 4 &&
            s.ballY <= brick.y + brick.h + 4
          ) {
            brick.alive = false;
            s.vy *= -1;
            s.score += 20;
            setScore(s.score);
            soundEngine.play('activate');
            setHighScore((prev) => {
              const nextBest = Math.max(prev, s.score);
              if (nextBest > prev) saveHighScore('creature_arcade_high_breakout', nextBest);
              return nextBest;
            });
            break;
          }
        }

        if (s.bricks.every((b) => !b.alive)) {
          s.status = 'won';
          setStatus('won');
          soundEngine.play('chime-complete');
        } else if (s.ballY > CANVAS_SIZE + 8) {
          s.status = 'lost';
          setStatus('lost');
          soundEngine.play('chime-error');
        }
      }

      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#090d16';
          ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
          for (const brick of s.bricks) {
            if (!brick.alive) continue;
            ctx.fillStyle = brick.color;
            ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
          }
          ctx.fillStyle = '#fbbf24';
          ctx.fillRect(s.paddleX, 292, s.paddleW, 10);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(s.ballX, s.ballY, 6, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      rafId = window.requestAnimationFrame(step);
    };
    rafId = window.requestAnimationFrame(step);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', width: CANVAS_SIZE, fontFamily: 'monospace', fontSize: 13 }}>
        <span style={{ color: '#ec4899' }}>SCORE: {score}</span>
        <span style={{ color: '#fbbf24' }}>BEST: {highScore}</span>
      </div>
      <div style={{ position: 'relative', width: CANVAS_SIZE, height: CANVAS_SIZE }}>
        <canvas
          ref={canvasRef}
          width={CANVAS_SIZE}
          height={CANVAS_SIZE}
          data-testid="arcade-breakout-canvas"
          style={{ border: '2px solid #ec4899', borderRadius: 8, display: 'block' }}
        />
        {status !== 'playing' && (
          <div
            data-testid="arcade-game-over"
            style={{
              position: 'absolute',
              inset: 0,
              background: 'rgba(9, 13, 22, 0.84)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              borderRadius: 8
            }}
          >
            <div
              style={{
                color: status === 'won' ? '#34d399' : '#f43f5e',
                fontFamily: 'monospace',
                fontSize: 20,
                fontWeight: 700
              }}
            >
              {status === 'won' ? 'STAGE CLEAR!' : 'GAME OVER'}
            </div>
            <button type="button" className="game-btn game-btn-primary" onClick={resetGame}>
              Play Again (Space)
            </button>
          </div>
        )}
      </div>
      <div style={{ color: '#94a3b8', fontSize: 12, fontFamily: 'monospace' }}>
        A / D or Left / Right Arrow to move paddle
      </div>
    </div>
  );
}

/** Full-screen modal overlay for playing the Breakroom arcade cabinets. */
export function ArcadeOverlay({ game, onClose }: ArcadeOverlayProps): React.JSX.Element | null {
  useEffect(() => {
    if (!game) return;
    try {
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      /* ignore pointer lock errors in headless test environments */
    }
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [game, onClose]);

  if (!game) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={game === 'snake' ? 'Neon Snake Arcade' : 'Pixel Breaker Arcade'}
      data-testid="arcade-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1200,
        background: 'rgba(15, 23, 42, 0.82)',
        backdropFilter: 'blur(6px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 16
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: '#111827',
          border: `3px solid ${game === 'snake' ? '#38bdf8' : '#ec4899'}`,
          borderRadius: 16,
          padding: '20px 24px',
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 14,
          color: '#f8fafc'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
          <h2 style={{ margin: 0, fontFamily: 'monospace', fontSize: 18, letterSpacing: 1 }}>
            {game === 'snake' ? '🕹️ NEON SNAKE' : '🧱 PIXEL BREAKER'}
          </h2>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            data-testid="arcade-close-btn"
            onClick={onClose}
          >
            Close (Esc)
          </button>
        </div>

        {game === 'snake' ? <NeonSnakeGame /> : <PixelBreakerGame />}
      </div>
    </div>
  );
}
