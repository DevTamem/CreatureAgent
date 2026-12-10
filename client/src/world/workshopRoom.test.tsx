// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { Agent, Desk, SystemMetrics, Task } from '@creature/shared';
import { computeWorkshopTrophies, countCustomizedDesks } from './workshopTrophies.js';
import { WorkshopTrophyModal } from './WorkshopModals.js';
import {
  INTERACTABLES,
  WORKSHOP_CRAFT_BENCH,
  WORKSHOP_HIRING_BOARD,
  WORKSHOP_TROPHY_CASE,
  WORKSHOP_WARDROBE_STAGE
} from './worldConfig.js';
import {
  buildInteractables,
  buildOccluders,
  interactionPrompt,
  isInteractable,
  resolveInteraction
} from './interaction.js';
import { OverviewView } from '../components/overview/OverviewView.js';
import { PersonalMonitorOs } from '../components/personal-os/PersonalMonitorOs.js';

const NOW = '2026-12-10T12:00:00.000Z';

function makeAgent(id: string, archivedAt: string | null = null): Agent {
  return {
    id,
    name: `Creature ${id}`,
    role: 'Builder',
    speciesId: 'species-fox',
    appearanceId: 'default',
    deskId: null,
    profileId: 'mock',
    workspace: './workspaces/default',
    repositoryId: null,
    version: 1,
    status: 'idle',
    processStatus: 'stopped',
    currentTaskId: null,
    currentSessionId: null,
    startedAt: null,
    stoppedAt: null,
    exitCode: null,
    terminationSignal: null,
    waitingReason: null,
    lastError: null,
    createdAt: NOW,
    updatedAt: NOW,
    archivedAt
  };
}

function makeTask(id: string, status: Task['status']): Task {
  return {
    id,
    title: `Task ${id}`,
    description: 'Workshop milestone test task',
    status,
    assignedAgentId: null,
    createdAt: NOW,
    updatedAt: NOW,
    completedAt: status === 'completed' ? NOW : null
  };
}

function makeDesk(id: string, customized = false): Desk {
  return {
    id,
    name: `Desk ${id}`,
    position: { x: 0, y: 0, z: 0 },
    rotation: 0,
    assignedAgentId: null,
    accessories: customized
      ? { plant: 'bonsai_tree', toy: 'none', keyboard: 'default_office', poster: 'none' }
      : { plant: 'none', toy: 'none', keyboard: 'default_office', poster: 'none' },
    createdAt: NOW,
    updatedAt: NOW
  };
}

const SAMPLE_METRICS: SystemMetrics = {
  cpuPercent: 31.4,
  memoryRssMb: 248.6,
  dbSizeBytes: 131072,
  activeSubagents: 2,
  uptimeSeconds: 3725,
  status: 'optimal',
  tableCounts: { agents: 2, tasks: 5, attempts: 4, desks: 6, repositories: 1 }
};

describe('Creature Workshop & Trophy Gallery', () => {
  afterEach(() => {
    cleanup();
  });

  it('registers all 4 Workshop stations and targets them cleanly from the Workshop floor', () => {
    expect(INTERACTABLES.WORKSHOP_WARDROBE_STAGE).toEqual(WORKSHOP_WARDROBE_STAGE);
    expect(INTERACTABLES.WORKSHOP_TROPHY_CASE).toEqual(WORKSHOP_TROPHY_CASE);
    expect(INTERACTABLES.WORKSHOP_CRAFT_BENCH).toEqual(WORKSHOP_CRAFT_BENCH);
    expect(INTERACTABLES.WORKSHOP_HIRING_BOARD).toEqual(WORKSHOP_HIRING_BOARD);

    const interactables = buildInteractables(new Map());
    const occluders = buildOccluders();

    expect(isInteractable([14.2, 1.65, -3.5], WORKSHOP_WARDROBE_STAGE.id, interactables, occluders)).toBe(true);
    expect(isInteractable([15.2, 1.65, -3.0], WORKSHOP_TROPHY_CASE.id, interactables, occluders)).toBe(true);
    expect(isInteractable([12.6, 1.65, -1.6], WORKSHOP_CRAFT_BENCH.id, interactables, occluders)).toBe(true);
    expect(isInteractable([10.4, 1.65, -4.8], WORKSHOP_HIRING_BOARD.id, interactables, occluders)).toBe(true);

    const trophyIt = interactables.find((i) => i.id === WORKSHOP_TROPHY_CASE.id)!;
    expect(interactionPrompt(trophyIt)).toBe('Inspect Trophy & Milestone Gallery');
    expect(resolveInteraction(trophyIt).kind).toBe('workshop_trophy_case');

    const benchIt = interactables.find((i) => i.id === WORKSHOP_CRAFT_BENCH.id)!;
    expect(interactionPrompt(benchIt)).toBe('Customize Office Desk Decor');
    expect(resolveInteraction(benchIt).kind).toBe('workshop_craft_bench');

    const hireIt = interactables.find((i) => i.id === WORKSHOP_HIRING_BOARD.id)!;
    expect(interactionPrompt(hireIt)).toBe('Open Creature Hiring Board');
    expect(resolveInteraction(hireIt).kind).toBe('workshop_hiring_board');
  });

  it('computes dynamic trophy unlock progress from active agents, completed tasks, and decorated desks', () => {
    const empty = computeWorkshopTrophies([], [], [makeDesk('d1', false)]);
    expect(empty).toHaveLength(6);
    expect(empty.every((t) => !t.unlocked)).toBe(true);
    expect(countCustomizedDesks([makeDesk('d1', false)])).toBe(0);

    const agents = [
      makeAgent('a1'),
      makeAgent('a2'),
      makeAgent('a3'),
      makeAgent('a4'),
      makeAgent('a5', NOW) // archived should not count
    ];
    const tasks = [
      ...Array.from({ length: 5 }, (_, i) => makeTask(`t${i}`, 'completed')),
      makeTask('t-pending', 'pending')
    ];
    const desks = [makeDesk('d1', false), makeDesk('d2', true)];

    const progress = computeWorkshopTrophies(agents, tasks, desks);
    const byId = new Map(progress.map((t) => [t.id, t]));

    expect(byId.get('first-hire')?.unlocked).toBe(true);
    expect(byId.get('full-squad')?.unlocked).toBe(true);
    expect(byId.get('full-squad')?.current).toBe(4);
    expect(byId.get('first-quest')?.unlocked).toBe(true);
    expect(byId.get('quest-master')?.unlocked).toBe(true);
    expect(byId.get('grand-architect')?.unlocked).toBe(false);
    expect(byId.get('grand-architect')?.current).toBe(5);
    expect(byId.get('decorated-office')?.unlocked).toBe(true);
  });

  it('renders WorkshopTrophyModal showing unlocked and locked milestones', () => {
    render(
      <WorkshopTrophyModal
        isOpen={true}
        agents={[makeAgent('a1')]}
        tasks={[makeTask('t1', 'completed')]}
        desks={[makeDesk('d1', true)]}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByTestId('workshop-trophy-modal').textContent).toContain('3 of 6 studio trophies unlocked');
    expect(screen.getByTestId('workshop-trophy-card-first-hire').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('workshop-trophy-card-first-quest').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('workshop-trophy-card-decorated-office').getAttribute('data-unlocked')).toBe('true');
    expect(screen.getByTestId('workshop-trophy-card-full-squad').getAttribute('data-unlocked')).toBe('false');
  });

  it('displays live system telemetry inside Dashboard Overview and Personal Monitor OS', () => {
    const onRefresh = vi.fn();
    render(
      <OverviewView
        agents={[makeAgent('a1')]}
        desks={[makeDesk('d1')]}
        tasks={[makeTask('t1', 'completed')]}
        config={null}
        systemMetrics={SAMPLE_METRICS}
        onRefreshMetrics={onRefresh}
        onStartAgent={vi.fn()}
        onStopAgent={vi.fn()}
        onOpenTerminal={vi.fn()}
        onNavigateTab={vi.fn()}
      />
    );

    expect(screen.getByTestId('overview-telemetry-status').textContent).toBe('OPTIMAL');
    expect(screen.getByTestId('overview-telemetry-cpu').textContent).toBe('31.4%');
    expect(screen.getByTestId('overview-telemetry-memory').textContent).toBe('248.6 MB');
    expect(screen.getByTestId('overview-telemetry-db').textContent).toBe('128.0 KB');
    expect(screen.getByTestId('overview-telemetry-uptime').textContent).toBe('1h 2m');

    fireEvent.click(screen.getByTestId('overview-telemetry-refresh-btn'));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    cleanup();

    render(
      <PersonalMonitorOs
        open={true}
        onClose={vi.fn()}
        activeTab="command"
        onTabChange={vi.fn()}
        agents={[]}
        tasks={[]}
        systemMetrics={SAMPLE_METRICS}
        pomodoro={{ mode: 'focus', secondsLeft: 1500, running: false, completedSessions: 0 }}
        onPomodoroToggle={vi.fn()}
        onPomodoroReset={vi.fn()}
        onPomodoroModeChange={vi.fn()}
        moodId="warm-study"
        onMoodChange={vi.fn()}
        vinylIndex={null}
        onVinylSelect={vi.fn()}
        weatherMode="clear"
        onWeatherModeChange={vi.fn()}
        timeMode="realtime"
        onTimeModeChange={vi.fn()}
        fixedTime={0.5}
        onFixedTimeChange={vi.fn()}
        lavaLampOn={true}
        onToggleLavaLamp={vi.fn()}
        floorLampOn={true}
        onToggleFloorLamp={vi.fn()}
        dndOn={false}
        onToggleDnd={vi.fn()}
        hoopScore={0}
        hoopStreak={0}
      />
    );

    const posTelemetry = screen.getByTestId('personal-os-system-telemetry');
    expect(posTelemetry.textContent).toContain('OPTIMAL');
    expect(posTelemetry.textContent).toContain('31.4%');
    expect(posTelemetry.textContent).toContain('249 MB');
    expect(posTelemetry.textContent).toContain('128.0 KB');
    expect(posTelemetry.textContent).toContain('1h 2m');
  });
});
