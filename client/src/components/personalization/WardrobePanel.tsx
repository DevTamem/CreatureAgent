import React, { useState } from 'react';
import {
  CREATURE_HEADWEAR_CATALOG,
  CREATURE_EYEWEAR_CATALOG,
  CREATURE_NECKWEAR_CATALOG,
  CREATURE_HANDHELD_CATALOG,
  type Agent,
  type CreatureWearables,
  type CreatureVariantId,
  type CreatureHeadwear,
  type CreatureEyewear,
  type CreatureNeckwear,
  type CreatureHandheld
} from '@creature/shared';
import { DEFAULT_CREATURE_WEARABLES, resolveCreatureWearables } from '../../world/workstationBinding.js';
import { AvatarPreviewTurntable } from './AvatarPreviewTurntable.js';

export type WardrobeCategory = 'headwear' | 'eyewear' | 'neckwear' | 'handheld';

export interface WardrobePanelProps {
  agent?: Agent | null;
  initialWearables?: Partial<CreatureWearables> | null;
  speciesId?: string;
  appearanceId?: string;
  variant?: CreatureVariantId;
  onSave?: (wearables: CreatureWearables) => Promise<void> | void;
  onClose?: () => void;
  onChange?: (wearables: CreatureWearables) => void;
}

interface ItemMeta {
  name: string;
  icon: string;
  description: string;
}

export const HEADWEAR_ITEMS: Record<CreatureHeadwear, ItemMeta> = {
  none: { name: 'None', icon: '🚫', description: 'No headwear' },
  propeller_cap: { name: 'Propeller Cap', icon: '🧢', description: 'Multi-color cap with spinning top propeller' },
  studio_headphones: { name: 'Studio Headphones', icon: '🎧', description: 'Chunky over-ear headphones with colored earcups' },
  wizard_hat: { name: 'Wizard Hat', icon: '🧙', description: 'Pointed star-patterned sorcerer hat' },
  beanie: { name: 'Cozy Beanie', icon: '🧶', description: 'Rolled brim ribbed knit beanie' },
  top_hat: { name: 'Formal Top Hat', icon: '🎩', description: 'Dapper Victorian top hat with ribbon band' }
};

export const EYEWEAR_ITEMS: Record<CreatureEyewear, ItemMeta> = {
  none: { name: 'None', icon: '🚫', description: 'No eyewear' },
  nerd_glasses: { name: 'Nerd Glasses', icon: '👓', description: 'Classic thick black-rimmed square frames' },
  cyber_visor: { name: 'Cyber Visor', icon: '🥽', description: 'Glowing neon cyberpunk visor strip' },
  sunglasses: { name: 'Aviator Shades', icon: '🕶️', description: 'Cool dark aviator shades with gold rims' },
  monocle: { name: 'Brass Monocle', icon: '🧐', description: 'Single brass-rimmed eye lens with cord' }
};

export const NECKWEAR_ITEMS: Record<CreatureNeckwear, ItemMeta> = {
  none: { name: 'None', icon: '🚫', description: 'No neckwear' },
  winter_scarf: { name: 'Winter Scarf', icon: '🧣', description: 'Striped woolen winter scarf wrapped around collar' },
  dev_lanyard: { name: 'Dev Lanyard', icon: '🪪', description: 'Conference badge lanyard with miniature ID pass' },
  bowtie: { name: 'Satin Bowtie', icon: '🎀', description: 'Polished satin formal butterfly bowtie' }
};

export const HANDHELD_ITEMS: Record<CreatureHandheld, ItemMeta> = {
  none: { name: 'None', icon: '🚫', description: 'Natural hands' },
  rubber_duck: { name: 'Rubber Duck', icon: '🦆', description: 'Classic yellow debugging duck mascot' },
  stylus_pen: { name: 'Stylus Pen', icon: '🖊️', description: 'Digital drawing stylus pen' },
  coffee_mug: { name: 'Coffee Mug', icon: '☕', description: 'Ceramic coffee mug with handle' }
};

const CATEGORIES: { id: WardrobeCategory; label: string; icon: string }[] = [
  { id: 'headwear', label: 'Headwear', icon: '🎩' },
  { id: 'eyewear', label: 'Eyewear', icon: '👓' },
  { id: 'neckwear', label: 'Neckwear', icon: '🧣' },
  { id: 'handheld', label: 'Handheld', icon: '🦆' }
];

export function WardrobePanel({
  agent,
  initialWearables,
  speciesId,
  appearanceId,
  variant,
  onSave,
  onClose,
  onChange
}: WardrobePanelProps): React.JSX.Element {
  const baseWearables = resolveCreatureWearables(
    initialWearables ?? agent?.wearables ?? DEFAULT_CREATURE_WEARABLES
  );

  const [activeCategory, setActiveCategory] = useState<WardrobeCategory>('headwear');
  const [wearables, setWearables] = useState<CreatureWearables>(baseWearables);
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const resolvedSpeciesId = speciesId ?? agent?.speciesId ?? 'species-fox';
  const resolvedAppearanceId = appearanceId ?? agent?.appearanceId ?? 'appearance-amber';

  const updateWearableSlot = (category: WardrobeCategory, itemId: string) => {
    setWearables((prev) => {
      const next = { ...prev, [category]: itemId };
      onChange?.(next);
      return next;
    });
    setSaveSuccess(false);
  };

  const handleReset = () => {
    setWearables(baseWearables);
    onChange?.(baseWearables);
    setSaveSuccess(false);
  };

  const handleSave = async () => {
    if (!onSave) return;
    setIsSaving(true);
    try {
      await onSave(wearables);
      setSaveSuccess(true);
    } finally {
      setIsSaving(false);
    }
  };

  const currentEquippedId = wearables[activeCategory];

  return (
    <div className="wardrobe-panel" data-testid="wardrobe-panel">
      {/* Top Header / Context */}
      <div className="wardrobe-header">
        <div>
          <h2 className="wardrobe-title" data-testid="wardrobe-title">
            👔 Wardrobe & Outfit Studio
          </h2>
          <p className="wardrobe-subtitle">
            {agent
              ? `Styling ${agent.name} (${agent.role})`
              : 'Customize creature accessories and handheld props'}
          </p>
        </div>
        {saveSuccess && (
          <span className="game-pill game-pill-success" data-testid="wardrobe-saved-badge">
            ✓ Outfit Saved
          </span>
        )}
      </div>

      <div className="wardrobe-body-grid">
        {/* Left Column: Interactive 3D Turntable Preview */}
        <div className="wardrobe-preview-column">
          <AvatarPreviewTurntable
            speciesId={resolvedSpeciesId}
            appearanceId={resolvedAppearanceId}
            variant={variant ?? agent?.variant}
            wearables={wearables}
          />
          <div className="wardrobe-equipped-summary" data-testid="wardrobe-equipped-summary">
            <span className="text-xs font-bold">Currently Equipped:</span>
            <div className="wardrobe-equipped-pills">
              <span className="game-pill game-pill-xs">
                🎩 {HEADWEAR_ITEMS[wearables.headwear]?.name ?? 'None'}
              </span>
              <span className="game-pill game-pill-xs">
                👓 {EYEWEAR_ITEMS[wearables.eyewear]?.name ?? 'None'}
              </span>
              <span className="game-pill game-pill-xs">
                🧣 {NECKWEAR_ITEMS[wearables.neckwear]?.name ?? 'None'}
              </span>
              <span className="game-pill game-pill-xs">
                🦆 {HANDHELD_ITEMS[wearables.handheld]?.name ?? 'None'}
              </span>
            </div>
          </div>
        </div>

        {/* Right Column: Category Tabs & Item Grid */}
        <div className="wardrobe-selector-column">
          {/* Category Tabs */}
          <div className="wardrobe-category-tabs" role="tablist">
            {CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={activeCategory === cat.id}
                className={`wardrobe-tab-btn ${
                  activeCategory === cat.id ? 'wardrobe-tab-active' : ''
                }`}
                onClick={() => setActiveCategory(cat.id)}
                data-testid={`wardrobe-tab-${cat.id}`}
              >
                <span>{cat.icon}</span>
                <span>{cat.label}</span>
              </button>
            ))}
          </div>

          {/* Catalog Item Cards Grid */}
          <div className="wardrobe-items-grid" data-testid="wardrobe-items-grid">
            {activeCategory === 'headwear' &&
              CREATURE_HEADWEAR_CATALOG.map((id) => {
                const item = HEADWEAR_ITEMS[id];
                const isEquipped = currentEquippedId === id;
                return (
                  <div
                    key={id}
                    className={`wardrobe-item-card ${isEquipped ? 'wardrobe-item-equipped' : ''}`}
                    data-testid={`wardrobe-item-${id}`}
                  >
                    <div className="wardrobe-item-icon">{item.icon}</div>
                    <div className="wardrobe-item-info">
                      <strong className="wardrobe-item-name">{item.name}</strong>
                      <span className="wardrobe-item-desc">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      className={`game-btn game-btn-xs ${
                        isEquipped ? 'game-btn-danger' : 'game-btn-primary'
                      }`}
                      onClick={() => updateWearableSlot('headwear', isEquipped ? 'none' : id)}
                      data-testid={`wardrobe-${isEquipped ? 'remove' : 'equip'}-${id}`}
                    >
                      {isEquipped ? 'Remove' : 'Equip'}
                    </button>
                  </div>
                );
              })}

            {activeCategory === 'eyewear' &&
              CREATURE_EYEWEAR_CATALOG.map((id) => {
                const item = EYEWEAR_ITEMS[id];
                const isEquipped = currentEquippedId === id;
                return (
                  <div
                    key={id}
                    className={`wardrobe-item-card ${isEquipped ? 'wardrobe-item-equipped' : ''}`}
                    data-testid={`wardrobe-item-${id}`}
                  >
                    <div className="wardrobe-item-icon">{item.icon}</div>
                    <div className="wardrobe-item-info">
                      <strong className="wardrobe-item-name">{item.name}</strong>
                      <span className="wardrobe-item-desc">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      className={`game-btn game-btn-xs ${
                        isEquipped ? 'game-btn-danger' : 'game-btn-primary'
                      }`}
                      onClick={() => updateWearableSlot('eyewear', isEquipped ? 'none' : id)}
                      data-testid={`wardrobe-${isEquipped ? 'remove' : 'equip'}-${id}`}
                    >
                      {isEquipped ? 'Remove' : 'Equip'}
                    </button>
                  </div>
                );
              })}

            {activeCategory === 'neckwear' &&
              CREATURE_NECKWEAR_CATALOG.map((id) => {
                const item = NECKWEAR_ITEMS[id];
                const isEquipped = currentEquippedId === id;
                return (
                  <div
                    key={id}
                    className={`wardrobe-item-card ${isEquipped ? 'wardrobe-item-equipped' : ''}`}
                    data-testid={`wardrobe-item-${id}`}
                  >
                    <div className="wardrobe-item-icon">{item.icon}</div>
                    <div className="wardrobe-item-info">
                      <strong className="wardrobe-item-name">{item.name}</strong>
                      <span className="wardrobe-item-desc">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      className={`game-btn game-btn-xs ${
                        isEquipped ? 'game-btn-danger' : 'game-btn-primary'
                      }`}
                      onClick={() => updateWearableSlot('neckwear', isEquipped ? 'none' : id)}
                      data-testid={`wardrobe-${isEquipped ? 'remove' : 'equip'}-${id}`}
                    >
                      {isEquipped ? 'Remove' : 'Equip'}
                    </button>
                  </div>
                );
              })}

            {activeCategory === 'handheld' &&
              CREATURE_HANDHELD_CATALOG.map((id) => {
                const item = HANDHELD_ITEMS[id];
                const isEquipped = currentEquippedId === id;
                return (
                  <div
                    key={id}
                    className={`wardrobe-item-card ${isEquipped ? 'wardrobe-item-equipped' : ''}`}
                    data-testid={`wardrobe-item-${id}`}
                  >
                    <div className="wardrobe-item-icon">{item.icon}</div>
                    <div className="wardrobe-item-info">
                      <strong className="wardrobe-item-name">{item.name}</strong>
                      <span className="wardrobe-item-desc">{item.description}</span>
                    </div>
                    <button
                      type="button"
                      className={`game-btn game-btn-xs ${
                        isEquipped ? 'game-btn-danger' : 'game-btn-primary'
                      }`}
                      onClick={() => updateWearableSlot('handheld', isEquipped ? 'none' : id)}
                      data-testid={`wardrobe-${isEquipped ? 'remove' : 'equip'}-${id}`}
                    >
                      {isEquipped ? 'Remove' : 'Equip'}
                    </button>
                  </div>
                );
              })}
          </div>
        </div>
      </div>

      {/* Action Buttons Footer */}
      <div className="wardrobe-footer-actions">
        {onClose && (
          <button
            type="button"
            className="game-btn game-btn-secondary"
            onClick={onClose}
            data-testid="wardrobe-close-btn"
          >
            Close
          </button>
        )}
        <button
          type="button"
          className="game-btn game-btn-secondary"
          onClick={handleReset}
          disabled={isSaving}
          data-testid="wardrobe-reset-btn"
        >
          Reset Outfit
        </button>
        {onSave && (
          <button
            type="button"
            className="game-btn game-btn-primary"
            onClick={() => void handleSave()}
            disabled={isSaving}
            data-testid="wardrobe-save-btn"
          >
            {isSaving ? 'Saving Outfit...' : 'Save Outfit'}
          </button>
        )}
      </div>
    </div>
  );
}
