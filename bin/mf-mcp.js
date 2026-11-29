#!/usr/bin/env node
/**
 * MotionFoundry Local STDIO MCP Server (`bin/mf-mcp.js`)
 * Compatible with Claude Code, OpenCode, Google Antigravity, Cursor, and any MCP client.
 *
 * Usage:
 *   node /path/to/MotionFoundry/bin/mf-mcp.js
 *   MF_MCP_SCOPES="capabilities:read,projects:read,projects:write,engines:execute" node bin/mf-mcp.js
 */
const readline = require('readline');
const path = require('path');
const { createPlatformServices } = require('../src/core/bootstrap');

// Redirect any stray console.log calls to stderr so stdout remains pure JSON-RPC 2.0
console.log = (...args) => process.stderr.write(args.join(' ') + '\n');

const services = createPlatformServices({
  seed: true,
  storageRoot: process.env.STORAGE_ROOT || undefined
});
const scopesEnv = process.env.MF_MCP_SCOPES
  ? process.env.MF_MCP_SCOPES.split(',').map((s) => s.trim()).filter(Boolean)
  : ['admin'];
const agentName = process.env.MF_AGENT_NAME || 'mcp-stdio-client';

const authCtx = {
  authenticated: true,
  actor: `stdio:${agentName}`,
  agentType: agentName,
  scopes: scopesEnv
};

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity
});

let chain = Promise.resolve();
let stdinClosed = false;

rl.on('line', (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  chain = chain.then(async () => {
    try {
      const parsed = JSON.parse(trimmed);
      const response = await services.mcpServer.handleJsonRpc(parsed, authCtx);
      if (response !== null) {
        process.stdout.write(JSON.stringify(response) + '\n');
      }
    } catch (err) {
      process.stdout.write(
        JSON.stringify({
          jsonrpc: '2.0',
          id: null,
          error: { code: -32700, message: `JSON parse error: ${err.message}` }
        }) + '\n'
      );
    }
  });
});

rl.on('close', () => {
  stdinClosed = true;
  chain.finally(() => {
    services.shutdown();
    process.exit(0);
  });
});
