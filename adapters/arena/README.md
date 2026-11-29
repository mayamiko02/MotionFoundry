# Arena Agent Mode — MotionFoundry Integration Guide

Arena Agent Mode connects directly to MotionFoundry inside the shared repository sandbox using three zero-config interfaces:

1. **CLI (`bin/mf.js`):**
   ```bash
   node bin/mf.js capabilities
   node bin/mf.js projects list
   node bin/mf.js skills list
   ```
2. **Streamable HTTP MCP (`POST http://127.0.0.1:3000/mcp`):**
   Standard JSON-RPC 2.0 MCP calls (`initialize`, `tools/list`, `tools/call`, `resources/list`, `resources/read`) with optional `Authorization: Bearer <MF_API_TOKEN>` capability scoping.
3. **REST + SSE + Live Preview (`http://0.0.0.0:3000`):**
   Full OpenAPI 3.1 schema at `/api/openapi.json` and real-time job progress via `/api/jobs/stream`.
