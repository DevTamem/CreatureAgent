/**
 * Phase 20.1: Full-Screen Cartoon HUD Drawing Interface (`WhiteboardOverlay.tsx`)
 * Provides freehand markers (4 preset colors + custom color picker, 3 widths), felt eraser, draggable pastel sticky notes,
 * undo/redo (Ctrl+Z / Ctrl+Y), clear board confirmation modal, Escape-to-close, and
 * real-time offscreen canvas texture mirroring.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSafe2dContext } from '../tv/CctvChannel.js';
import {
  WHITEBOARD_CANVAS_RESOLUTION,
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
import { WhiteboardToolbar } from './WhiteboardToolbar.js';
import { WhiteboardStickyCard } from './WhiteboardStickyCard.js';
import { WhiteboardClearModal } from './WhiteboardClearModal.js';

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
        <WhiteboardToolbar
          activeTool={activeTool}
          activeColor={activeColor}
          activeWidth={activeWidth}
          activeStickyColor={activeStickyColor}
          canUndo={engine.canUndo()}
          canRedo={engine.canRedo()}
          onSelectTool={selectTool}
          onSelectMarkerColor={selectMarkerColor}
          onSelectStrokeWidth={selectStrokeWidth}
          onSelectStickyColor={selectStickyColor}
          onAddSticky={() => handleAddSticky()}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onRequestClear={() => setConfirmClearOpen(true)}
          onClose={onClose}
        />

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
            <WhiteboardStickyCard
              key={sticky.id}
              sticky={sticky}
              onStartDrag={(clientX, clientY, targetSticky) => {
                const pt = resolveCanvasCoordinates(clientX, clientY);
                draggingStickyRef.current = {
                  id: targetSticky.id,
                  offsetX: pt.x - targetSticky.x,
                  offsetY: pt.y - targetSticky.y
                };
              }}
              onChangeText={(stickyId, nextText) => {
                engine.updateStickyText(stickyId, nextText);
              }}
              onDelete={(stickyId) => {
                engine.removeSticky(stickyId);
              }}
            />
          ))}
        </div>

        {/* Clear Board Confirmation Modal */}
        {confirmClearOpen && (
          <WhiteboardClearModal
            onConfirm={() => {
              engine.clear();
              setConfirmClearOpen(false);
            }}
            onCancel={() => setConfirmClearOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
