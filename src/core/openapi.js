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
      '/api/skills/native/{id}': {
        get: { summary: 'Inspect a verified MotionFoundry native skill manifest, schema & test cases' }
      },
      '/api/skills/native/{id}/toggle': {
        post: { summary: 'Enable or disable a MotionFoundry native skill' }
      },
      '/api/skills/native/{id}/execute': {
        post: { summary: 'Execute a verified MotionFoundry native skill' }
      },
      '/api/skills/library': {
        get: { summary: 'Search & filter the central 952-entry migrated skills library (query, category, disposition, licence, candidacy)' }
      },
      '/api/skills/library/{id}': {
        get: { summary: 'Inspect a migrated skill entry by stableId (mf-ref-XXXX), id, or folderName including reverse-engineering analysis' }
      },
      '/api/skills/audit': {
        get: { summary: 'Audit & classify all 952+ imported reference skills (licences, overlaps, risks, dispositions)' }
      },
      '/api/skills': {
        get: { summary: 'List workspace-imported custom or downloaded skills in storage/skills' }
      },
      '/api/skills/manual': {
        post: { summary: 'Create a workspace custom instructional skill' }
      },
      '/api/skills/github': {
        post: { summary: 'Import & passively inspect a GitHub repository into storage/skills' }
      },
      '/api/skills/upload': {
        post: { summary: 'Import & passively inspect a .zip or .tar.gz skill archive' }
      },
      '/api/config': {
        get: { summary: 'Inspect runtime upload limit, storage quota, and browsable roots' },
        patch: { summary: 'Update runtime upload limit or storage quota (requires admin scope)' }
      },
      '/api/overview': {
        get: { summary: 'Workspace storage telemetry, disk capacity, and recent assets summary' }
      },
      '/api/files': {
        get: { summary: 'List files and directories under a safe workspace-relative path' }
      },
      '/api/files/content': {
        get: { summary: 'Stream, download, or text-preview a workspace file with HTTP Byte-Range support' }
      },
      '/api/upload': {
        post: { summary: 'Upload media or document files via multipart/form-data' }
      },
      '/api/backups': {
        get: { summary: 'List workspace .tar.gz backups (requires admin scope)' },
        post: { summary: 'Create a full workspace .tar.gz snapshot (requires admin scope)' }
      },
      '/api/backups/restore': {
        post: { summary: 'Restore workspace from a .tar.gz snapshot (requires admin scope)' }
      },
      '/api/tools/mediainfo': {
        post: { summary: 'Inspect container, video, and audio stream metadata via MediaInfo' }
      },
      '/api/tools/scenes': {
        post: { summary: 'Detect shot boundaries via PySceneDetect + OpenCV and export .otio' }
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
