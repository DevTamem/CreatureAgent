export const DEV_TERMINAL_HARNESS_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>[DEV ONLY] Terminal Transport Harness</title>
  <style>
    :root {
      --bg: #1e1e2e;
      --card-bg: #282a36;
      --term-bg: #11111b;
      --text: #cdd6f4;
      --accent: #89b4fa;
      --success: #a6e3a1;
      --danger: #f38ba8;
      --warning: #f9e2af;
      --border: #45475a;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, monospace;
      background: var(--bg);
      color: var(--text);
      margin: 0;
      padding: 20px;
      box-sizing: border-box;
    }
    header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid var(--border);
      padding-bottom: 12px;
      margin-bottom: 20px;
    }
    .badge {
      padding: 4px 8px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: bold;
      text-transform: uppercase;
    }
    .badge-dev { background: #f38ba8; color: #111; }
    .badge-status { background: #45475a; color: #fff; }
    .badge-online { background: #a6e3a1; color: #111; }
    .badge-offline { background: #f38ba8; color: #fff; }

    .grid {
      display: grid;
      grid-template-columns: 320px 1fr;
      gap: 20px;
    }
    .panel {
      background: var(--card-bg);
      padding: 16px;
      border-radius: 8px;
      border: 1px solid var(--border);
    }
    .panel h2 {
      margin-top: 0;
      font-size: 16px;
      border-bottom: 1px solid var(--border);
      padding-bottom: 8px;
    }
    label {
      display: block;
      font-size: 13px;
      margin: 8px 0 4px;
    }
    input, select, button {
      width: 100%;
      padding: 8px;
      background: var(--term-bg);
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 4px;
      box-sizing: border-box;
      font-family: monospace;
    }
    button {
      background: #313244;
      cursor: pointer;
      margin-top: 8px;
      font-weight: bold;
      transition: background 0.15s;
    }
    button:hover { background: #45475a; }
    button.primary { background: #89b4fa; color: #111; }
    button.primary:hover { background: #b4befe; }
    button.danger { background: #f38ba8; color: #111; }
    button.danger:hover { background: #eba0ac; }
    button.success { background: #a6e3a1; color: #111; }
    button.success:hover { background: #94e2d5; }

    #terminal-container {
      display: flex;
      flex-direction: column;
      height: 600px;
    }
    #terminal-screen {
      flex: 1;
      background: var(--term-bg);
      padding: 12px;
      border-radius: 4px;
      border: 1px solid var(--border);
      overflow-y: auto;
      white-space: pre-wrap;
      font-family: "Courier New", Courier, monospace;
      font-size: 13px;
      line-height: 1.4;
      color: #a6e3a1;
    }
    #input-bar {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }
    #input-bar input { flex: 1; }
    #input-bar button { width: 100px; margin: 0; }
    #events-log {
      max-height: 140px;
      overflow-y: auto;
      background: var(--term-bg);
      padding: 8px;
      font-size: 11px;
      border-radius: 4px;
      border: 1px solid var(--border);
      margin-top: 12px;
    }
    .dim { color: #6c7086; }
    .out { color: #a6e3a1; }
    .err { color: #f38ba8; }
    .info { color: #89b4fa; }
  </style>
</head>
<body>
  <header>
    <div>
      <span class="badge badge-dev">DEV ONLY</span>
      <strong style="margin-left: 8px; font-size: 18px;">Terminal Transport Harness</strong>
      <span class="dim" style="margin-left: 12px;">Phase 05 Testing Utility</span>
    </div>
    <div>
      Socket: <span id="socket-status" class="badge badge-offline">Disconnected</span>
      Session: <span id="session-badge" class="badge badge-status">None</span>
    </div>
  </header>

  <div class="grid">
    <div class="panel">
      <h2>Controls & Scenarios</h2>
      <label>Agent ID</label>
      <input type="text" id="agent-id-input" value="agent-dev-1">

      <label>Dimensions</label>
      <div style="display:flex; gap: 8px;">
        <input type="number" id="cols-input" value="80" placeholder="Cols">
        <input type="number" id="rows-input" value="24" placeholder="Rows">
      </div>
      <button id="btn-resize">Send Resize Event</button>

      <hr style="border: 0; border-top: 1px solid var(--border); margin: 16px 0;">

      <button id="btn-attach" class="primary">Attach Terminal</button>
      <button id="btn-detach">Detach Terminal</button>
      <button id="btn-snapshot">Request State Snapshot</button>

      <hr style="border: 0; border-top: 1px solid var(--border); margin: 16px 0;">
      <h2>Agent & Mock Lifecycle</h2>
      <button id="btn-start-mock" class="success">Start Agent (Interactive Echo)</button>
      <button id="btn-start-success">Start Agent (Scenario: Success)</button>
      <button id="btn-start-crash" class="danger">Start Agent (Scenario: Crash)</button>
      <button id="btn-stop-agent" class="danger">Stop Agent</button>

      <div style="margin-top: 16px;">
        <label>Recent Events</label>
        <div id="events-log"></div>
      </div>
    </div>

    <div class="panel" id="terminal-container">
      <h2>Live Terminal Output <button id="btn-clear" style="width: auto; float: right; padding: 2px 8px; margin: 0; font-size: 11px;">Clear</button></h2>
      <div id="terminal-screen">Terminal disconnected. Attach to an active session to view output.</div>
      <form id="input-bar" onsubmit="return false;">
        <input type="text" id="stdin-input" placeholder="Type command/input and press Enter..." autocomplete="off">
        <button type="submit" id="btn-send-input" class="primary">Send</button>
      </form>
    </div>
  </div>

  <script src="/socket.io/socket.io.js"></script>
  <script>
    const socket = io({ transports: ['websocket', 'polling'] });
    const screen = document.getElementById('terminal-screen');
    const socketStatus = document.getElementById('socket-status');
    const sessionBadge = document.getElementById('session-badge');
    const eventsLog = document.getElementById('events-log');
    const stdinInput = document.getElementById('stdin-input');
    const agentInput = document.getElementById('agent-id-input');
    const colsInput = document.getElementById('cols-input');
    const rowsInput = document.getElementById('rows-input');

    let currentSessionId = null;

    function logEvent(text, type = 'info') {
      const el = document.createElement('div');
      el.className = type;
      el.textContent = \`[\${new Date().toLocaleTimeString()}] \${text}\`;
      eventsLog.appendChild(el);
      eventsLog.scrollTop = eventsLog.scrollHeight;
    }

    function appendOutput(text) {
      if (screen.textContent === 'Terminal disconnected. Attach to an active session to view output.') {
        screen.textContent = '';
      }
      screen.textContent += text;
      screen.scrollTop = screen.scrollHeight;
    }

    socket.on('connect', () => {
      socketStatus.textContent = 'Connected (' + socket.id.slice(0, 6) + ')';
      socketStatus.className = 'badge badge-online';
      logEvent('Socket connected: ' + socket.id);
    });

    socket.on('disconnect', () => {
      socketStatus.textContent = 'Disconnected';
      socketStatus.className = 'badge badge-offline';
      sessionBadge.textContent = 'None';
      currentSessionId = null;
      logEvent('Socket disconnected', 'err');
    });

    socket.on('terminal:attached', (payload) => {
      currentSessionId = payload.sessionId;
      sessionBadge.textContent = payload.sessionId.slice(0, 14) + '...';
      screen.textContent = '';
      logEvent('Attached to session ' + payload.sessionId, 'info');
      if (payload.history && payload.history.length > 0) {
        payload.history.forEach(appendOutput);
      }
    });

    socket.on('terminal:output', (payload) => {
      appendOutput(payload.data);
    });

    socket.on('terminal:exit', (payload) => {
      logEvent(\`Session exited (code: \${payload.exitCode}, signal: \${payload.signal || 'none'})\`, 'err');
      appendOutput(\`\\r\\n[Process terminated with exit code \${payload.exitCode}]\\r\\n\`);
    });

    socket.on('operation:error', (payload) => {
      logEvent(\`Error [\${payload.code}]: \${payload.message}\`, 'err');
    });

    socket.on('state:snapshot', (payload) => {
      logEvent(\`Snapshot received: \${payload.agents.length} agents, seq: \${payload.seq}\`, 'info');
    });

    socket.on('agent:state', (payload) => {
      logEvent(\`Agent state changed: \${payload.agentId} -> \${payload.runtimeState.processStatus}\`, 'info');
    });

    // Attach button
    document.getElementById('btn-attach').addEventListener('click', () => {
      const agentId = agentInput.value.trim();
      const cols = parseInt(colsInput.value) || 80;
      const rows = parseInt(rowsInput.value) || 24;
      socket.emit('terminal:attach', { agentId, cols, rows });
    });

    // Detach button
    document.getElementById('btn-detach').addEventListener('click', () => {
      if (currentSessionId) {
        socket.emit('terminal:detach', { sessionId: currentSessionId });
        logEvent('Detached from session ' + currentSessionId);
        currentSessionId = null;
        sessionBadge.textContent = 'None';
      }
    });

    // Resize button
    document.getElementById('btn-resize').addEventListener('click', () => {
      if (!currentSessionId) return alert('Attach to a session first');
      const cols = parseInt(colsInput.value) || 80;
      const rows = parseInt(rowsInput.value) || 24;
      socket.emit('terminal:resize', { sessionId: currentSessionId, cols, rows });
      logEvent(\`Sent resize: \${cols}x\${rows}\`);
    });

    // Snapshot button
    document.getElementById('btn-snapshot').addEventListener('click', () => {
      socket.emit('state:snapshot');
    });

    // Clear button
    document.getElementById('btn-clear').addEventListener('click', () => {
      screen.textContent = '';
    });

    // Send Input
    function sendInput() {
      const val = stdinInput.value;
      if (!val) return;
      if (!currentSessionId) {
        return alert('Attach to a terminal session first!');
      }
      socket.emit('terminal:input', {
        sessionId: currentSessionId,
        data: val.endsWith('\\n') ? val : val + '\\n'
      });
      stdinInput.value = '';
    }

    document.getElementById('btn-send-input').addEventListener('click', sendInput);
    document.getElementById('input-bar').addEventListener('submit', (e) => {
      e.preventDefault();
      sendInput();
    });

    // Helper to start agent
    async function startAgentWithScenario(scenario, options) {
      const agentId = agentInput.value.trim();
      try {
        const res = await fetch(\`/api/agents/\${encodeURIComponent(agentId)}/start\`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mockScenario: scenario, mockOptions: options })
        });
        if (res.ok) {
          logEvent(\`Agent \${agentId} started (\${scenario})\`, 'info');
        } else {
          const err = await res.json();
          logEvent(\`Start failed: \${err.message || res.statusText}\`, 'err');
        }
      } catch (e) {
        logEvent('Start error: ' + e.message, 'err');
      }
    }

    document.getElementById('btn-start-mock').addEventListener('click', () => {
      startAgentWithScenario('input_echo');
    });

    document.getElementById('btn-start-success').addEventListener('click', () => {
      startAgentWithScenario('success', { exitCode: 0, outputChunks: ['[MOCK TASK] Success\\n'] });
    });

    document.getElementById('btn-start-crash').addEventListener('click', () => {
      startAgentWithScenario('crash', { startupErrorMessage: 'Simulated dev crash' });
    });

    document.getElementById('btn-stop-agent').addEventListener('click', async () => {
      const agentId = agentInput.value.trim();
      try {
        const res = await fetch(\`/api/agents/\${encodeURIComponent(agentId)}/stop\`, {
          method: 'POST'
        });
        if (res.ok) {
          logEvent(\`Agent \${agentId} stopped\`, 'info');
        } else {
          const err = await res.json();
          logEvent(\`Stop failed: \${err.message}\`, 'err');
        }
      } catch (e) {
        logEvent('Stop error: ' + e.message, 'err');
      }
    });
  </script>
</body>
</html>
`;

