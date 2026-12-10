import React, { useMemo } from 'react';
import type { Agent, Desk, Task } from '@creature/shared';
import { GameModal } from '../components/primitives/GameModal.js';
import { computeWorkshopTrophies } from './workshopTrophies.js';

export interface WorkshopTrophyModalProps {
  isOpen: boolean;
  agents: readonly Agent[];
  tasks: readonly Task[];
  desks: readonly Desk[];
  onClose: () => void;
}

/**
 * Interactive Trophy & Milestones Gallery modal opened when pressing [E]
 * on `workshop-trophy-case-1` in the Creature Workshop.
 */
export function WorkshopTrophyModal({
  isOpen,
  agents,
  tasks,
  desks,
  onClose
}: WorkshopTrophyModalProps): React.JSX.Element | null {
  const trophies = useMemo(
    () => computeWorkshopTrophies(agents, tasks, desks),
    [agents, tasks, desks]
  );
  const unlockedCount = trophies.filter((t) => t.unlocked).length;

  return (
    <GameModal
      isOpen={isOpen}
      onClose={onClose}
      title="🏆 Trophy & Milestone Gallery"
      subtitle={`${unlockedCount} of ${trophies.length} studio trophies unlocked`}
      testId="workshop-trophy-modal"
    >
      <div className="workshop-trophy-grid" data-testid="workshop-trophy-grid">
        {trophies.map((trophy) => (
          <div
            key={trophy.id}
            className={`game-card workshop-trophy-card ${
              trophy.unlocked ? 'is-unlocked' : 'is-locked'
            }`}
            data-testid={`workshop-trophy-card-${trophy.id}`}
            data-unlocked={trophy.unlocked ? 'true' : 'false'}
          >
            <div className="workshop-trophy-card-head">
              <span
                className="workshop-trophy-icon"
                style={{
                  background: trophy.unlocked ? trophy.accentColor : 'var(--bg-surface-alt)'
                }}
                aria-hidden="true"
              >
                {trophy.icon}
              </span>
              <div>
                <h4 className="workshop-trophy-title">{trophy.title}</h4>
                <span
                  className={`game-pill ${
                    trophy.unlocked ? 'game-pill-success' : 'game-pill-outline'
                  }`}
                >
                  {trophy.unlocked ? 'Unlocked' : `${trophy.current} / ${trophy.target}`}
                </span>
              </div>
            </div>
            <p className="muted-text workshop-trophy-desc">{trophy.description}</p>
            <div className="workshop-trophy-bar" aria-hidden="true">
              <div
                className="workshop-trophy-bar-fill"
                style={{
                  width: `${trophy.progressPct}%`,
                  background: trophy.unlocked ? trophy.color : '#94a3b8'
                }}
              />
            </div>
          </div>
        ))}
      </div>
    </GameModal>
  );
}
