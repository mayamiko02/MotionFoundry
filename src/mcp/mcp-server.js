const { StorageError } = require('../storage');

const MCP_PROTOCOL_VERSION = '2025-03-26';

/**
 * Agent-independent Model Context Protocol (MCP) Server supporting:
 *  - Streamable HTTP (`POST /mcp` JSON-RPC 2.0 + `GET /mcp` SSE stream)
 *  - Local STDIO (`bin/mf-mcp.js` newline-delimited JSON-RPC 2.0)
 *
 * Enforces per-token capability filtering (`scopes`) and approval gates so internal/destructive
 * tools are never blindly exposed without authorization.
 */
class McpServer {
  constructor({ engineRegistry, nativeSkills, projectService, jobQueue, workflowService, exporterService, repoManager, authService, storage }) {
    this.engines = engineRegistry;
    this.skills = nativeSkills;
    this.projects = projectService;
    this.jobs = jobQueue;
    this.workflows = workflowService;
    this.exporter = exporterService;
    this.repos = repoManager;
    this.auth = authService;
    this.storage = storage;

    this.tools = this._defineTools();
  }

  _defineTools() {
    return [
      {
        name: 'list_capabilities',
        scope: 'capabilities:read',
        description:
          'Discover MotionFoundry runtime creative engines (Video, Graphic Design, Animation, Audio, Reverse Engineering Lab), their truthful operational vs. interchange status, and supported operations.',
        inputSchema: { type: 'object', properties: { forceRefresh: { type: 'boolean' } } },
        handler: async (args) => this.engines.inspectCapabilities({ forceRefresh: Boolean(args?.forceRefresh) })
      },
      {
        name: 'list_skills',
        scope: 'skills:read',
        description: 'List verified MotionFoundry executable skills with JSON schemas, versions, licences, and required engines.',
        inputSchema: {
          type: 'object',
          properties: {
            category: { type: 'string' },
            onlyEnabled: { type: 'boolean', default: true }
          }
        },
        handler: async (args) => ({
          nativeSkills: this.skills.listNativeSkills({
            onlyEnabled: args?.onlyEnabled !== false,
            category: args?.category || null
          })
        })
      },
      {
        name: 'search_skills',
        scope: 'skills:read',
        description:
          'Search both verified MotionFoundry native skills and the 952-entry migrated skills library (filtering by query, category, disposition, or licence).',
        inputSchema: {
          type: 'object',
          required: ['query'],
          properties: {
            query: { type: 'string' },
            category: { type: 'string' },
            disposition: { type: 'string' },
            license: { type: 'string' },
            limit: { type: 'number', default: 20 },
            includeReferenceCatalogue: { type: 'boolean', default: true }
          }
        },
        handler: async (args) => {
          const nativeMatches = this.skills.listNativeSkills({
            query: args.query,
            category: args.category || null
          });
          const libraryMatches =
            args.includeReferenceCatalogue !== false
              ? this.skills.queryMigratedLibrary({
                  query: args.query,
                  category: args.category || '',
                  disposition: args.disposition || '',
                  license: args.license || '',
                  limit: Number(args.limit || 20)
                })
              : null;
          return { nativeMatches, referenceMatches: libraryMatches };
        }
      },
      {
        name: 'inspect_library_skill',
        scope: 'skills:read',
        description:
          'Inspect a migrated library skill by stableId (e.g. mf-ref-0001), original id, or folderName — returning provenance, verified licence, reverse-engineering analysis, file manifest, and SKILL.md / REFERENCE_STUB.md content.',
        inputSchema: {
          type: 'object',
          required: ['id'],
          properties: {
            id: { type: 'string', description: 'stableId (mf-ref-XXXX), original skill id, or folderName.' }
          }
        },
        handler: async (args) => this.skills.getMigratedLibraryEntry(args.id)
      },
      {
        name: 'inspect_tool',
        scope: 'capabilities:read',
        description: 'Inspect detailed schema, dependencies, quality criteria, and operational status of a specific engine or native skill.',
        inputSchema: {
          type: 'object',
          required: ['id'],
          properties: { id: { type: 'string', description: 'Engine ID (video, design, animation, audio, reverse_lab) or Skill ID (mf-*).' } }
        },
        handler: async (args) => {
          const caps = await this.engines.inspectCapabilities();
          const eng = caps.engines.find((e) => e.id === args.id);
          if (eng) return { kind: 'engine', engine: eng };
          return { kind: 'native_skill', skill: this.skills.getNativeSkill(args.id) };
        }
      },
      {
        name: 'create_project',
        scope: 'projects:write',
        description: 'Create a structured MotionFoundry creative project with isolated folders for sources, designs, scripts, storyboards, timelines, renders, and exports.',
        inputSchema: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            aspectRatio: { type: 'string', default: '9:16' },
            resolution: { type: 'string', default: '1080x1920' },
            fps: { type: 'number', default: 30 },
            notes: { type: 'string' },
            importMediaPaths: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional workspace-relative media paths to bind into project source_media immediately.'
            }
          }
        },
        handler: async (args, ctx) => {
          const proj = this.projects.createProject({
            ...args,
            actor: ctx.actor
          });
          if (Array.isArray(args.importMediaPaths)) {
            for (const rel of args.importMediaPaths) {
              this.projects.registerExistingFile(proj.id, {
                relPath: rel,
                role: 'source_media',
                copyIntoProject: Boolean(args.copyIntoProject)
              });
            }
          }
          return this.projects.getProject(proj.id);
        }
      },
      {
        name: 'inspect_project',
        scope: 'projects:read',
        description: 'Inspect a project’s metadata, assets, editable vs. interchange vs. rendered deliverables, version snapshots, and recent jobs.',
        inputSchema: {
          type: 'object',
          required: ['projectId'],
          properties: { projectId: { type: 'string', description: 'Project ID or slug.' } }
        },
        handler: async (args) => {
          const project = this.projects.getProject(args.projectId);
          const jobs = this.jobs.listJobs({ projectId: project.id, limit: 20 });
          return { project, jobs };
        }
      },
      {
        name: 'list_project_assets',
        scope: 'projects:read',
        description: 'List assets inside a project, optionally filtered by role (source_media, design, storyboard, script, timeline, render, export_package).',
        inputSchema: {
          type: 'object',
          required: ['projectId'],
          properties: {
            projectId: { type: 'string' },
            role: { type: 'string' }
          }
        },
        handler: async (args) => ({
          assets: this.projects.listProjectAssets(args.projectId, args.role || null)
        })
      },
      {
        name: 'analyse_reference',
        scope: 'engines:execute',
        description: 'Run the Reverse Engineering Lab on a reference video or graphic image to produce a documented Editing Recipe or Design Specification.',
        inputSchema: {
          type: 'object',
          required: ['path'],
          properties: {
            projectId: { type: 'string' },
            path: { type: 'string', description: 'Workspace-relative path to reference video or image.' },
            kind: { type: 'string', enum: ['video', 'image'], default: 'video' },
            waitForCompletion: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) => {
          const op = args.kind === 'image' ? 'analyze_image' : 'analyze_video';
          const job = this.jobs.enqueue({
            projectId: args.projectId || null,
            engine: 'reverse_lab',
            operation: op,
            title: `Reverse Engineering Lab: ${args.path}`,
            input: args,
            requestedBy: ctx.actor
          });
          return args.waitForCompletion !== false ? this.jobs.waitForJob(job.id) : job;
        }
      },
      {
        name: 'create_video',
        scope: 'engines:execute',
        description: 'Produce an edited MP4 video + OpenTimelineIO (.otio) & MLT (.mlt) timelines using the MotionFoundry Video Engine.',
        inputSchema: {
          type: 'object',
          required: ['clips'],
          properties: {
            projectId: { type: 'string' },
            outputName: { type: 'string' },
            width: { type: 'integer', default: 1080 },
            height: { type: 'integer', default: 1920 },
            fps: { type: 'integer', default: 30 },
            style: { type: 'string', enum: ['dynamic_hook', 'editorial_showcase'], default: 'dynamic_hook' },
            brandName: { type: 'string' },
            accentColor: { type: 'string' },
            clips: { type: 'array', items: { type: 'object' } },
            waitForCompletion: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) => {
          const job = this.jobs.enqueue({
            projectId: args.projectId || null,
            engine: 'video',
            operation: 'compose_reel',
            title: `Compose Video: ${args.outputName || 'Studio Edit'}`,
            input: args,
            requestedBy: ctx.actor
          });
          return args.waitForCompletion !== false ? this.jobs.waitForJob(job.id, 300000) : job;
        }
      },
      {
        name: 'create_graphic',
        scope: 'engines:execute',
        description: 'Create an original graphic design and export an editable layered SVG source file + JSON spec + PNG, JPEG, and PDF renders.',
        inputSchema: {
          type: 'object',
          required: ['headline'],
          properties: {
            projectId: { type: 'string' },
            template: { type: 'string', enum: ['social_poster', 'logo_mark'], default: 'social_poster' },
            width: { type: 'integer', default: 1080 },
            height: { type: 'integer', default: 1350 },
            headline: { type: 'string' },
            subheadline: { type: 'string' },
            brandName: { type: 'string' },
            badgeText: { type: 'string' },
            backgroundColor: { type: 'string' },
            foregroundColor: { type: 'string' },
            accentColor: { type: 'string' },
            waitForCompletion: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) => {
          const job = this.jobs.enqueue({
            projectId: args.projectId || null,
            engine: 'design',
            operation: 'create_graphic',
            title: `Create Graphic: ${args.headline}`,
            input: args,
            requestedBy: ctx.actor
          });
          return args.waitForCompletion !== false ? this.jobs.waitForJob(job.id) : job;
        }
      },
      {
        name: 'create_animation',
        scope: 'engines:execute',
        description: 'Create a procedural 2D kinetic typography & motion graphics animation, render to MP4 with synchronized sound, and save editable motion JSON + Blender bpy 3D script.',
        inputSchema: {
          type: 'object',
          required: ['headline'],
          properties: {
            projectId: { type: 'string' },
            outputName: { type: 'string' },
            headline: { type: 'string' },
            subheadline: { type: 'string' },
            brandName: { type: 'string' },
            width: { type: 'integer', default: 1080 },
            height: { type: 'integer', default: 1080 },
            fps: { type: 'integer', default: 30 },
            durationSec: { type: 'number', default: 3.0 },
            accentColor: { type: 'string' },
            waitForCompletion: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) => {
          const job = this.jobs.enqueue({
            projectId: args.projectId || null,
            engine: 'animation',
            operation: 'render_kinetic_typography',
            title: `Create Animation: ${args.headline}`,
            input: args,
            requestedBy: ctx.actor
          });
          return args.waitForCompletion !== false ? this.jobs.waitForJob(job.id, 240000) : job;
        }
      },
      {
        name: 'execute_native_skill',
        scope: 'engines:execute',
        description:
          'Execute any verified MotionFoundry native skill (`mf-*`) by ID with JSON-Schema validation on the asynchronous Job Queue.',
        inputSchema: {
          type: 'object',
          required: ['skillId', 'input'],
          properties: {
            skillId: { type: 'string', description: 'Native skill ID (e.g. mf-silence-jumpcut-trimmer, mf-animated-gif-badge).' },
            input: { type: 'object', description: 'Input parameters matching the skill inputSchema.' },
            waitForCompletion: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) => {
          const job = this.skills.executeNativeSkill(args.skillId, args.input || {}, ctx.actor);
          return args.waitForCompletion !== false ? this.jobs.waitForJob(job.id, 300000) : job;
        }
      },
      {
        name: 'bind_project_asset',
        scope: 'projects:write',
        description:
          'Bind an existing workspace file or write a new editable Markdown/JSON/SVG artifact directly into a MotionFoundry project.',
        inputSchema: {
          type: 'object',
          required: ['projectId'],
          properties: {
            projectId: { type: 'string' },
            relPath: { type: 'string', description: 'Existing workspace-relative path (when registering an existing file).' },
            fileName: { type: 'string', description: 'Target filename inside the project role folder (when writing content).' },
            content: { type: 'string', description: 'UTF-8 content to write when creating a new project file.' },
            role: {
              type: 'string',
              enum: ['source_media', 'design', 'storyboard', 'script', 'timeline', 'render'],
              default: 'source_media'
            },
            copyIntoProject: { type: 'boolean', default: false }
          }
        },
        handler: async (args) => {
          if (args.content !== undefined) {
            return this.projects.writeProjectFile(args.projectId, {
              role: args.role || 'storyboard',
              fileName: args.fileName || 'artifact.md',
              content: args.content
            });
          }
          return this.projects.registerExistingFile(args.projectId, {
            relPath: args.relPath,
            role: args.role || 'source_media',
            copyIntoProject: Boolean(args.copyIntoProject)
          });
        }
      },
      {
        name: 'execute_workflow',
        scope: 'engines:execute',
        description: 'Execute a multi-step composable production workflow.',
        inputSchema: {
          type: 'object',
          required: ['workflow'],
          properties: {
            workflow: { type: 'string', description: 'Workflow ID or slug (e.g. brand-social-campaign-pack).' },
            params: { type: 'object' },
            waitForCompletion: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) => {
          const job = this.workflows.enqueueWorkflow(args.workflow, args.params || {}, ctx.actor);
          return args.waitForCompletion !== false ? this.jobs.waitForJob(job.id, 300000) : job;
        }
      },
      {
        name: 'get_job_status',
        scope: 'projects:read',
        description: 'Retrieve live status, progress percentage, event log, and result artifacts for a job.',
        inputSchema: {
          type: 'object',
          required: ['jobId'],
          properties: { jobId: { type: 'string' } }
        },
        handler: async (args) => this.jobs.getJob(args.jobId)
      },
      {
        name: 'review_output',
        scope: 'media:read',
        description: 'Inspect technical QC telemetry (MediaInfo streams, file size, editability classification, or SVG/text preview) of a generated output.',
        inputSchema: {
          type: 'object',
          required: ['path'],
          properties: { path: { type: 'string' } }
        },
        handler: async (args) => {
          const { absPath, normalizedRel } = this.storage.resolveSafePath(args.path);
          const stat = this.storage.statEntry(absPath);
          let mediaInfo = null;
          if (['video', 'audio', 'image'].includes(stat.kind)) {
            try {
              mediaInfo = await this.engines.mediaTools.inspectMediaInfo(normalizedRel);
            } catch {}
          }
          return { file: stat, mediaInfo };
        }
      },
      {
        name: 'export_project',
        scope: 'projects:write',
        description: 'Package a project’s assets, editable source files, timelines, renders, and metadata into a portable .mfpkg.tar.gz bundle.',
        inputSchema: {
          type: 'object',
          required: ['projectId'],
          properties: {
            projectId: { type: 'string' },
            includeLargeSources: { type: 'boolean', default: true }
          }
        },
        handler: async (args, ctx) =>
          this.exporter.exportProjectPackage(args.projectId, {
            includeLargeSources: args.includeLargeSources !== false,
            actor: ctx.actor
          })
      },
      {
        name: 'install_approved_dependency',
        scope: 'repos:manage',
        description:
          'Submit a repository/dependency for security approval (or install if an approved `approvalId` is provided). Never executes untrusted scripts automatically.',
        inputSchema: {
          type: 'object',
          required: ['ownerRepo'],
          properties: {
            ownerRepo: { type: 'string' },
            approvalId: { type: 'string', description: 'Provide an approved approvalId to complete installation; omit to create an approval gate request.' },
            localArchivePath: { type: 'string' },
            versionLabel: { type: 'string' }
          }
        },
        handler: async (args, ctx) => {
          if (!args.approvalId) {
            return this.repos.requestRepositoryInstall({
              ownerRepo: args.ownerRepo,
              requestedBy: ctx.actor
            });
          }
          return this.repos.installApprovedRepository(args.ownerRepo, {
            approvalId: args.approvalId,
            localArchivePath: args.localArchivePath || null,
            versionLabel: args.versionLabel || null,
            actor: ctx.actor
          });
        }
      }
    ];
  }

  getVisibleToolsForContext(authCtx) {
    const scopes = authCtx?.scopes || [];
    const isAdmin = scopes.includes('admin');
    return this.tools
      .filter((t) => isAdmin || scopes.includes(t.scope))
      .map((t) => ({
        name: t.name,
        description: t.description,
        inputSchema: t.inputSchema
      }));
  }

  async handleJsonRpc(payload, authCtx = { actor: 'mcp-stdio', scopes: ['admin'] }) {
    if (Array.isArray(payload)) {
      const results = [];
      for (const item of payload) {
        const r = await this._handleSingleRpc(item, authCtx);
        if (r !== null) results.push(r);
      }
      return results;
    }
    return this._handleSingleRpc(payload, authCtx);
  }

  async _handleSingleRpc(msg, authCtx) {
    if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id: msg?.id ?? null,
        error: { code: -32600, message: 'Invalid JSON-RPC 2.0 request.' }
      };
    }

    // Notifications (no id) do not return responses
    if (msg.id === undefined) {
      return null;
    }

    try {
      switch (msg.method) {
        case 'initialize':
          return {
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              protocolVersion: MCP_PROTOCOL_VERSION,
              capabilities: {
                tools: { listChanged: false },
                resources: { subscribe: false, listChanged: false }
              },
              serverInfo: {
                name: 'MotionFoundry Universal Creative MCP Server',
                version: '2.0.0'
              }
            }
          };

        case 'ping':
          return { jsonrpc: '2.0', id: msg.id, result: {} };

        case 'tools/list':
          return {
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              tools: this.getVisibleToolsForContext(authCtx)
            }
          };

        case 'resources/list': {
          const projs = this.projects.listProjects();
          return {
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              resources: projs.map((p) => ({
                uri: `motionfoundry://projects/${p.slug}`,
                name: p.name,
                description: p.description,
                mimeType: 'application/json'
              }))
            }
          };
        }

        case 'resources/read': {
          const uri = String(msg.params?.uri || '');
          const m = uri.match(/^motionfoundry:\/\/projects\/([A-Za-z0-9_.-]+)$/);
          if (!m) {
            throw new StorageError(`Unsupported MCP resource URI: ${uri}`, 404, 'RESOURCE_NOT_FOUND');
          }
          const proj = this.projects.getProject(m[1]);
          return {
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              contents: [
                {
                  uri,
                  mimeType: 'application/json',
                  text: JSON.stringify(proj, null, 2)
                }
              ]
            }
          };
        }

        case 'tools/call': {
          const toolName = msg.params?.name;
          const toolArgs = msg.params?.arguments || {};
          const toolDef = this.tools.find((t) => t.name === toolName);
          if (!toolDef) {
            return {
              jsonrpc: '2.0',
              id: msg.id,
              error: { code: -32601, message: `Unknown MCP tool: ${toolName}` }
            };
          }
          const scopes = authCtx?.scopes || [];
          if (!scopes.includes('admin') && !scopes.includes(toolDef.scope)) {
            return {
              jsonrpc: '2.0',
              id: msg.id,
              error: { code: -32001, message: `Permission denied: tool "${toolName}" requires scope "${toolDef.scope}".` }
            };
          }
          const data = await toolDef.handler(toolArgs, authCtx);
          this.auth.logAudit({
            actor: authCtx.actor || 'mcp-agent',
            scope: toolDef.scope,
            action: `mcp.tool.${toolName}`,
            target: toolArgs.projectId || toolArgs.path || toolArgs.ownerRepo || ''
          });
          return {
            jsonrpc: '2.0',
            id: msg.id,
            result: {
              content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
              structuredContent: data,
              isError: false
            }
          };
        }

        default:
          return {
            jsonrpc: '2.0',
            id: msg.id,
            error: { code: -32601, message: `Method not found: ${msg.method}` }
          };
      }
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id: msg.id,
        result: {
          content: [{ type: 'text', text: JSON.stringify({ error: err.message, code: err.code || 'TOOL_ERROR' }) }],
          isError: true
        }
      };
    }
  }
}

module.exports = { McpServer, MCP_PROTOCOL_VERSION };
