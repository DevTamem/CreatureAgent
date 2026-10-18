import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { Agent } from '@creature/shared';
import type { SocketConnectionManager } from '../../realtime/socketManager.js';
import type { StartAgentRequestDto } from '../../api/apiClient.js';

export interface TerminalPanelProps {
  agent: Agent;
  socketManager: SocketConnectionManager;
  onStartProcess?: (agentId: string, options?: StartAgentRequestDto) => Promise<void>;
  onStopProcess?: (agentId: string) => Promise<void>;
  variant?: 'inline' | 'overlay';
}

export interface ExitInfo {
  exitCode: number;
  signal?: string;
  timestamp: string;
}

/**
 * Strips ANSI escape sequences for the accessible transcript mirror so screen readers
 * and DOM tests can inspect clean text alongside the xterm.js canvas.
 */
export function stripAnsiCodes(input: string): string {
  // eslint-disable-next-line no-control-regex
  return input.replace(/\x1B\[[0-?]*[ -/]*[@-~]/g, '');
}

export function TerminalPanel({
  agent,
  socketManager,
  onStartProcess,
  onStopProcess,
  variant = 'inline'
}: TerminalPanelProps): React.ReactElement {
  const xtermHostRef = useRef<HTMLDivElement | null>(null);
  const termRef = useRef<Terminal | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  const [sessionId, setSessionId] = useState<string | null>(agent.currentSessionId ?? null);
  const sessionIdRef = useRef<string | null>(agent.currentSessionId ?? null);
  const lastSeqRef = useRef<number>(-1);

  const [viewerState, setViewerState] = useState<'attaching' | 'attached' | 'detached' | 'exited'>(
    'attaching'
  );
  const [dimensions, setDimensions] = useState<{ cols: number; rows: number }>({
    cols: 80,
    rows: 24
  });
  const [transcript, setTranscript] = useState<string>('');
  const [exitInfo, setExitInfo] = useState<ExitInfo | null>(null);
  const [commandInput, setCommandInput] = useState<string>('');
  const [attachError, setAttachError] = useState<string | null>(null);
  const [isBusyAction, setIsBusyAction] = useState<boolean>(false);

  // Sync ref with state
  const updateSessionId = useCallback((nextId: string | null) => {
    sessionIdRef.current = nextId;
    setSessionId(nextId);
  }, []);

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
          setDimensions({ cols: term.cols, rows: term.rows });
        } catch {
          // Layout may not be measured yet
        }

        term.onData((data) => {
          const activeSession = sessionIdRef.current;
          if (activeSession) {
            socketManager.sendTerminalInput(activeSession, data);
          }
        });

        termRef.current = term;
        fitAddonRef.current = fitAddon;

        if (typeof ResizeObserver !== 'undefined') {
          resizeObserver = new ResizeObserver(() => {
            if (!fitAddonRef.current || !termRef.current) return;
            try {
              fitAddonRef.current.fit();
              const nextCols = termRef.current.cols;
              const nextRows = termRef.current.rows;
              setDimensions({ cols: nextCols, rows: nextRows });
              if (sessionIdRef.current) {
                socketManager.resizeTerminal(sessionIdRef.current, nextCols, nextRows);
              }
            } catch {
              // ignore transient layout errors
            }
          });
          resizeObserver.observe(hostEl);
        }
      } catch {
        // Fallback smoothly to transcript view if canvas/WebGL is unavailable
        termRef.current = null;
        fitAddonRef.current = null;
      }
    }

    return () => {
      resizeObserver?.disconnect();
      try {
        term?.dispose();
      } catch {
        // ignore disposal errors in headless environments
      }
      termRef.current = null;
      fitAddonRef.current = null;
    };
  }, [socketManager]);

  // Subscribe to Socket.IO terminal events and attach to session for current agent
  useEffect(() => {
    lastSeqRef.current = -1;
    setAttachError(null);
    setExitInfo(null);
    setViewerState('attaching');

    const unsubAttached = socketManager.onTerminalAttached((payload) => {
      if (payload.agentId !== agent.id) return;

      updateSessionId(payload.sessionId);
      lastSeqRef.current = payload.seq;
      setDimensions({ cols: payload.cols, rows: payload.rows });
      setAttachError(null);
      setViewerState(payload.status === 'exited' ? 'exited' : 'attached');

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
      setViewerState('exited');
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
        setAttachError(payload.message);
        if (payload.context === 'terminal:attach') {
          setViewerState('detached');
        }
      }
    });

    // Re-attach automatically if socket reconnects while viewer is not explicitly detached
    const unsubReconnect = socketManager.onReconnect(() => {
      setViewerState((current) => {
        if (current !== 'detached') {
          socketManager.attachTerminal(agent.id, dimensions.cols, dimensions.rows);
          return 'attaching';
        }
        return current;
      });
    });

    // Perform initial attach request
    socketManager.attachTerminal(agent.id, dimensions.cols, dimensions.rows);

    return () => {
      unsubAttached();
      unsubOutput();
      unsubExit();
      unsubError();
      unsubReconnect();
      if (sessionIdRef.current) {
        socketManager.detachTerminal(sessionIdRef.current, agent.id);
      }
    };
    // Only re-run when agent.id or agent.currentSessionId changes
  }, [agent.id, agent.currentSessionId, socketManager, updateSessionId]);

  const handleManualAttach = () => {
    setAttachError(null);
    setViewerState('attaching');
    socketManager.attachTerminal(agent.id, dimensions.cols, dimensions.rows);
  };

  const handleManualDetach = () => {
    if (sessionIdRef.current) {
      socketManager.detachTerminal(sessionIdRef.current, agent.id);
    }
    setViewerState('detached');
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
    }
    setDimensions({ cols: nextCols, rows: nextRows });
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

  const handleStartClick = async () => {
    if (!onStartProcess || isBusyAction) return;
    setIsBusyAction(true);
    setAttachError(null);
    try {
      await onStartProcess(
        agent.id,
        agent.profileId === 'mock' ? { mockScenario: 'input_echo' } : {}
      );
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

  // Prevent global hotkeys (WASD, E, Space) from firing while typing inside the terminal
  const stopGlobalHotkeys = (e: React.KeyboardEvent) => {
    e.stopPropagation();
  };

  const isProcessRunning =
    agent.processStatus === 'running' || agent.processStatus === 'starting';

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
                onClick={() => void handleStartClick()}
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

      {attachError && (
        <div className="terminal-banner terminal-banner-warning" data-testid="terminal-error-banner">
          <span>ℹ️ {attachError}</span>
        </div>
      )}

      {exitInfo && (
        <div
          className={`terminal-banner ${
            exitInfo.exitCode === 0 ? 'terminal-banner-success' : 'terminal-banner-danger'
          }`}
          data-testid="terminal-exit-banner"
        >
          <strong>
            Process Exited (Code {exitInfo.exitCode}
            {exitInfo.signal ? `, Signal: ${exitInfo.signal}` : ''})
          </strong>
          <span>Session history remains inspectable until TTL expires.</span>
        </div>
      )}

      <div className="terminal-viewport-wrapper">
        <div
          ref={xtermHostRef}
          className="terminal-xterm-host"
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
