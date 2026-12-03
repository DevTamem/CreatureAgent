import React, { useEffect, useState } from 'react';
import {
  WHITEBOARD_CANVAS_RESOLUTION,
  type WhiteboardSticky
} from './whiteboardTypes.js';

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

export interface WhiteboardStickyCardProps {
  sticky: WhiteboardSticky;
  onStartDrag: (clientX: number, clientY: number, sticky: WhiteboardSticky) => void;
  onChangeText: (stickyId: string, nextText: string) => void;
  onDelete: (stickyId: string) => void;
}

export function WhiteboardStickyCard({
  sticky,
  onStartDrag,
  onChangeText,
  onDelete
}: WhiteboardStickyCardProps): React.JSX.Element {
  return (
    <div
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
          onStartDrag(e.clientX, e.clientY, sticky);
        }}
      >
        <span>📌 Note</span>
        <button
          type="button"
          aria-label="Delete sticky note"
          data-testid={`whiteboard-sticky-delete-${sticky.id}`}
          onClick={(e) => {
            e.stopPropagation();
            onDelete(sticky.id);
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
        onChangeText={(nextText) => onChangeText(sticky.id, nextText)}
      />
    </div>
  );
}
