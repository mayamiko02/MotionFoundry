function buildOpenApiSpec(baseUrl = 'http://127.0.0.1:3000') {
  return {
    openapi: '3.1.0',
    info: {
      title: 'MotionFoundry Creative Production Platform API',
      version: '2.0.0',
      description:
        'Agent-independent REST, SSE, and Streamable HTTP MCP interface for MotionFoundry Core, Creative Engines (Video, Graphic Design, Animation, Audio, Reverse Engineering Lab), Projects, Skills, and Repository Management.'
    },
    servers: [{ url: baseUrl }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          description: 'Scoped MotionFoundry API token (`mf_...`). Optional on local loopback unless MF_REQUIRE_AUTH=1.'
        }
      }
    },
    paths: {
      '/api/health': { get: { summary: 'Server health & subsystem readiness check' } },
      '/api/openapi.json': { get: { summary: 'OpenAPI 3.1 specification' } },
      '/mcp': {
        post: { summary: 'Streamable HTTP MCP JSON-RPC 2.0 endpoint (initialize, tools/list, tools/call, resources/list)' },
        get: { summary: 'Streamable HTTP MCP Server-Sent Events channel' }
      },
      '/api/capabilities': { get: { summary: 'Live creative engine capability discovery (operational vs interchange)' } },
      '/api/projects': {
        get: { summary: 'List all creative projects' },
        post: { summary: 'Create a new creative project' }
      },
      '/api/projects/{id}': {
        get: { summary: 'Inspect project metadata, assets, and versions' },
        patch: { summary: 'Update project notes, metadata, or checkpoint version' }
      },
      '/api/projects/{id}/assets': {
        get: { summary: 'List project assets filtered by role' },
        post: { summary: 'Bind an existing workspace file or write an editable artifact into the project' }
      },
      '/api/projects/{id}/export': {
        post: { summary: 'Export portable .mfpkg.tar.gz project archive with manifest' }
      },
      '/api/jobs': {
        get: { summary: 'List jobs across queue' },
        post: { summary: 'Enqueue a Video, Graphic Design, Animation, Audio, or Reverse Lab job' }
      },
      '/api/jobs/stream': {
        get: { summary: 'Real-time Server-Sent Events (SSE) job progress stream' }
      },
      '/api/jobs/{id}': {
        get: { summary: 'Get job status, progress, event log, and output paths' }
      },
      '/api/workflows': {
        get: { summary: 'List composable multi-step workflows' },
        post: { summary: 'Create a custom workflow' }
      },
      '/api/workflows/{id}/execute': {
        post: { summary: 'Execute a composable workflow' }
      },
      '/api/skills/native': {
        get: { summary: 'List schema-validated original MotionFoundry executable skills' }
      },
      '/api/skills/native/{id}/execute': {
        post: { summary: 'Execute a verified MotionFoundry native skill' }
      },
      '/api/skills/audit': {
        get: { summary: 'Audit & classify all 952+ imported reference skills (licences, overlaps, risks, dispositions)' }
      },
      '/api/repos': {
        get: { summary: 'List managed repositories with provenance & rollback status' },
        post: { summary: 'Request approval to install a repository' }
      },
      '/api/repos/search': {
        get: { summary: 'Search GitHub repositories' }
      },
      '/api/repos/{id}/install': {
        post: { summary: 'Install or update an approved repository with automatic rollback snapshot' }
      },
      '/api/repos/{id}/rollback': {
        post: { summary: 'Roll back a repository to its previous snapshot' }
      },
      '/api/approvals': {
        get: { summary: 'List security approval gate requests' }
      },
      '/api/approvals/{id}/decide': {
        post: { summary: 'Approve or reject a gated installation or operation' }
      },
      '/api/auth/tokens': {
        get: { summary: 'List scoped agent API tokens' },
        post: { summary: 'Issue a new scoped API token for OpenCode, Claude Code, Antigravity, Arena, or custom agents' }
      },
      '/api/audit': {
        get: { summary: 'Inspect immutable security & agent action audit log' }
      },
      '/api/agents/adapters': {
        get: { summary: 'Retrieve ready-to-use connection configurations for OpenCode, Claude Code, Google Antigravity, and Arena' }
      }
    }
  };
}

module.exports = { buildOpenApiSpec };
