const path = require('path');
const { createConfig } = require('../config');
const { StorageService } = require('../storage');
const { SkillsService } = require('../skills');
const { BackupService } = require('../backup');
const { MediaToolsService } = require('../media-tools');
const { seedInitialWorkspace } = require('../seed');
const { CoreDatabase } = require('./db');
const { AuthAndAuditService } = require('./auth');
const { ProjectService } = require('./projects');
const { JobQueueService } = require('./jobs');
const { WorkflowService } = require('./workflows');
const { ProjectExporterService } = require('./exporter');
const { CreativeEngineRegistry } = require('../engines/registry');
const { NativeSkillRegistry } = require('../skills/native-registry');
const { RepositoryManagerService } = require('../repos/repo-manager');
const { McpServer } = require('../mcp/mcp-server');

function buildAgentAdapterConfigs(config) {
  const repoRoot = config.repoRoot;
  const stdioBin = path.join(repoRoot, 'bin', 'mf-mcp.js');
  const httpUrl = `http://127.0.0.1:${config.port}/mcp`;

  return {
    opencode: {
      agent: 'OpenCode',
      configFile: 'opencode.json',
      transports: ['stdio', 'streamable-http'],
      stdioConfig: {
        $schema: 'https://opencode.ai/config.json',
        mcp: {
          motionfoundry: {
            type: 'local',
            command: ['node', stdioBin],
            environment: {
              MF_AGENT_NAME: 'opencode',
              MF_MCP_SCOPES:
                'capabilities:read,projects:read,projects:write,media:read,media:write,engines:execute,skills:read,repos:manage'
            },
            enabled: true
          }
        }
      },
      remoteHttpConfig: {
        mcp: {
          motionfoundry_http: {
            type: 'remote',
            url: httpUrl,
            headers: {
              Authorization: 'Bearer <MF_API_TOKEN>'
            }
          }
        }
      }
    },
    claude_code: {
      agent: 'Claude Code',
      configFile: '.mcp.json',
      cliInstallCommand: `claude mcp add motionfoundry -- node ${stdioBin}`,
      httpInstallCommand: `claude mcp add --transport http motionfoundry ${httpUrl} --header "Authorization: Bearer <MF_API_TOKEN>"`,
      mcpJson: {
        mcpServers: {
          motionfoundry: {
            command: 'node',
            args: [stdioBin],
            env: {
              MF_AGENT_NAME: 'claude-code',
              MF_MCP_SCOPES:
                'capabilities:read,projects:read,projects:write,media:read,media:write,engines:execute,skills:read,repos:manage'
            }
          }
        }
      }
    },
    google_antigravity: {
      agent: 'Google Antigravity',
      configFile: 'antigravity.mcp.json',
      transports: ['stdio', 'streamable-http'],
      mcpConfig: {
        mcpServers: {
          motionfoundry: {
            command: 'node',
            args: [stdioBin],
            env: {
              MF_AGENT_NAME: 'google-antigravity',
              MF_MCP_SCOPES:
                'capabilities:read,projects:read,projects:write,media:read,media:write,engines:execute,skills:read,repos:manage'
            }
          },
          motionfoundry_streamable_http: {
            serverUrl: httpUrl,
            headers: {
              Authorization: 'Bearer <MF_API_TOKEN>'
            }
          }
        }
      }
    },
    arena_agent_mode: {
      agent: 'Arena Agent Mode',
      supportedMechanisms: [
        'Direct CLI invocation (`node bin/mf.js ...`) inside workspace bash tool',
        'Local Streamable HTTP MCP (`POST http://127.0.0.1:3000/mcp`)',
        'REST + OpenAPI 3.1 (`http://127.0.0.1:3000/api/openapi.json`)',
        'Live Preview iframe on port 3000 (`0.0.0.0:3000`)'
      ],
      exampleCliCommands: [
        'node bin/mf.js capabilities',
        'node bin/mf.js projects list',
        'node bin/mf.js analyze videos/uploads/DSC_4255.MOV'
      ]
    }
  };
}

function createPlatformServices(configOverrides = {}) {
  const config = createConfig(configOverrides);
  const storage = new StorageService(config);
  storage.ensureStructure();

  const skillsService = new SkillsService(config, storage);
  const backupService = new BackupService(config);
  const mediaToolsService = new MediaToolsService(config, storage);

  if (configOverrides.seed !== false) {
    seedInitialWorkspace(config, storage, skillsService);
  }

  const dbPath = path.join(config.paths.meta, 'motionfoundry.sqlite');
  const coreDb = new CoreDatabase(dbPath);
  const authService = new AuthAndAuditService(coreDb, config);
  const projectService = new ProjectService(coreDb, config, storage, authService);
  const jobQueue = new JobQueueService(coreDb, authService, {
    concurrency: configOverrides.jobConcurrency || 2,
    autoRecover: false
  });
  const engineRegistry = new CreativeEngineRegistry(
    config,
    storage,
    projectService,
    jobQueue,
    mediaToolsService
  );
  const exporterService = new ProjectExporterService(
    config,
    storage,
    projectService,
    jobQueue,
    authService
  );
  const workflowService = new WorkflowService(coreDb, jobQueue, authService);
  const nativeSkills = new NativeSkillRegistry(coreDb, config, skillsService, jobQueue);

  if (configOverrides.autoRecoverJobs !== false) {
    jobQueue.recoverInterruptedJobs();
  }
  const repoManager = new RepositoryManagerService(
    coreDb,
    config,
    storage,
    authService,
    skillsService
  );

  const mcpServer = new McpServer({
    engineRegistry,
    nativeSkills,
    projectService,
    jobQueue,
    workflowService,
    exporterService,
    repoManager,
    authService,
    storage
  });

  const adapterConfigs = buildAgentAdapterConfigs(config);

  return {
    config,
    storage,
    skillsService,
    backupService,
    mediaToolsService,
    coreDb,
    authService,
    projectService,
    jobQueue,
    engineRegistry,
    exporterService,
    workflowService,
    nativeSkills,
    repoManager,
    mcpServer,
    adapterConfigs,
    shutdown() {
      jobQueue.shutdown();
      coreDb.close();
    }
  };
}

module.exports = { createPlatformServices, buildAgentAdapterConfigs };
