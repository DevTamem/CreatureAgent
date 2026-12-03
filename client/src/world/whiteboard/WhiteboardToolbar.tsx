import React from 'react';
import {
  WHITEBOARD_MARKER_PALETTE,
  WHITEBOARD_STICKY_PALETTE,
  WHITEBOARD_STROKE_WIDTH_SPECS,
  type WhiteboardMarkerColor,
  type WhiteboardStickyColor,
  type WhiteboardStrokeWidth,
  type WhiteboardTool
} from './whiteboardTypes.js';

export interface WhiteboardToolbarProps {
  activeTool: WhiteboardTool;
  activeColor: WhiteboardMarkerColor;
  activeWidth: WhiteboardStrokeWidth;
  activeStickyColor: WhiteboardStickyColor;
  canUndo: boolean;
  canRedo: boolean;
  onSelectTool: (tool: WhiteboardTool) => void;
  onSelectMarkerColor: (color: WhiteboardMarkerColor) => void;
  onSelectStrokeWidth: (width: WhiteboardStrokeWidth) => void;
  onSelectStickyColor: (color: WhiteboardStickyColor) => void;
  onAddSticky: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onRequestClear: () => void;
  onClose: () => void;
}

const sectionStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '6px',
  background: '#ffffff',
  border: '1.5px solid #cbd5e1',
  borderRadius: '10px',
  padding: '5px 8px'
};

const sectionLabelStyle: React.CSSProperties = {
  fontSize: '11px',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
  color: '#64748b',
  marginRight: '2px',
  userSelect: 'none'
};

const TOOL_HINTS: Record<WhiteboardTool, string> = {
  marker: 'Drag on the board to draw',
  eraser: 'Drag over strokes to erase',
  sticky: 'Click the board to place a note'
};

export function WhiteboardToolbar({
  activeTool,
  activeColor,
  activeWidth,
  activeStickyColor,
  canUndo,
  canRedo,
  onSelectTool,
  onSelectMarkerColor,
  onSelectStrokeWidth,
  onSelectStickyColor,
  onAddSticky,
  onUndo,
  onRedo,
  onRequestClear,
  onClose
}: WhiteboardToolbarProps): React.JSX.Element {
  const isCustomColorSelected =
    activeTool === 'marker' &&
    !WHITEBOARD_MARKER_PALETTE.some(
      (marker) => marker.color.toLowerCase() === activeColor.toLowerCase()
    );
  const customPickerValue = /^#[0-9a-fA-F]{6}$/.test(activeColor) ? activeColor : '#1e293b';

  return (
    <div
      className="whiteboard-toolbar"
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: '8px',
        background: '#f1f5f9',
        padding: '10px 12px',
        borderRadius: '12px',
        border: '2px solid #cbd5e1'
      }}
    >
      {/* Row 1: Title, Active Hint & Board Actions */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <strong style={{ color: '#0f172a', fontSize: '1rem' }}>
            🖍️ Conference Room Whiteboard
          </strong>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 600,
              color: '#475569',
              background: '#e2e8f0',
              padding: '2px 8px',
              borderRadius: '999px'
            }}
          >
            {TOOL_HINTS[activeTool]}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            data-testid="whiteboard-undo-btn"
            disabled={!canUndo}
            onClick={onUndo}
            title="Undo (Ctrl+Z)"
          >
            ↩ Undo
          </button>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            data-testid="whiteboard-redo-btn"
            disabled={!canRedo}
            onClick={onRedo}
            title="Redo (Ctrl+Y)"
          >
            ↪ Redo
          </button>
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-danger"
            data-testid="whiteboard-clear-btn"
            onClick={onRequestClear}
          >
            🗑️ Clear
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

      {/* Row 2: Organized Tool Dock */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px'
        }}
      >
        {/* Drawing Mode */}
        <div role="group" aria-label="Whiteboard tools" style={sectionStyle}>
          <span style={sectionLabelStyle}>Tool</span>
          <button
            type="button"
            className={`game-btn game-btn-xs ${activeTool === 'marker' ? 'game-btn-primary' : 'game-btn-secondary'}`}
            aria-pressed={activeTool === 'marker'}
            data-testid="whiteboard-tool-marker"
            onClick={() => onSelectTool('marker')}
          >
            🖍️ Marker
          </button>
          <button
            type="button"
            className={`game-btn game-btn-xs ${activeTool === 'eraser' ? 'game-btn-primary' : 'game-btn-secondary'}`}
            aria-pressed={activeTool === 'eraser'}
            data-testid="whiteboard-tool-eraser"
            onClick={() => onSelectTool('eraser')}
          >
            🧽 Eraser
          </button>
          <button
            type="button"
            className={`game-btn game-btn-xs ${activeTool === 'sticky' ? 'game-btn-primary' : 'game-btn-secondary'}`}
            aria-pressed={activeTool === 'sticky'}
            data-testid="whiteboard-tool-sticky"
            onClick={() => onSelectTool('sticky')}
          >
            📝 Sticky
          </button>
        </div>

        {/* Marker Colors */}
        <div role="group" aria-label="Marker colors" style={sectionStyle}>
          <span style={sectionLabelStyle}>Color</span>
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
                onClick={() => onSelectMarkerColor(marker.color)}
                title={marker.label}
                style={{
                  background: marker.color,
                  color: '#ffffff',
                  border: selected ? '3px solid #facc15' : '2px solid #e2e8f0',
                  borderRadius: '999px',
                  width: '24px',
                  height: '24px',
                  padding: 0,
                  minWidth: '24px',
                  boxShadow: selected ? '0 0 0 1px #0f172a' : 'none'
                }}
              />
            );
          })}
          <label
            className="game-btn game-btn-xs game-btn-secondary"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              cursor: 'pointer',
              border: isCustomColorSelected ? '3px solid #facc15' : '1.5px solid #cbd5e1',
              borderRadius: '8px',
              padding: '2px 8px',
              fontWeight: 700
            }}
            title="Pick a custom marker color"
          >
            <input
              type="color"
              aria-label="Custom marker color"
              data-testid="whiteboard-color-custom"
              value={customPickerValue}
              onChange={(e) => onSelectMarkerColor(e.target.value)}
              style={{
                width: '18px',
                height: '18px',
                padding: 0,
                border: 'none',
                borderRadius: '4px',
                background: 'transparent',
                cursor: 'pointer'
              }}
            />
            <span>Custom</span>
          </label>
        </div>

        {/* Stroke Widths */}
        <div role="group" aria-label="Stroke width" style={sectionStyle}>
          <span style={sectionLabelStyle}>Size</span>
          {WHITEBOARD_STROKE_WIDTH_SPECS.map((spec) => {
            const selected = activeWidth === spec.width;
            return (
              <button
                key={spec.width}
                type="button"
                className={`game-btn game-btn-xs ${selected ? 'game-btn-primary' : 'game-btn-secondary'}`}
                aria-pressed={selected}
                data-testid={`whiteboard-width-${spec.width}`}
                onClick={() => onSelectStrokeWidth(spec.width)}
              >
                {spec.label} ({spec.width}px)
              </button>
            );
          })}
        </div>

        {/* Sticky Notes */}
        <div role="group" aria-label="Sticky notes" style={sectionStyle}>
          <span style={sectionLabelStyle}>Sticky</span>
          {WHITEBOARD_STICKY_PALETTE.map((stickySpec) => {
            const selected = activeStickyColor === stickySpec.color;
            return (
              <button
                key={stickySpec.color}
                type="button"
                className="game-btn game-btn-xs"
                aria-label={`${stickySpec.label} Sticky`}
                aria-pressed={selected}
                data-testid={`whiteboard-sticky-color-${stickySpec.color}`}
                onClick={() => onSelectStickyColor(stickySpec.color)}
                title={`${stickySpec.label} sticky note`}
                style={{
                  background: stickySpec.color,
                  color: '#0f172a',
                  border: selected ? '2px solid #0f172a' : '1.5px solid #94a3b8',
                  borderRadius: '6px',
                  width: '22px',
                  height: '22px',
                  padding: 0,
                  minWidth: '22px'
                }}
              />
            );
          })}
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            data-testid="whiteboard-add-sticky-btn"
            onClick={onAddSticky}
          >
            ➕ Add Note
          </button>
        </div>
      </div>
    </div>
  );
}
