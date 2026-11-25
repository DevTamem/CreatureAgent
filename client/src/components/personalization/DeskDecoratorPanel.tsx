import React, { useState } from 'react';
import {
  DESK_PLANTS_CATALOG,
  DESK_TOYS_CATALOG,
  DESK_KEYBOARDS_CATALOG,
  DESK_POSTERS_CATALOG,
  DESK_STICKY_NOTE_COLORS,
  type Desk,
  type DeskAccessories,
  type DeskPlant,
  type DeskToy,
  type DeskKeyboard,
  type DeskPoster,
  type DeskStickyNoteColor
} from '@creature/shared';
import { DEFAULT_DESK_ACCESSORIES, resolveDeskAccessories } from '../../world/workstationBinding.js';

export interface DeskDecoratorPanelProps {
  desk: Desk;
  onApply: (accessories: DeskAccessories) => Promise<void> | void;
  onClose?: () => void;
}

export const PLANT_LABELS: Record<DeskPlant, { label: string; icon: string }> = {
  none: { label: 'None', icon: '🚫' },
  bonsai_tree: { label: 'Bonsai Tree', icon: '🪴' },
  succulent_pot: { label: 'Succulent Pot', icon: '🌵' },
  cactus_terrace: { label: 'Cactus Terrace', icon: '🏜️' },
  terrarium_globe: { label: 'Terrarium Globe', icon: '🔮' }
};

export const TOY_LABELS: Record<DeskToy, { label: string; icon: string }> = {
  none: { label: 'None', icon: '🚫' },
  mini_duck: { label: 'Mini Rubber Duck', icon: '🦆' },
  newtons_cradle: { label: "Newton's Cradle", icon: '⚖️' },
  retro_robot: { label: 'Retro Robot', icon: '🤖' },
  lava_lamp: { label: 'Lava Lamp', icon: '🪔' }
};

export const KEYBOARD_LABELS: Record<DeskKeyboard, { label: string; icon: string }> = {
  default_office: { label: 'Default Office (Matte Dark)', icon: '⌨️' },
  pastel_mechanical: { label: 'Pastel Mechanical (Mint/Cream)', icon: '🌸' },
  cyber_rgb_split: { label: 'Cyber RGB Split (Neon Ergonomic)', icon: '⚡' },
  retro_beige_terminal: { label: 'Retro Beige Terminal (1980s)', icon: '💾' }
};

export const POSTER_LABELS: Record<DeskPoster, { label: string; icon: string }> = {
  none: { label: 'None', icon: '🚫' },
  code_or_die: { label: 'Code or Die (Terminal Skull)', icon: '💀' },
  git_push: { label: 'Keep Calm & Git Push', icon: '🚀' },
  pixel_mountains: { label: 'Pixel Mountains (Sunset Sunset)', icon: '🏔️' },
  coffee_syntax: { label: 'Coffee & Syntax (Developer Mug)', icon: '☕' }
};

export const STICKY_COLOR_LABELS: Record<DeskStickyNoteColor, { name: string; hex: string }> = {
  '#fef08a': { name: 'Yellow', hex: '#fef08a' },
  '#bae6fd': { name: 'Cyan', hex: '#bae6fd' },
  '#fbcfe8': { name: 'Pink', hex: '#fbcfe8' },
  '#bbf7d0': { name: 'Green', hex: '#bbf7d0' }
};

export function DeskDecoratorPanel({
  desk,
  onApply,
  onClose
}: DeskDecoratorPanelProps): React.JSX.Element {
  const initialAccessories = resolveDeskAccessories(desk.accessories ?? DEFAULT_DESK_ACCESSORIES);

  const [plant, setPlant] = useState<DeskPlant>(initialAccessories.plant);
  const [toy, setToy] = useState<DeskToy>(initialAccessories.toy);
  const [keyboard, setKeyboard] = useState<DeskKeyboard>(initialAccessories.keyboard);
  const [poster, setPoster] = useState<DeskPoster>(initialAccessories.poster);
  const [stickyText, setStickyText] = useState<string>(
    initialAccessories.stickyNote?.text ?? ''
  );
  const [stickyColor, setStickyColor] = useState<DeskStickyNoteColor>(
    initialAccessories.stickyNote?.color ?? '#fef08a'
  );
  const [isApplying, setIsApplying] = useState(false);
  const [applySuccess, setApplySuccess] = useState(false);

  const handleReset = () => {
    setPlant(initialAccessories.plant);
    setToy(initialAccessories.toy);
    setKeyboard(initialAccessories.keyboard);
    setPoster(initialAccessories.poster);
    setStickyText(initialAccessories.stickyNote?.text ?? '');
    setStickyColor(initialAccessories.stickyNote?.color ?? '#fef08a');
    setApplySuccess(false);
  };

  const handleApply = async () => {
    setIsApplying(true);
    try {
      const accessories: DeskAccessories = {
        plant,
        toy,
        keyboard,
        poster,
        stickyNote: stickyText.trim().length > 0 ? {
          text: stickyText.trim().slice(0, 120),
          color: stickyColor
        } : undefined
      };
      await onApply(accessories);
      setApplySuccess(true);
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="desk-decorator-panel" data-testid="desk-decorator-panel">
      {/* Header */}
      <div className="desk-decorator-header">
        <div>
          <h2 className="desk-decorator-title" data-testid="desk-decorator-title">
            🪴 Workstation Desk Decorator
          </h2>
          <p className="desk-decorator-subtitle">
            Personalize {desk.name} with plants, desktop toys, keyboards, posters, and 3D sticky notes.
          </p>
        </div>
        {applySuccess && (
          <span className="game-pill game-pill-success" data-testid="desk-decorator-applied-badge">
            ✓ Decor Applied
          </span>
        )}
      </div>

      <div className="desk-decorator-grid">
        {/* Slot 1: Desk Plant */}
        <div className="form-field">
          <label htmlFor="desk-decorator-plant-select">
            🪴 Desk Plant (Top-Left Anchor)
          </label>
          <select
            id="desk-decorator-plant-select"
            className="game-select"
            value={plant}
            onChange={(e) => {
              setPlant(e.target.value as DeskPlant);
              setApplySuccess(false);
            }}
            data-testid="desk-decorator-plant-select"
          >
            {DESK_PLANTS_CATALOG.map((id) => (
              <option key={id} value={id}>
                {PLANT_LABELS[id].icon} {PLANT_LABELS[id].label}
              </option>
            ))}
          </select>
        </div>

        {/* Slot 2: Desk Toy */}
        <div className="form-field">
          <label htmlFor="desk-decorator-toy-select">
            🧸 Desktop Toy (Top-Right Anchor)
          </label>
          <select
            id="desk-decorator-toy-select"
            className="game-select"
            value={toy}
            onChange={(e) => {
              setToy(e.target.value as DeskToy);
              setApplySuccess(false);
            }}
            data-testid="desk-decorator-toy-select"
          >
            {DESK_TOYS_CATALOG.map((id) => (
              <option key={id} value={id}>
                {TOY_LABELS[id].icon} {TOY_LABELS[id].label}
              </option>
            ))}
          </select>
        </div>

        {/* Slot 3: Mechanical Keyboard */}
        <div className="form-field">
          <label htmlFor="desk-decorator-keyboard-select">
            ⌨️ Custom Keyboard (Front Center)
          </label>
          <select
            id="desk-decorator-keyboard-select"
            className="game-select"
            value={keyboard}
            onChange={(e) => {
              setKeyboard(e.target.value as DeskKeyboard);
              setApplySuccess(false);
            }}
            data-testid="desk-decorator-keyboard-select"
          >
            {DESK_KEYBOARDS_CATALOG.map((id) => (
              <option key={id} value={id}>
                {KEYBOARD_LABELS[id].icon} {KEYBOARD_LABELS[id].label}
              </option>
            ))}
          </select>
        </div>

        {/* Slot 4: Wall Poster */}
        <div className="form-field">
          <label htmlFor="desk-decorator-poster-select">
            🖼️ Wall Poster (Back Partition)
          </label>
          <select
            id="desk-decorator-poster-select"
            className="game-select"
            value={poster}
            onChange={(e) => {
              setPoster(e.target.value as DeskPoster);
              setApplySuccess(false);
            }}
            data-testid="desk-decorator-poster-select"
          >
            {DESK_POSTERS_CATALOG.map((id) => (
              <option key={id} value={id}>
                {POSTER_LABELS[id].icon} {POSTER_LABELS[id].label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Sticky Note Editor Section */}
      <div className="desk-decorator-sticky-section">
        <h3 className="sticky-section-title">📝 3D Sticky Note (Partition Wall)</h3>
        <p className="text-xs text-muted">
          Type a message to display directly in 3D space on the workstation partition wall.
        </p>

        <div className="sticky-editor-layout">
          <div className="sticky-editor-controls">
            <div className="form-field">
              <div className="sticky-textarea-header">
                <label htmlFor="desk-decorator-sticky-text">Sticky Note Text</label>
                <span
                  className="sticky-char-counter"
                  data-testid="desk-decorator-sticky-counter"
                >
                  {stickyText.length} / 120
                </span>
              </div>
              <textarea
                id="desk-decorator-sticky-text"
                className="game-textarea"
                rows={3}
                maxLength={120}
                placeholder="Write a sprint note, todo, or quote..."
                value={stickyText}
                onChange={(e) => {
                  setStickyText(e.target.value);
                  setApplySuccess(false);
                }}
                data-testid="desk-decorator-sticky-text"
              />
            </div>

            {/* Color Swatches */}
            <div className="form-field">
              <label>Paper Color</label>
              <div className="sticky-color-swatches" role="radiogroup" aria-label="Sticky note color">
                {DESK_STICKY_NOTE_COLORS.map((hex) => {
                  const isSelected = stickyColor === hex;
                  const info = STICKY_COLOR_LABELS[hex];
                  return (
                    <button
                      key={hex}
                      type="button"
                      role="radio"
                      aria-checked={isSelected}
                      className={`sticky-color-swatch ${isSelected ? 'sticky-swatch-selected' : ''}`}
                      style={{ backgroundColor: hex }}
                      title={info.name}
                      onClick={() => {
                        setStickyColor(hex);
                        setApplySuccess(false);
                      }}
                      data-testid={`desk-decorator-sticky-color-${hex}`}
                    >
                      {isSelected ? '✓' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Live 2D Card Preview of the Sticky Note */}
          <div className="sticky-preview-box">
            <span className="text-xs font-bold text-muted">3D Preview Look:</span>
            <div
              className="sticky-paper-card"
              style={{ backgroundColor: stickyColor }}
              data-testid="desk-decorator-sticky-preview"
            >
              <p className="sticky-paper-text">
                {stickyText.trim() || '(Empty note)'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Footer Actions */}
      <div className="desk-decorator-actions">
        {onClose && (
          <button
            type="button"
            className="game-btn game-btn-secondary"
            onClick={onClose}
            data-testid="desk-decorator-close-btn"
          >
            Close
          </button>
        )}
        <button
          type="button"
          className="game-btn game-btn-secondary"
          onClick={handleReset}
          disabled={isApplying}
          data-testid="desk-decorator-reset-btn"
        >
          Reset
        </button>
        <button
          type="button"
          className="game-btn game-btn-primary"
          onClick={() => void handleApply()}
          disabled={isApplying}
          data-testid="desk-decorator-apply-btn"
        >
          {isApplying ? 'Applying...' : 'Apply to Desk'}
        </button>
      </div>
    </div>
  );
}
