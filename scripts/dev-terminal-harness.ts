/**
 * [DEV ONLY] Developer Terminal Transport Harness CLI
 * Connects to a running CreatureAgent backend via Socket.IO,
 * allows attaching to an agent, streaming live output, sending input,
 * resizing, detaching, and reattaching.
 *
 * Usage:
 *   npx tsx scripts/dev-terminal-harness.ts [serverUrl] [agentId]
 * Default:
 *   serverUrl = http://127.0.0.1:3001
 *   agentId = agent-dev-1
 */

import { io } from 'socket.io-client';
import readline from 'node:readline';
import type {
  TerminalAttachedPayload,
  TerminalOutputPayload,
  TerminalExitPayload,
  OperationErrorPayload
} from '../shared/src/schemas/socketEvents.js';

const serverUrl = process.argv[2] || 'http://127.0.0.1:3001';
const agentId = process.argv[3] || 'agent-dev-1';

console.log('====================================================');
console.log('   [DEV ONLY] Terminal Transport Harness CLI        ');
console.log('====================================================');
console.log(`Connecting to server: ${serverUrl}`);
console.log(`Target agent ID:     ${agentId}`);
console.log('Commands:');
console.log('  :attach          - Attach to agent terminal');
console.log('  :detach          - Detach from current session');
console.log('  :resize <c> <r>  - Resize dimensions (e.g. :resize 100 30)');
console.log('  :quit            - Exit harness');
console.log('  <anything else>  - Sent as stdin to terminal process');
console.log('----------------------------------------------------');

const socket = io(serverUrl, {
  transports: ['websocket', 'polling']
});

let currentSessionId: string | null = null;

socket.on('connect', () => {
  console.log(`\n[SOCKET] Connected to ${serverUrl} (socket ID: ${socket.id})`);
  console.log(`[SOCKET] Automatically requesting terminal:attach for agent: ${agentId}...`);
  socket.emit('terminal:attach', { agentId, cols: 80, rows: 24 });
});

socket.on('disconnect', (reason) => {
  console.log(`\n[SOCKET] Disconnected: ${reason}`);
  currentSessionId = null;
});

socket.on('terminal:attached', (payload: TerminalAttachedPayload) => {
  currentSessionId = payload.sessionId;
  console.log(`\n[TERMINAL:ATTACHED] Session: ${payload.sessionId} (Status: ${payload.status})`);
  console.log(`[TERMINAL:ATTACHED] Dimensions: ${payload.cols}x${payload.rows}`);
  if (payload.history && payload.history.length > 0) {
    console.log('[HISTORY START]');
    for (const chunk of payload.history) {
      process.stdout.write(chunk);
    }
    console.log('\n[HISTORY END]');
  }
});

socket.on('terminal:output', (payload: TerminalOutputPayload) => {
  process.stdout.write(payload.data);
});

socket.on('terminal:exit', (payload: TerminalExitPayload) => {
  console.log(`\n[TERMINAL:EXIT] Process exited with code ${payload.exitCode} (signal: ${payload.signal || 'none'})`);
});

socket.on('operation:error', (payload: OperationErrorPayload) => {
  console.error(`\n[ERROR: ${payload.code}] ${payload.message} (context: ${payload.context || 'none'})`);
});

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
});

rl.on('line', (line) => {
  const trimmed = line.trim();

  if (trimmed === ':quit') {
    console.log('Exiting harness...');
    socket.disconnect();
    process.exit(0);
  }

  if (trimmed === ':attach') {
    console.log(`Attaching to agent ${agentId}...`);
    socket.emit('terminal:attach', { agentId });
    return;
  }

  if (trimmed === ':detach') {
    if (!currentSessionId) {
      console.log('Not currently attached to any session.');
      return;
    }
    console.log(`Detaching from session ${currentSessionId}...`);
    socket.emit('terminal:detach', { sessionId: currentSessionId });
    currentSessionId = null;
    return;
  }

  if (trimmed.startsWith(':resize')) {
    const parts = trimmed.split(' ');
    const cols = parseInt(parts[1], 10) || 80;
    const rows = parseInt(parts[2], 10) || 24;
    if (!currentSessionId) {
      console.log('Cannot resize: not attached to a session.');
      return;
    }
    console.log(`Resizing session to ${cols}x${rows}...`);
    socket.emit('terminal:resize', { sessionId: currentSessionId, cols, rows });
    return;
  }

  // Regular input sent to terminal
  if (!currentSessionId) {
    console.log('[WARN] Not attached to a session. Run :attach first.');
    return;
  }

  socket.emit('terminal:input', {
    sessionId: currentSessionId,
    data: line + '\n'
  });
});

