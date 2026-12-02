/**
 * Phase 20.1: Full-Screen Cartoon HUD Drawing Interface (`WhiteboardOverlay.tsx`)
 * Provides freehand markers (4 colors, 3 widths), felt eraser, draggable pastel sticky notes,
 * undo/redo (Ctrl+Z / Ctrl+Y), clear board confirmation modal, Escape-to-close, and
 * real-time offscreen canvas texture mirroring.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSafe2dContext } from '../tv/CctvChannel.js';
import {
  WHITEBOARD_CANVAS_RESOLUTION,
  WHITEBOARD_MARKER_PALETTE,
  WHITEBOARD_STICKY_PALETTE,
  WHITEBOARD_STROKE_WIDTH_SPECS,
  type WhiteboardMarkerColor,
  type WhiteboardPoint,
  type WhiteboardSnapshot,
  type WhiteboardStickyColor,
  type WhiteboardStrokeWidth,
  type WhiteboardTool
} from './whiteboardTypes.js';
import {
  WhiteboardCanvas,
  getSharedConferenceWhiteboardCanvas,
  renderWhiteboardToContext
} from './WhiteboardCanvas.js';

interface StickyNoteTextareaProps {
  stickyId: string;
  text: string;
  onChangeText: (nextText: string) => void;
}

function StickyNoteTextarea({
  stickyId,
  text,
  onChangeText
}: StickyNoteTextareaProps): React.JSX.Element {
  const [draftText, setDraftText] = useState(text);

  useEffect(() => {
    setDraftText(text);
  }, [text]);

  return (
    <textarea
      aria-label="Sticky note text"
      data-testid={`whiteboard-sticky-input-${stickyId}`}
      value={draftText}
      placeholder="Write a note..."
      onChange={(e) => {
        const next = e.target.value;
        setDraftText(next);
        onChangeText(next);
      }}
      rows={3}
      style={{
        width: '100%',
        border: 'none',
        background: 'transparent',
        color: '#0f172a',
        fontSize: '12px',
        fontWeight: 600,
        resize: 'none',
        outline: 'none'
      }}
    />
  );
}

export interface WhiteboardOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  engine?: WhiteboardCanvas;
}

export function WhiteboardOverlay({
  isOpen,
  onClose,
  engine: externalEngine
}: WhiteboardOverlayProps): React.JSX.Element | null {
  const engine = useMemo(
    () => externalEngine ?? getSharedConferenceWhiteboardCanvas(),
    [externalEngine]
  );

  const [snapshot, setSnapshot] = useState<WhiteboardSnapshot>(() => engine.getSnapshot());
  const [activeTool, setActiveTool] = useState<WhiteboardTool>(() => engine.getTool());
  const [activeColor, setActiveColor] = useState<WhiteboardMarkerColor>(() => engine.getColor());
  const [activeWidth, setActiveWidth] = useState<WhiteboardStrokeWidth>(() =>
    engine.getStrokeWidth()
  );
  const [activeStickyColor, setActiveStickyColor] = useState<WhiteboardStickyColor>(() =>
    engine.getStickyColor()
  );
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const isDrawingRef = useRef(false);
  const draggingStickyRef = useRef<{
    id: string;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const syncDisplayCanvas = useCallback(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const ctx = getSafe2dContext(canvas);
    renderWhiteboardToContext(ctx, engine.getSnapshot(), engine.getInProgressStroke());
  }, [engine]);

  // Release pointer lock when opening the whiteboard modal
  useEffect(() => {
    if (!isOpen) return;
    try {
      if (typeof document !== 'undefined' && document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      /* ignore pointer lock errors in headless test environments */
    }
    setSnapshot(engine.getSnapshot());
    syncDisplayCanvas();
  }, [engine, isOpen, syncDisplayCanvas]);

  useEffect(() => {
    if (!isOpen) return;
    let rafId: number | null = null;
    const scheduleDisplaySync = (): void => {
      if (typeof requestAnimationFrame !== 'function') {
        syncDisplayCanvas();
        return;
      }
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        syncDisplayCanvas();
      });
    };
    const unsub = engine.subscribe((nextSnap) => {
      setSnapshot(nextSnap);
      scheduleDisplaySync();
    });
    syncDisplayCanvas();
    return () => {
      unsub();
      if (rafId !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafId);
      }
    };
  }, [engine, isOpen, syncDisplayCanvas]);

  const selectMarkerColor = useCallback(
    (color: WhiteboardMarkerColor) => {
      engine.setColor(color);
      engine.setTool('marker');
      setActiveColor(color);
      setActiveTool('marker');
    },
    [engine]
  );

  const selectStrokeWidth = useCallback(
    (width: WhiteboardStrokeWidth) => {
      engine.setStrokeWidth(width);
      setActiveWidth(width);
    },
    [engine]
  );

  const selectTool = useCallback(
    (tool: WhiteboardTool) => {
      engine.setTool(tool);
      setActiveTool(tool);
    },
    [engine]
  );

  const selectStickyColor = useCallback(
    (color: WhiteboardStickyColor) => {
      engine.setStickyColor(color);
      setActiveStickyColor(color);
      engine.setTool('sticky');
      setActiveTool('sticky');
    },
    [engine]
  );

  const handleAddSticky = useCallback(
    (x?: number, y?: number) => {
      const count = engine.getSnapshot().stickies.length;
      const defaultX = 64 + ((count * 168) % 720);
      const defaultY = 56 + (Math.floor(count / 4) * 124) % 340;
      engine.addSticky({
        x: x ?? defaultX,
        y: y ?? defaultY,
        color: activeStickyColor,
        text: ''
      });
    },
    [activeStickyColor, engine]
  );

  const handleUndo = useCallback(() => {
    engine.undo();
    setSnapshot(engine.getSnapshot());
    syncDisplayCanvas();
  }, [engine, syncDisplayCanvas]);

  const handleRedo = useCallback(() => {
    engine.redo();
    setSnapshot(engine.getSnapshot());
    syncDisplayCanvas();
  }, [engine, syncDisplayCanvas]);

  // Keyboard shortcuts: Escape closes modal; Ctrl+Z / Ctrl+Y trigger undo/redo
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setConfirmClearOpen(false);
        onClose();
        return;
      }

      const target = e.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT' || target.isContentEditable)
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        e.preventDefault();
        handleRedo();
      }
    };

    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleRedo, handleUndo, isOpen, onClose]);

  const resolveCanvasCoordinates = useCallback(
    (clientX: number, clientY: number): WhiteboardPoint => {
      const canvas = displayCanvasRef.current;
      if (!canvas) {
        return { x: clientX, y: clientY };
      }
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return {
          x: Math.max(0, Math.min(WHITEBOARD_CANVAS_RESOLUTION.width, clientX)),
          y: Math.max(0, Math.min(WHITEBOARD_CANVAS_RESOLUTION.height, clientY))
        };
      }
      const scaleX = WHITEBOARD_CANVAS_RESOLUTION.width / rect.width;
      const scaleY = WHITEBOARD_CANVAS_RESOLUTION.height / rect.height;
      return {
        x: Math.max(
          0,
          Math.min(WHITEBOARD_CANVAS_RESOLUTION.width, (clientX - rect.left) * scaleX)
        ),
        y: Math.max(
          0,
          Math.min(WHITEBOARD_CANVAS_RESOLUTION.height, (clientY - rect.top) * scaleY)
        )
      };
    },
    []
  );

  const handleCanvasPointerDown = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    const pt = resolveCanvasCoordinates(e.clientX, e.clientY);
    if (activeTool === 'sticky') {
      handleAddSticky(pt.x, pt.y);
      return;
    }
    isDrawingRef.current = true;
    if (activeTool === 'eraser') {
      engine.eraseAt(pt);
      syncDisplayCanvas();
    } else {
      engine.beginStroke(pt);
      syncDisplayCanvas();
    }
  };

  const handleCanvasPointerMove = (e: React.MouseEvent<HTMLCanvasElement>): void => {
    if (draggingStickyRef.current) {
      const pt = resolveCanvasCoordinates(e.clientX, e.clientY);
      engine.moveSticky(
        draggingStickyRef.current.id,
        pt.x - draggingStickyRef.current.offsetX,
        pt.y - draggingStickyRef.current.offsetY
      );
      return;
    }
    if (!isDrawingRef.current) return;
    const pt = resolveCanvasCoordinates(e.clientX, e.clientY);
    if (activeTool === 'eraser') {
      engine.eraseAt(pt);
      syncDisplayCanvas();
    } else if (activeTool === 'marker') {
      engine.appendStrokePoint(pt);
      syncDisplayCanvas();
    }
  };

  const handleCanvasPointerUp = (): void => {
    if (draggingStickyRef.current) {
      draggingStickyRef.current = null;
    }
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (activeTool === 'marker') {
      engine.endStroke();
      syncDisplayCanvas();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="whiteboard-overlay whiteboard-overlay-backdrop game-modal"
      data-testid="whiteboard-overlay"
      data-active-tool={activeTool}
      data-active-color={activeColor}
      data-active-width={String(activeWidth)}
      role="dialog"
      aria-modal="true"
      aria-label="Conference Room Interactive Whiteboard"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        background: 'rgba(15, 23, 42, 0.78)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px'
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="whiteboard-modal-card"
        style={{
          background: '#e2e8f0',
          border: '6px solid #94a3b8',
          borderRadius: '18px',
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
          padding: '16px',
          maxWidth: '1080px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px'
        }}
      >
        {/* Top Toolbar Header */}
        <div
          className="whiteboard-toolbar"
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            background: '#f1f5f9',
            padding: '10px 14px',
            borderRadius: '12px',
            border: '2px solid #cbd5e1'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <strong style={{ color: '#0f172a', fontSize: '1rem' }}>
              🖍️ Conference Room Whiteboard
            </strong>
          </div>

          {/* Freehand Marker Palette */}
          <div
            role="group"
            aria-label="Marker colors"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            {WHITEBOARD_MARKER_PALETTE.map((marker) => {
              const selected = activeTool === 'marker' && activeColor === marker.color;
              return (
                <button
                  key={marker.color}
                  type="button"
                  className="game-btn game-btn-xs"
                  aria-label={marker.label}
                  aria-pressed={selected}
                  data-testid={`whiteboard-color-${marker.color}`}
                  onClick={() => selectMarkerColor(marker.color)}
                  style={{
                    background: marker.color,
                    color: '#ffffff',
                    border: selected ? '3px solid #facc15' : '2px solid #ffffff',
                    borderRadius: '8px',
                    padding: '4px 10px',
                    fontWeight: 700
                  }}
                >
                  {marker.label.split(' ')[0]}
                </button>
              );
            })}
          </div>

          {/* Stroke Widths */}
          <div
            role="group"
            aria-label="Stroke width"
            style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
          >
            {WHITEBOARD_STROKE_WIDTH_SPECS.map((spec) => {
              const selected = activeWidth === spec.width;
              return (
                <button
                  key={spec.width}
                  type="button"
                  className={`game-btn game-btn-xs ${selected ? 'game-btn-primary' : 'game-btn-secondary'}`}
                  aria-pressed={selected}
                  data-testid={`whiteboard-width-${spec.width}`}
                  onClick={() => selectStrokeWidth(spec.width)}
                >
                  {spec.label} ({spec.width}px)
                </button>
              );
            })}
          </div>

          {/* Eraser & Sticky Note Tools */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              className={`game-btn game-btn-xs ${activeTool === 'eraser' ? 'game-btn-primary' : 'game-btn-secondary'}`}
              aria-pressed={activeTool === 'eraser'}
              data-testid="whiteboard-tool-eraser"
              onClick={() => selectTool('eraser')}
            >
              🧽 Felt Eraser
            </button>

            <button
              type="button"
              className={`game-btn game-btn-xs ${activeTool === 'sticky' ? 'game-btn-primary' : 'game-btn-secondary'}`}
              aria-pressed={activeTool === 'sticky'}
              data-testid="whiteboard-tool-sticky"
              onClick={() => selectTool('sticky')}
            >
              📝 Sticky Mode
            </button>

            {WHITEBOARD_STICKY_PALETTE.map((stickySpec) => (
              <button
                key={stickySpec.color}
                type="button"
                className="game-btn game-btn-xs"
                aria-label={`${stickySpec.label} Sticky`}
                aria-pressed={activeStickyColor === stickySpec.color}
                data-testid={`whiteboard-sticky-color-${stickySpec.color}`}
                onClick={() => selectStickyColor(stickySpec.color)}
                style={{
                  background: stickySpec.color,
                  color: '#0f172a',
                  border:
                    activeStickyColor === stickySpec.color
                      ? '2px solid #0f172a'
                      : '1px solid #94a3b8'
                }}
              >
                +{stickySpec.label}
              </button>
            ))}

            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              data-testid="whiteboard-add-sticky-btn"
              onClick={() => handleAddSticky()}
            >
              ➕ Add Sticky Note
            </button>
          </div>

          {/* Undo / Redo / Clear / Close Actions */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              data-testid="whiteboard-undo-btn"
              disabled={!engine.canUndo()}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
            >
              ↩ Undo
            </button>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              data-testid="whiteboard-redo-btn"
              disabled={!engine.canRedo()}
              onClick={handleRedo}
              title="Redo (Ctrl+Y)"
            >
              ↪ Redo
            </button>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-danger"
              data-testid="whiteboard-clear-btn"
              onClick={() => setConfirmClearOpen(true)}
            >
              🗑️ Clear Board
            </button>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              data-testid="whiteboard-close-btn"
              onClick={onClose}
            >
              ✕ Close [Esc]
            </button>
          </div>
        </div>

        {/* 1024×512 Interactive Dry-Erase Board Surface + Sticky Notes Overlay */}
        <div
          className="whiteboard-stage"
          style={{
            position: 'relative',
            width: '100%',
            maxWidth: '1024px',
            aspectRatio: '2 / 1',
            margin: '0 auto',
            background: '#f8fafc',
            borderRadius: '10px',
            border: '4px solid #64748b',
            overflow: 'hidden'
          }}
        >
          <canvas
            ref={displayCanvasRef}
            width={WHITEBOARD_CANVAS_RESOLUTION.width}
            height={WHITEBOARD_CANVAS_RESOLUTION.height}
            data-testid="whiteboard-drawing-canvas"
            onMouseDown={handleCanvasPointerDown}
            onMouseMove={handleCanvasPointerMove}
            onMouseUp={handleCanvasPointerUp}
            onMouseLeave={handleCanvasPointerUp}
            style={{
              width: '100%',
              height: '100%',
              display: 'block',
              cursor:
                activeTool === 'eraser'
                  ? 'cell'
                  : activeTool === 'sticky'
                    ? 'copy'
                    : 'crosshair'
            }}
          />

          {/* Interactive Draggable Pastel Sticky Notes */}
          {snapshot.stickies.map((sticky) => (
            <div
              key={sticky.id}
              className="whiteboard-sticky-card"
              data-testid={`whiteboard-sticky-${sticky.id}`}
              data-sticky-color={sticky.color}
              style={{
                position: 'absolute',
                left: `${(sticky.x / WHITEBOARD_CANVAS_RESOLUTION.width) * 100}%`,
                top: `${(sticky.y / WHITEBOARD_CANVAS_RESOLUTION.height) * 100}%`,
                width: '148px',
                minHeight: '104px',
                background: sticky.color,
                border: '2px solid rgba(15, 23, 42, 0.25)',
                borderRadius: '6px',
                boxShadow: '2px 4px 10px rgba(15, 23, 42, 0.18)',
                display: 'flex',
                flexDirection: 'column',
                padding: '6px'
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  cursor: 'grab',
                  marginBottom: '4px',
                  fontSize: '11px',
                  color: '#334155',
                  fontWeight: 700
                }}
                onMouseDown={(e) => {
                  e.stopPropagation();
                  const pt = resolveCanvasCoordinates(e.clientX, e.clientY);
                  draggingStickyRef.current = {
                    id: sticky.id,
                    offsetX: pt.x - sticky.x,
                    offsetY: pt.y - sticky.y
                  };
                }}
              >
                <span>📌 Note</span>
                <button
                  type="button"
                  aria-label="Delete sticky note"
                  data-testid={`whiteboard-sticky-delete-${sticky.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    engine.removeSticky(sticky.id);
                  }}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    fontWeight: 700,
                    color: '#475569'
                  }}
                >
                  ✕
                </button>
              </div>
              <StickyNoteTextarea
                stickyId={sticky.id}
                text={sticky.text}
                onChangeText={(nextText) => {
                  engine.updateStickyText(sticky.id, nextText);
                }}
              />
            </div>
          ))}
        </div>

        {/* Clear Board Confirmation Modal */}
        {confirmClearOpen && (
          <div
            className="whiteboard-clear-confirm-modal"
            data-testid="whiteboard-clear-confirm-modal"
            role="alertdialog"
            aria-label="Confirm Clear Whiteboard"
            style={{
              background: '#fff1f2',
              border: '2px solid #fda4af',
              borderRadius: '10px',
              padding: '10px 16px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <span style={{ color: '#881337', fontWeight: 700, fontSize: '0.9rem' }}>
              ⚠️ Clear all strokes and sticky notes from the Conference Whiteboard?
            </span>
            <div style={{ display: 'flex', gap: '8px' }}>
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-danger"
                data-testid="whiteboard-clear-confirm-btn"
                onClick={() => {
                  engine.clear();
                  setConfirmClearOpen(false);
                }}
              >
                Confirm Clear
              </button>
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-secondary"
                data-testid="whiteboard-clear-cancel-btn"
                onClick={() => setConfirmClearOpen(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
