import React from 'react';

export interface WhiteboardClearModalProps {
  onConfirm: () => void;
  onCancel: () => void;
}

export function WhiteboardClearModal({
  onConfirm,
  onCancel
}: WhiteboardClearModalProps): React.JSX.Element {
  return (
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
          onClick={onConfirm}
        >
          Confirm Clear
        </button>
        <button
          type="button"
          className="game-btn game-btn-xs game-btn-secondary"
          data-testid="whiteboard-clear-cancel-btn"
          onClick={onCancel}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}
