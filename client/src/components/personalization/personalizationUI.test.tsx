// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { Agent, Desk, CreatureWearables } from '@creature/shared';
import { WardrobePanel, HEADWEAR_ITEMS } from './WardrobePanel.js';
import { DeskDecoratorPanel } from './DeskDecoratorPanel.js';
import { AvatarPreviewTurntable } from './AvatarPreviewTurntable.js';
import { SocketConnectionManager, type SocketLike } from '../../realtime/socketManager.js';
import { CreatureApiClient } from '../../api/apiClient.js';

beforeEach(() => {
  if (typeof HTMLDialogElement !== 'undefined') {
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
  }
});

const mockAgent: Agent = {
  id: 'agent-fox-1',
  name: 'Rusty Fox',
  role: 'Backend Engineer',
  speciesId: 'species-fox',
  appearanceId: 'appearance-amber',
  status: 'idle',
  processStatus: 'stopped',
  deskId: 'desk-1',
  profileId: 'mock',
  workspace: './workspaces/office-engine',
  repositoryId: null,
  currentTaskId: null,
  currentSessionId: null,
  startedAt: null,
  stoppedAt: null,
  exitCode: null,
  terminationSignal: null,
  waitingReason: null,
  lastError: null,
  wearables: {
    headwear: 'none',
    eyewear: 'none',
    neckwear: 'none',
    handheld: 'none'
  },
  metadata: {},
  version: 1,
  archivedAt: null,
  createdAt: '2026-11-25T10:00:00.000Z',
  updatedAt: '2026-11-25T10:00:00.000Z'
};

const mockDesk: Desk = {
  id: 'desk-1',
  name: 'Desk 1 — Sunlight Window',
  position: { x: -4, y: 0, z: -3 },
  rotation: 0,
  assignedAgentId: 'agent-fox-1',
  accessories: {
    plant: 'none',
    toy: 'none',
    keyboard: 'default_office',
    poster: 'none',
    stickyNote: {
      text: 'Sprint Goal: ship P21',
      color: '#fef08a'
    }
  },
  createdAt: '2026-11-25T10:00:00.000Z',
  updatedAt: '2026-11-25T10:00:00.000Z'
};

describe('Phase 21.4 Personalization UI & Turntable', () => {
  describe('AvatarPreviewTurntable', () => {
    it('renders the turntable container and controls without crashing', () => {
      render(
        <AvatarPreviewTurntable
          speciesId="species-fox"
          appearanceId="appearance-amber"
          wearables={{ headwear: 'propeller_cap', eyewear: 'sunglasses' }}
        />
      );

      expect(screen.getByTestId('avatar-preview-turntable')).toBeTruthy();
      expect(screen.getByTestId('turntable-drag-surface')).toBeTruthy();
      expect(screen.getByTestId('turntable-slider')).toBeTruthy();
      expect(screen.getByTestId('turntable-rotate-left')).toBeTruthy();
      expect(screen.getByTestId('turntable-rotate-right')).toBeTruthy();
    });

    it('updates rotation angle when clicking rotate buttons and dragging slider', () => {
      render(
        <AvatarPreviewTurntable
          speciesId="species-fox"
          appearanceId="appearance-amber"
        />
      );

      const slider = screen.getByTestId('turntable-slider') as HTMLInputElement;
      expect(slider.value).toBe('0');

      fireEvent.click(screen.getByTestId('turntable-rotate-right'));
      expect(slider.value).toBe('45');

      fireEvent.click(screen.getByTestId('turntable-rotate-left'));
      expect(slider.value).toBe('0');

      fireEvent.change(slider, { target: { value: '180' } });
      expect(slider.value).toBe('180');
    });
  });

  describe('WardrobePanel', () => {
    it('switches category navigation tabs and displays respective catalog items', () => {
      render(<WardrobePanel agent={mockAgent} />);

      // Default active tab is headwear
      expect(screen.getByTestId('wardrobe-tab-headwear').className).toContain('wardrobe-tab-active');
      expect(screen.getByTestId('wardrobe-item-propeller_cap')).toBeTruthy();
      expect(screen.getByTestId('wardrobe-item-top_hat')).toBeTruthy();

      // Switch to Eyewear
      fireEvent.click(screen.getByTestId('wardrobe-tab-eyewear'));
      expect(screen.getByTestId('wardrobe-tab-eyewear').className).toContain('wardrobe-tab-active');
      expect(screen.getByTestId('wardrobe-item-nerd_glasses')).toBeTruthy();
      expect(screen.getByTestId('wardrobe-item-cyber_visor')).toBeTruthy();

      // Switch to Neckwear
      fireEvent.click(screen.getByTestId('wardrobe-tab-neckwear'));
      expect(screen.getByTestId('wardrobe-tab-neckwear').className).toContain('wardrobe-tab-active');
      expect(screen.getByTestId('wardrobe-item-winter_scarf')).toBeTruthy();
      expect(screen.getByTestId('wardrobe-item-dev_lanyard')).toBeTruthy();

      // Switch to Handheld
      fireEvent.click(screen.getByTestId('wardrobe-tab-handheld'));
      expect(screen.getByTestId('wardrobe-tab-handheld').className).toContain('wardrobe-tab-active');
      expect(screen.getByTestId('wardrobe-item-rubber_duck')).toBeTruthy();
      expect(screen.getByTestId('wardrobe-item-coffee_mug')).toBeTruthy();
    });

    it('equips and removes wearables, updates active equipped card style and summary', () => {
      const onChange = vi.fn();
      render(<WardrobePanel agent={mockAgent} onChange={onChange} />);

      // Initially headwear is none
      const capItem = screen.getByTestId('wardrobe-item-propeller_cap');
      expect(capItem.className).not.toContain('wardrobe-item-equipped');

      // Click Equip on propeller cap
      fireEvent.click(screen.getByTestId('wardrobe-equip-propeller_cap'));
      expect(capItem.className).toContain('wardrobe-item-equipped');
      expect(screen.getByTestId('wardrobe-remove-propeller_cap')).toBeTruthy();
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ headwear: 'propeller_cap' })
      );

      // Summary reflects equipped item
      const summary = screen.getByTestId('wardrobe-equipped-summary');
      expect(summary.textContent).toContain(HEADWEAR_ITEMS.propeller_cap.name);

      // Click Remove on propeller cap
      fireEvent.click(screen.getByTestId('wardrobe-remove-propeller_cap'));
      expect(capItem.className).not.toContain('wardrobe-item-equipped');
      expect(onChange).toHaveBeenCalledWith(
        expect.objectContaining({ headwear: 'none' })
      );
    });

    it('resets outfit to initial state when Reset Outfit button is clicked', () => {
      const initialWearables: CreatureWearables = {
        headwear: 'wizard_hat',
        eyewear: 'sunglasses',
        neckwear: 'bowtie',
        handheld: 'coffee_mug'
      };
      render(<WardrobePanel initialWearables={initialWearables} />);

      expect(screen.getByTestId('wardrobe-item-wizard_hat').className).toContain('wardrobe-item-equipped');

      // Change headwear to beanie
      fireEvent.click(screen.getByTestId('wardrobe-equip-beanie'));
      expect(screen.getByTestId('wardrobe-item-beanie').className).toContain('wardrobe-item-equipped');

      // Reset
      fireEvent.click(screen.getByTestId('wardrobe-reset-btn'));
      expect(screen.getByTestId('wardrobe-item-wizard_hat').className).toContain('wardrobe-item-equipped');
      expect(screen.getByTestId('wardrobe-item-beanie').className).not.toContain('wardrobe-item-equipped');
    });

    it('calls onSave with updated wearables payload when Save Outfit is clicked', async () => {
      const onSave = vi.fn().mockResolvedValue(undefined);
      render(<WardrobePanel agent={mockAgent} onSave={onSave} />);

      // Equip Top Hat
      fireEvent.click(screen.getByTestId('wardrobe-equip-top_hat'));

      // Equip Visor in Eyewear
      fireEvent.click(screen.getByTestId('wardrobe-tab-eyewear'));
      fireEvent.click(screen.getByTestId('wardrobe-equip-cyber_visor'));

      // Click Save Outfit
      fireEvent.click(screen.getByTestId('wardrobe-save-btn'));

      await waitFor(() => {
        expect(onSave).toHaveBeenCalledWith({
          headwear: 'top_hat',
          eyewear: 'cyber_visor',
          neckwear: 'none',
          handheld: 'none'
        });
      });

      expect(screen.getByTestId('wardrobe-saved-badge')).toBeTruthy();
    });
  });

  describe('DeskDecoratorPanel', () => {
    it('renders all slot dropdown pickers and populates initial values', () => {
      const onApply = vi.fn();
      render(<DeskDecoratorPanel desk={mockDesk} onApply={onApply} />);

      expect((screen.getByTestId('desk-decorator-plant-select') as HTMLSelectElement).value).toBe('none');
      expect((screen.getByTestId('desk-decorator-toy-select') as HTMLSelectElement).value).toBe('none');
      expect((screen.getByTestId('desk-decorator-keyboard-select') as HTMLSelectElement).value).toBe('default_office');
      expect((screen.getByTestId('desk-decorator-poster-select') as HTMLSelectElement).value).toBe('none');

      const stickyTextarea = screen.getByTestId('desk-decorator-sticky-text') as HTMLTextAreaElement;
      expect(stickyTextarea.value).toBe('Sprint Goal: ship P21');
      expect(screen.getByTestId('desk-decorator-sticky-counter').textContent).toContain(
        `${'Sprint Goal: ship P21'.length} / 120`
      );
    });

    it('updates sticky note text, character counter, and color swatch selection', () => {
      render(<DeskDecoratorPanel desk={mockDesk} onApply={vi.fn()} />);

      const textarea = screen.getByTestId('desk-decorator-sticky-text');
      fireEvent.change(textarea, { target: { value: 'Fix all bugs before release!' } });

      expect(screen.getByTestId('desk-decorator-sticky-counter').textContent).toContain(
        `${'Fix all bugs before release!'.length} / 120`
      );
      expect(screen.getByTestId('desk-decorator-sticky-preview').textContent).toContain(
        'Fix all bugs before release!'
      );

      // Switch color swatch to Cyan (#bae6fd)
      const cyanSwatch = screen.getByTestId('desk-decorator-sticky-color-#bae6fd');
      fireEvent.click(cyanSwatch);
      expect(cyanSwatch.className).toContain('sticky-swatch-selected');
    });

    it('submits accessories update when Apply to Desk is clicked', async () => {
      const onApply = vi.fn().mockResolvedValue(undefined);
      render(<DeskDecoratorPanel desk={mockDesk} onApply={onApply} />);

      // Select Bonsai Tree
      fireEvent.change(screen.getByTestId('desk-decorator-plant-select'), {
        target: { value: 'bonsai_tree' }
      });

      // Select Newton's Cradle
      fireEvent.change(screen.getByTestId('desk-decorator-toy-select'), {
        target: { value: 'newtons_cradle' }
      });

      // Select Cyber RGB Split Keyboard
      fireEvent.change(screen.getByTestId('desk-decorator-keyboard-select'), {
        target: { value: 'cyber_rgb_split' }
      });

      // Select Code or Die poster
      fireEvent.change(screen.getByTestId('desk-decorator-poster-select'), {
        target: { value: 'code_or_die' }
      });

      // Click Apply to Desk
      fireEvent.click(screen.getByTestId('desk-decorator-apply-btn'));

      await waitFor(() => {
        expect(onApply).toHaveBeenCalledWith({
          plant: 'bonsai_tree',
          toy: 'newtons_cradle',
          keyboard: 'cyber_rgb_split',
          poster: 'code_or_die',
          stickyNote: {
            text: 'Sprint Goal: ship P21',
            color: '#fef08a'
          }
        });
      });

      expect(screen.getByTestId('desk-decorator-applied-badge')).toBeTruthy();
    });
  });

  describe('Real-Time Socket Events Synchronization', () => {
    it('listens for agent:wearables_updated and desk:accessories_updated events', () => {
      const registeredHandlers: Record<string, ((...args: unknown[]) => void)[]> = {};

      const mockSocket = {
        connected: true,
        on: vi.fn((event: string, listener: (...args: unknown[]) => void) => {
          registeredHandlers[event] = registeredHandlers[event] || [];
          registeredHandlers[event].push(listener);
          return mockSocket;
        }),
        off: vi.fn(),
        emit: vi.fn(),
        connect: vi.fn(),
        disconnect: vi.fn()
      };

      const socketManager = new SocketConnectionManager({
        socketFactory: () => mockSocket as unknown as SocketLike
      });

      const onWearablesUpdated = vi.fn();
      const onAccessoriesUpdated = vi.fn();

      socketManager.onAgentWearablesUpdated(onWearablesUpdated);
      socketManager.onDeskAccessoriesUpdated(onAccessoriesUpdated);

      // Simulate incoming agent:wearables_updated event
      const agentPayload = {
        agentId: 'agent-fox-1',
        wearables: {
          headwear: 'top_hat',
          eyewear: 'sunglasses',
          neckwear: 'winter_scarf',
          handheld: 'rubber_duck'
        },
        timestamp: '2026-11-25T12:00:00.000Z'
      };

      registeredHandlers['agent:wearables_updated']?.forEach((cb) => cb(agentPayload));
      expect(onWearablesUpdated).toHaveBeenCalledWith(agentPayload);

      // Simulate incoming desk:accessories_updated event
      const deskPayload = {
        deskId: 'desk-1',
        accessories: {
          plant: 'bonsai_tree',
          toy: 'mini_duck',
          keyboard: 'cyber_rgb_split',
          poster: 'pixel_mountains',
          stickyNote: {
            text: 'Real-time test message',
            color: '#bbf7d0'
          }
        },
        timestamp: '2026-11-25T12:00:00.000Z'
      };

      registeredHandlers['desk:accessories_updated']?.forEach((cb) => cb(deskPayload));
      expect(onAccessoriesUpdated).toHaveBeenCalledWith(deskPayload);
    });
  });

  describe('ApiClient Personalization Methods', () => {
    it('calls updateAgentWearables with PATCH /api/agents/:id/wearables', async () => {
      const customFetch = vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({ ...mockAgent, wearables: { headwear: 'beanie' } })
      });

      const client = new CreatureApiClient({ baseUrl: 'http://localhost:3001', fetchImpl: customFetch });
      const updated = await client.updateAgentWearables('agent-fox-1', {
        headwear: 'beanie',
        eyewear: 'none',
        neckwear: 'none',
        handheld: 'none'
      });

      expect(customFetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/agents/agent-fox-1/wearables',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({
            headwear: 'beanie',
            eyewear: 'none',
            neckwear: 'none',
            handheld: 'none'
          })
        })
      );
      expect(updated.wearables?.headwear).toBe('beanie');
    });

    it('calls updateDeskAccessories with PATCH /api/desks/:id/accessories', async () => {
      const customFetch = vi.fn().mockResolvedValue({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          ...mockDesk,
          accessories: { plant: 'cactus_terrace', toy: 'retro_robot' }
        })
      });

      const client = new CreatureApiClient({ baseUrl: 'http://localhost:3001', fetchImpl: customFetch });
      const updated = await client.updateDeskAccessories('desk-1', {
        plant: 'cactus_terrace',
        toy: 'retro_robot',
        keyboard: 'default_office',
        poster: 'none'
      });

      expect(customFetch).toHaveBeenCalledWith(
        'http://localhost:3001/api/desks/desk-1/accessories',
        expect.objectContaining({
          method: 'PATCH',
          body: JSON.stringify({
            plant: 'cactus_terrace',
            toy: 'retro_robot',
            keyboard: 'default_office',
            poster: 'none'
          })
        })
      );
      expect(updated.accessories?.plant).toBe('cactus_terrace');
    });
  });
});
