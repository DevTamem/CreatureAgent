import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { Agent } from '@creature/shared';
import type {
  ConnectionStateSnapshot,
  SocketConnectionManager
} from '../../realtime/socketManager.js';
import { getTerminalStreamStore } from '../../realtime/terminalStreamStore.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';
import {
  AGENT_EFFORT_OPTIONS,
  ANTIGRAVITY_MODEL_PRESETS,
  getAgentMetadataModelAndEffort,
  sanitizeErrorMessage
} from '../../domain/creatures.js';

export interface TerminalPanelProps {
  agent: Agent;
  socketManager: SocketConnectionManager;
  onStartProcess?: (agentId: string, options?: StartAgentRequestDto) => Promise<void>;
  onStopProcess?: (agentId: string) => Promise<void>;
  onClose?: () => void;
  variant?: 'inline' | 'overlay';
}

export interface ExitInfo {
  exitCode: number;
  signal?: string;
  timestamp: string;
}

export type TerminalProcessBadgeState =
  | 'reconnecting'
  | 'running'
  | 'exited'
  | 'crashed'
  | 'stopped';

/**
 * Strips ANSI escape sequences for the accessible transcript mirror so screen readers
 * and DOM tests can inspect clean text alongside the xterm.js canvas.
 */
export function stripAnsiCodes(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
}

/**
 * Formats process run duration between two ISO timestamps for P13.4 exit/crash badges.
 */
export function formatProcessDuration(
  startedAt: string | null | undefined,
  endedAt: string | null | undefined
): string {
  if (!startedAt || !endedAt) return '< 1s';
  const startMs = Date.parse(startedAt);
  const endMs = Date.parse(endedAt);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs < startMs) {
    return '< 1s';
  }
  const totalSeconds = (endMs - startMs) / 1000;
  if (totalSeconds === 0) {
    return '0s';
  }
  if (totalSeconds < 1) {
    return `${totalSeconds.toFixed(1)}s`;
  }
  if (totalSeconds < 60) {
    return `${Math.round(totalSeconds)}s`;
  }
  const mins = Math.floor(totalSeconds / 60);
  const secs = Math.round(totalSeconds % 60);
  return `${mins}m ${secs}s`;
}

export function TerminalPanel({
  agent,
  socketManager,
  onStartProcess,
  onStopProcess,
  onClose,
  variant = 'inline'
}: TerminalPanelProps): React.ReactElement {
  const xtermHostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(agent.currentSessionId ?? null);
  const sessionIdRef = useRef<string | null>(agent.currentSessionId ?? null);
  const lastSeqRef = useRef<number>(-1);
  const attachedAtRef = useRef<string | null>(agent.startedAt ?? null);

  const [viewerState, setViewerState] = useState<'attaching' | 'attached' | 'detached' | 'exited'>(
    'attaching'
  );
  const viewerStateRef = useRef<'attaching' | 'attached' | 'detached' | 'exited'>('attaching');
  const [connectionState, setConnectionState] = useState<ConnectionStateSnapshot>(() =>
    socketManager.getState()
  );
  const [dimensions, setDimensions] = useState<{ cols: number; rows: number }>({
    cols: 80,
    rows: 24
  });
  const dimensionsRef = useRef<{ cols: number; rows: number }>({ cols: 80, rows: 24 });
  const [transcript, setTranscript] = useState<string>('');
  const [exitInfo, setExitInfo] = useState<ExitInfo | null>(null);
  const [commandInput, setCommandInput] = useState<string>('');
  const [attachError, setAttachError] = useState<string | null>(null);
  const [isBusyAction, setIsBusyAction] = useState<boolean>(false);
  const [confirmingRealStart, setConfirmingRealStart] = useState<boolean>(false);
  const [launchModel, setLaunchModel] = useState<string>(
    () => getAgentMetadataModelAndEffort(agent).model
  );
  const [launchEffort, setLaunchEffort] = useState<string>(
    () => getAgentMetadataModelAndEffort(agent).effort
  );

  useEffect(() => {
    const saved = getAgentMetadataModelAndEffort(agent);
    setLaunchModel(saved.model);
    setLaunchEffort(saved.effort);
  }, [agent.id, agent.metadata]);

  const updateViewerState = useCallback(
    (next: 'attaching' | 'attached' | 'detached' | 'exited') => {
      viewerStateRef.current = next;
      setViewerState(next);
    },
    []
  );

  // Sync ref with state
  const updateSessionId = useCallback((nextId: string | null) => {
    sessionIdRef.current = nextId;
    setSessionId(nextId);
  }, []);

  const updateDimensions = useCallback((cols: number, rows: number) => {
    dimensionsRef.current = { cols, rows };
    setDimensions({ cols, rows });
  }, []);

  const syncHostDimensions = useCallback(() => {
    const hostEl = xtermHostRef.current;
    let nextCols = dimensionsRef.current.cols;
    let nextRows = dimensionsRef.current.rows;

    if (fitAddonRef.current && termRef.current) {
      try {
        fitAddonRef.current.fit();
        nextCols = termRef.current.cols;
        nextRows = termRef.current.rows;
      } catch {
        // fallback to host measurement
      }
    } else if (hostEl && hostEl.clientWidth > 0 && hostEl.clientHeight > 0) {
      nextCols = Math.max(20, Math.min(500, Math.floor(hostEl.clientWidth / 8)));
      nextRows = Math.max(5, Math.min(200, Math.floor(hostEl.clientHeight / 18)));
    }

    updateDimensions(nextCols, nextRows);
    if (sessionIdRef.current && viewerStateRef.current === 'attached') {
      socketManager.resizeTerminal(sessionIdRef.current, nextCols, nextRows);
    }
  }, [socketManager, updateDimensions]);

  // Subscribe to realtime socket connection status and reconcile on recovery (P13.4)
  const prevConnStatusRef = useRef(socketManager.getState().status);
  useEffect(() => {
    return socketManager.onConnectionState((state) => {
      const prev = prevConnStatusRef.current;
      prevConnStatusRef.current = state.status;
      setConnectionState(state);

      if (
        state.status === 'connected' &&
        (prev === 'reconnecting' || prev === 'backend_down' || prev === 'disconnected') &&
        viewerStateRef.current !== 'detached'
      ) {
        updateViewerState('attaching');
        socketManager.attachTerminal(
          agent.id,
          dimensionsRef.current.cols,
          dimensionsRef.current.rows
        );
      }
    });
  }, [agent.id, socketManager, updateViewerState]);

  // Initialize xterm.js instance once
  useEffect(() => {
    const hostEl = xtermHostRef.current;
    if (!hostEl) return;

    let term: Terminal | null = null;
    let fitAddon: FitAddon | null = null;
    let resizeObserver: ResizeObserver | null = null;

    const isJsdom =
      typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent ?? '');

    if (!isJsdom) {
      try {
        term = new Terminal({
          cursorBlink: true,
          scrollback: 2000,
          convertEol: true,
          fontFamily: '"JetBrains Mono", "Cascadia Code", "Fira Code", monospace',
          fontSize: 13,
          rows: 24,
          cols: 80,
          theme: {
            background: '#131624',
            foreground: '#e2e8f0',
            cursor: '#38bdf8',
            selectionBackground: '#334155',
            green: '#4ade80',
            red: '#fb7185',
            yellow: '#facc15',
            blue: '#60a5fa',
            magenta: '#c084fc',
            cyan: '#22d3ee'
          }
        });
        fitAddon = new FitAddon();
        term.loadAddon(fitAddon);
        term.open(hostEl);
        try {
          fitAddon.fit();
          updateDimensions(term.cols, term.rows);
        } catch {
          // Layout may not be measured yet
        }

        term.onData((data) => {
          const activeSession = sessionIdRef.current;
          if (activeSession && viewerStateRef.current === 'attached') {
            socketManager.sendTerminalInput(activeSession, data);
          }
        });

        termRef.current = term;
        fitAddonRef.current = fitAddon;
      } catch {
        // Fallback smoothly to transcript view if canvas/WebGL is unavailable
        termRef.current = null;
        fitAddonRef.current = null;
      }
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        syncHostDimensions();
      });
      resizeObserver.observe(hostEl);
    }

    const onWindowResize = () => {
      syncHostDimensions();
    };
    window.addEventListener('resize', onWindowResize);

    return () => {
      window.removeEventListener('resize', onWindowResize);
      resizeObserver?.disconnect();
      try {
        term?.dispose();
      } catch {
        // ignore disposal errors in headless environments
      }
      termRef.current = null;
      fitAddonRef.current = null;
    };
  }, [socketManager, syncHostDimensions, updateDimensions]);

  const isProcessRunning =
    agent.processStatus === 'running' || agent.processStatus === 'starting';
  const isProcessRunningRef = useRef(isProcessRunning);
  isProcessRunningRef.current = isProcessRunning;

  // Subscribe to Socket.IO terminal events and attach to session for current agent
  useEffect(() => {
    lastSeqRef.current = -1;
    setAttachError(null);
    setExitInfo(null);
    updateViewerState('attaching');

    const unsubAttached = socketManager.onTerminalAttached((payload) => {
      if (payload.agentId !== agent.id) return;

      updateSessionId(payload.sessionId);
      if (!attachedAtRef.current) {
        attachedAtRef.current = payload.timestamp;
      }
      lastSeqRef.current = payload.seq;
      updateDimensions(payload.cols, payload.rows);
      setAttachError(null);
      updateViewerState(payload.status === 'exited' ? 'exited' : 'attached');

      // Reset terminal & replace with authoritative history (prevents duplicate output on reopen!)
      const joinedHistory = payload.history.join('');
      setTranscript(stripAnsiCodes(joinedHistory));

      if (termRef.current) {
        try {
          termRef.current.reset();
          termRef.current.clear();
          if (joinedHistory.length > 0) {
            termRef.current.write(joinedHistory);
          }
        } catch {
          // ignore
        }
      }
    });

    const unsubOutput = socketManager.onTerminalOutput((payload) => {
      if (payload.agentId !== agent.id) return;
      if (sessionIdRef.current && payload.sessionId !== sessionIdRef.current) return;
      // Deduplicate any chunk already covered by history or previous sequence
      if (payload.seq <= lastSeqRef.current) return;

      lastSeqRef.current = payload.seq;
      setTranscript((prev) => {
        const next = prev + stripAnsiCodes(payload.data);
        return next.length > 65536 ? next.slice(next.length - 65536) : next;
      });

      if (termRef.current) {
        try {
          termRef.current.write(payload.data);
        } catch {
          // ignore
        }
      }
    });

    const unsubExit = socketManager.onTerminalExit((payload) => {
      if (payload.agentId !== agent.id) return;
      updateViewerState('exited');
      setExitInfo({
        exitCode: payload.exitCode,
        signal: payload.signal,
        timestamp: payload.timestamp
      });
      const exitBanner = `\r\n[Process exited with code ${payload.exitCode}${
        payload.signal ? ` (${payload.signal})` : ''
      }]\r\n`;
      setTranscript((prev) => prev + stripAnsiCodes(exitBanner));
      if (termRef.current) {
        try {
          termRef.current.write(exitBanner);
        } catch {
          // ignore
        }
      }
    });

    const unsubError = socketManager.onOperationError((payload) => {
      if (
        payload.context === 'terminal:attach' ||
        payload.context === 'terminal:input' ||
        payload.context === `agent:${agent.id}`
      ) {
        if (payload.context === 'terminal:attach') {
          updateSessionId(null);
          updateViewerState('detached');
          // When opening a stopped workstation, PROCESS_NOT_FOUND simply means no active/cached
          // session exists on the server; show the clean stopped banner instead of an error alert.
          if (payload.code === 'PROCESS_NOT_FOUND' && !isProcessRunningRef.current) {
            setAttachError(null);
            return;
          }
        }
        setAttachError(sanitizeErrorMessage(payload.message));
      }
    });

    // Re-attach automatically if socket reconnects while viewer is not explicitly detached
    const unsubReconnect = socketManager.onReconnect(() => {
      if (viewerStateRef.current !== 'detached') {
        updateViewerState('attaching');
        socketManager.attachTerminal(
          agent.id,
          dimensionsRef.current.cols,
          dimensionsRef.current.rows
        );
      }
    });

    // Perform initial attach request (never spawns a process on the backend)
    socketManager.attachTerminal(
      agent.id,
      dimensionsRef.current.cols,
      dimensionsRef.current.rows
    );

    return () => {
      unsubAttached();
      unsubOutput();
      unsubExit();
      unsubError();
      unsubReconnect();
      if (sessionIdRef.current && !getTerminalStreamStore(socketManager).hasSubscribers(agent.id)) {
        socketManager.detachTerminal(sessionIdRef.current, agent.id);
      }
    };
  }, [agent.id, socketManager, updateDimensions, updateSessionId, updateViewerState]);

  // Reconcile when a new session starts or when backend snapshot marks a previously running agent stopped/crashed
  const prevProcessStatusRef = useRef(agent.processStatus);
  useEffect(() => {
    const prevStatus = prevProcessStatusRef.current;
    prevProcessStatusRef.current = agent.processStatus;

    if (agent.startedAt) {
      attachedAtRef.current = agent.startedAt;
    }

    const becameRunning =
      (agent.processStatus === 'running' || agent.processStatus === 'starting') &&
      prevStatus !== 'running' &&
      prevStatus !== 'starting';
    const hasNewSessionId =
      Boolean(agent.currentSessionId) && agent.currentSessionId !== sessionIdRef.current;

    if (becameRunning || hasNewSessionId) {
      setExitInfo(null);
      setAttachError(null);
      updateViewerState('attaching');
      socketManager.attachTerminal(
        agent.id,
        dimensionsRef.current.cols,
        dimensionsRef.current.rows
      );
      return;
    }

    // If backend snapshot reconciled a previously running agent to stopped/crashed (e.g. after server restart)
    if (
      (prevStatus === 'running' || prevStatus === 'starting') &&
      (agent.processStatus === 'stopped' || agent.processStatus === 'crashed') &&
      viewerStateRef.current !== 'exited'
    ) {
      if (
        agent.exitCode !== null ||
        agent.processStatus === 'crashed' ||
        agent.status === 'error'
      ) {
        updateViewerState('exited');
      } else {
        updateSessionId(null);
        updateViewerState('detached');
      }
    }
  }, [
    agent.id,
    agent.processStatus,
    agent.currentSessionId,
    agent.exitCode,
    agent.status,
    agent.startedAt,
    socketManager,
    updateSessionId,
    updateViewerState
  ]);

  const handleManualAttach = () => {
    setAttachError(null);
    updateViewerState('attaching');
    socketManager.attachTerminal(agent.id, dimensions.cols, dimensions.rows);
  };

  const handleManualDetach = () => {
    if (sessionIdRef.current) {
      socketManager.detachTerminal(sessionIdRef.current, agent.id);
    }
    updateViewerState('detached');
  };

  const handleFitResize = () => {
    let nextCols = dimensions.cols;
    let nextRows = dimensions.rows;
    if (fitAddonRef.current && termRef.current) {
      try {
        fitAddonRef.current.fit();
        nextCols = termRef.current.cols;
        nextRows = termRef.current.rows;
      } catch {
        // fallback to current dimensions
      }
    } else if (
      xtermHostRef.current &&
      xtermHostRef.current.clientWidth > 0 &&
      xtermHostRef.current.clientHeight > 0
    ) {
      nextCols = Math.max(20, Math.min(500, Math.floor(xtermHostRef.current.clientWidth / 8)));
      nextRows = Math.max(5, Math.min(200, Math.floor(xtermHostRef.current.clientHeight / 18)));
    }
    updateDimensions(nextCols, nextRows);
    if (sessionIdRef.current) {
      socketManager.resizeTerminal(sessionIdRef.current, nextCols, nextRows);
    }
  };

  const handleSendCommand = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput) return;
    if (!sessionIdRef.current || viewerState === 'detached') {
      setAttachError('Attach to an active terminal session before sending input.');
      return;
    }
    const payload = commandInput.endsWith('\n') ? commandInput : `${commandInput}\n`;
    socketManager.sendTerminalInput(sessionIdRef.current, payload);
    setCommandInput('');
  };

  const handleStartClick = async (confirmedReal = false) => {
    if (!onStartProcess || isBusyAction) return;
    if (agent.profileId !== 'mock' && !confirmedReal) {
      setConfirmingRealStart(true);
      return;
    }
    setIsBusyAction(true);
    setConfirmingRealStart(false);
    setAttachError(null);
    setExitInfo(null);
    try {
      const startOpts: StartAgentRequestDto =
        agent.profileId === 'mock'
          ? { mockScenario: 'input_echo' }
          : {
              ...(launchModel.trim() ? { model: launchModel.trim() } : {}),
              ...(launchEffort
                ? { effort: launchEffort as StartAgentRequestDto['effort'] }
                : {})
            };
      await onStartProcess(agent.id, startOpts);
      updateViewerState('attaching');
      socketManager.attachTerminal(agent.id, dimensions.cols, dimensions.rows);
    } finally {
      setIsBusyAction(false);
    }
  };

  const handleStopClick = async () => {
    if (!onStopProcess || isBusyAction) return;
    setIsBusyAction(true);
    try {
      await onStopProcess(agent.id);
    } finally {
      setIsBusyAction(false);
    }
  };

  // Prevent global hotkeys (WASD, E, Space, F3) from firing while typing inside the terminal,
  // while allowing Escape to dismiss the workstation overlay smoothly back to gameplay (P13.2 / P13.3).
  const stopGlobalHotkeys = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      if (onClose) {
        e.stopPropagation();
        onClose();
      }
      return;
    }
    e.stopPropagation();
  };

  // Forward raw keystrokes from the terminal host in headless/fallback mode while isolating hotkeys (P13.2)
  const handleHostKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      if (onClose) {
        e.stopPropagation();
        onClose();
      }
      return;
    }
    e.stopPropagation();

    if (termRef.current !== null) {
      // Native xterm.js onData handles raw keystrokes when canvas terminal is active
      return;
    }
    const activeSession = sessionIdRef.current;
    if (!activeSession || viewerStateRef.current !== 'attached') return;

    if (e.ctrlKey && (e.key === 'c' || e.key === 'C')) {
      e.preventDefault();
      socketManager.sendTerminalInput(activeSession, '\x03');
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      socketManager.sendTerminalInput(activeSession, '\n');
      return;
    }
    if (e.key === 'Backspace') {
      e.preventDefault();
      socketManager.sendTerminalInput(activeSession, '\x7f');
      return;
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      socketManager.sendTerminalInput(activeSession, '\t');
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      socketManager.sendTerminalInput(activeSession, e.key);
    }
  };

  // Derive truthful exit / crash info from live socket event OR authoritative backend agent state (P13.4)
  const effectiveExitInfo: ExitInfo | null =
    exitInfo ??
    (!isProcessRunning &&
    (agent.exitCode !== null ||
      agent.processStatus === 'crashed' ||
      agent.status === 'error')
      ? {
          exitCode: agent.exitCode ?? (agent.processStatus === 'crashed' || agent.status === 'error' ? 1 : 0),
          signal: agent.terminationSignal ?? undefined,
          timestamp: agent.stoppedAt ?? agent.updatedAt
        }
      : null);

  const exitDuration = effectiveExitInfo
    ? formatProcessDuration(
        agent.startedAt ?? attachedAtRef.current,
        effectiveExitInfo.timestamp
      )
    : null;

  const isCrashed =
    !isProcessRunning &&
    (agent.processStatus === 'crashed' ||
      agent.status === 'error' ||
      (effectiveExitInfo !== null && effectiveExitInfo.exitCode !== 0));

  const isSocketReconnecting =
    connectionState.status === 'reconnecting' || connectionState.status === 'backend_down';

  const processBadgeState: TerminalProcessBadgeState = isSocketReconnecting
    ? 'reconnecting'
    : isProcessRunning && exitInfo === null
      ? 'running'
      : isCrashed
        ? 'crashed'
        : effectiveExitInfo !== null
          ? 'exited'
          : 'stopped';

  const sanitizedAgentError = agent.lastError ? sanitizeErrorMessage(agent.lastError) : null;

  return (
    <section
      className={`terminal-panel terminal-panel-${variant}`}
      data-testid={`terminal-panel-${agent.id}`}
      onKeyDown={stopGlobalHotkeys}
      onKeyUp={stopGlobalHotkeys}
      onKeyPress={stopGlobalHotkeys}
    >
      <header className="terminal-panel-toolbar">
        <div className="terminal-toolbar-left">
          <span
            className={`game-pill terminal-process-badge-${processBadgeState}`}
            data-testid="terminal-process-status"
            data-process-status={processBadgeState}
          >
            {processBadgeState === 'reconnecting' && '🟡 Reconnecting'}
            {processBadgeState === 'running' && '⚙️ Process Running'}
            {processBadgeState === 'exited' &&
              `🏁 Process Exited (Code ${effectiveExitInfo?.exitCode ?? 0} • ${exitDuration})`}
            {processBadgeState === 'crashed' &&
              `💥 Process Crashed (Code ${effectiveExitInfo?.exitCode ?? 1} • ${exitDuration})`}
            {processBadgeState === 'stopped' && `⏹ Process Stopped (${agent.status})`}
          </span>
          <span
            className={`game-pill terminal-badge-${viewerState}`}
            data-testid="terminal-viewer-state"
          >
            {viewerState === 'attached' && '🟢 Attached'}
            {viewerState === 'attaching' && '🟡 Attaching...'}
            {viewerState === 'detached' && '⚪ Viewer Detached'}
            {viewerState === 'exited' && '🔴 Session Exited'}
          </span>
          <span className="terminal-meta-pill" data-testid="terminal-session-id">
            Session: {sessionId ? sessionId.slice(0, 18) : 'None'}
          </span>
          <span className="terminal-meta-pill" data-testid="terminal-dimensions">
            {dimensions.cols}×{dimensions.rows}
          </span>
        </div>

        <div className="terminal-toolbar-actions">
          <button
            type="button"
            className="game-btn game-btn-xs game-btn-secondary"
            onClick={handleFitResize}
            title="Fit terminal dimensions to panel"
            data-testid="terminal-fit-btn"
          >
            📏 Fit
          </button>

          {viewerState === 'attached' ? (
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              onClick={handleManualDetach}
              title="Detach viewer without stopping the underlying process"
              data-testid="terminal-detach-btn"
            >
              🔌 Detach Viewer
            </button>
          ) : (
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-primary"
              onClick={handleManualAttach}
              title="Attach viewer to existing agent terminal session"
              data-testid="terminal-attach-btn"
            >
              🔗 Attach Viewer
            </button>
          )}

          {isProcessRunning ? (
            onStopProcess && (
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-danger"
                onClick={() => void handleStopClick()}
                disabled={isBusyAction}
                title="Terminate the running agent process on the backend"
                data-testid="terminal-stop-btn"
              >
                ⏹ Stop Process
              </button>
            )
          ) : (
            onStartProcess && (
              <button
                type="button"
                className="game-btn game-btn-xs game-btn-success"
                onClick={() => void handleStartClick(false)}
                disabled={isBusyAction}
                title="Start agent process on the backend"
                data-testid="terminal-start-btn"
              >
                ▶ Start Process
              </button>
            )
          )}
        </div>
      </header>

      {confirmingRealStart && !isProcessRunning && (
        <div
          className="terminal-banner terminal-banner-warning"
          role="alert"
          data-testid="terminal-confirm-real-start"
        >
          <div>
            <strong>⚠️ Confirm Real CLI Launch:</strong> Start allowlisted CLI{' '}
            <code>{agent.profileId}</code> in workspace <code>{agent.workspace}</code>?
          </div>
          <div className="form-row-2" style={{ marginTop: '8px', marginBottom: '8px' }}>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85em' }}>
              <span>AI Model (Optional)</span>
              <input
                type="text"
                className="game-input"
                list="terminal-model-presets"
                value={launchModel}
                onChange={(e) => setLaunchModel(e.target.value)}
                placeholder="CLI default (or type model ID)"
                data-testid="terminal-launch-model-input"
              />
              <datalist id="terminal-model-presets">
                {ANTIGRAVITY_MODEL_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </label>
            <label style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontSize: '0.85em' }}>
              <span>Reasoning Effort</span>
              <select
                className="game-select"
                value={launchEffort}
                onChange={(e) => setLaunchEffort(e.target.value)}
                data-testid="terminal-launch-effort-select"
              >
                {AGENT_EFFORT_OPTIONS.map((opt) => (
                  <option key={opt.value || 'default'} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="real-process-confirm-actions">
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-success"
              onClick={() => void handleStartClick(true)}
              disabled={isBusyAction}
              data-testid="terminal-confirm-real-start-btn"
            >
              ✅ Confirm & Start Real Process
            </button>
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-secondary"
              onClick={() => setConfirmingRealStart(false)}
              disabled={isBusyAction}
              data-testid="terminal-cancel-real-start-btn"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {isSocketReconnecting && (
        <div
          className="terminal-banner terminal-banner-warning"
          role="status"
          data-testid="terminal-reconnect-banner"
        >
          <strong>
            🔄 {connectionState.status === 'backend_down' ? 'Backend Connection Lost' : 'Reconnecting to Backend...'}
          </strong>
          <span>
            Live terminal stream will automatically re-attach and reconcile with authoritative backend state upon recovery.
          </span>
        </div>
      )}

      {!isProcessRunning && !effectiveExitInfo && !isCrashed && (
        <div
          className="terminal-banner terminal-banner-stopped"
          data-testid="terminal-stopped-banner"
        >
          <div>
            <strong>
              Workstation Agent Stopped — Status: {agent.status.toUpperCase()}
            </strong>
            <span>
              {agent.name} ({agent.profileId} in <code>{agent.workspace}</code>) has no active background process. Inspecting a computer never auto-starts a process.
            </span>
          </div>
          {onStartProcess && (
            <button
              type="button"
              className="game-btn game-btn-xs game-btn-success"
              onClick={() => void handleStartClick(false)}
              disabled={isBusyAction}
              data-testid="terminal-stopped-start-btn"
            >
              ▶ Start Process
            </button>
          )}
        </div>
      )}

      {attachError && (
        <div className="terminal-banner terminal-banner-warning" data-testid="terminal-error-banner">
          <span>ℹ️ {attachError}</span>
        </div>
      )}

      {effectiveExitInfo && (
        <div
          className={`terminal-banner ${
            !isCrashed && effectiveExitInfo.exitCode === 0
              ? 'terminal-banner-success'
              : 'terminal-banner-danger'
          }`}
          data-testid="terminal-exit-banner"
        >
          <div>
            <strong>
              {isCrashed ? 'Process Crashed' : 'Process Exited'} (Code {effectiveExitInfo.exitCode}
              {effectiveExitInfo.signal ? `, Signal: ${effectiveExitInfo.signal}` : ''})
            </strong>{' '}
            <span data-testid="terminal-exit-duration">Duration: {exitDuration}</span>
            {sanitizedAgentError && (
              <div data-testid="terminal-crash-error">Error: {sanitizedAgentError}</div>
            )}
          </div>
          <span>Session history remains inspectable until TTL expires.</span>
        </div>
      )}

      <div className="terminal-viewport-wrapper">
        <div
          ref={xtermHostRef}
          className="terminal-xterm-host"
          tabIndex={0}
          role="region"
          aria-label={`Interactive terminal viewport for ${agent.name}`}
          onKeyDown={handleHostKeyDown}
          data-testid="terminal-xterm-host"
        />
        <pre
          className="terminal-transcript-mirror"
          aria-live="polite"
          data-testid="terminal-transcript"
        >
          {transcript ||
            (viewerState === 'detached'
              ? 'Viewer detached. Click "Attach Viewer" to stream session output.'
              : 'Waiting for terminal stream...')}
        </pre>
      </div>

      <form className="terminal-input-form" onSubmit={handleSendCommand}>
        <input
          type="text"
          className="game-input terminal-command-input"
          value={commandInput}
          onChange={(e) => setCommandInput(e.target.value)}
          onKeyDown={stopGlobalHotkeys}
          placeholder={
            viewerState === 'attached'
              ? 'Type command or response and press Enter...'
              : 'Attach viewer to send terminal input...'
          }
          disabled={viewerState !== 'attached'}
          aria-label="Terminal stdin command input"
          data-testid="terminal-command-input"
        />
        <button
          type="submit"
          className="game-btn game-btn-primary"
          disabled={viewerState !== 'attached' || !commandInput}
          data-testid="terminal-send-btn"
        >
          Send ↵
        </button>
      </form>
    </section>
  );
}
