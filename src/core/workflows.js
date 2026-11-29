const crypto = require('crypto');
const { StorageError } = require('../storage');

function resolveTemplateValue(val, context) {
  if (typeof val === 'string') {
    // Replace exact `{{steps.0.outputRelPath}}` or `{{input.projectId}}`
    const exact = val.match(/^\{\{([A-Za-z0-9_.-]+)\}\}$/);
    if (exact) {
      return getByPath(context, exact[1]);
    }
    return val.replace(/\{\{([A-Za-z0-9_.-]+)\}\}/g, (_, p) => {
      const v = getByPath(context, p);
      return v === undefined || v === null ? '' : String(v);
    });
  }
  if (Array.isArray(val)) {
    return val.map((item) => resolveTemplateValue(item, context));
  }
  if (val && typeof val === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = resolveTemplateValue(v, context);
    }
    return out;
  }
  return val;
}

function getByPath(obj, dotPath) {
  return String(dotPath)
    .split('.')
    .reduce((acc, key) => (acc !== undefined && acc !== null ? acc[key] : undefined), obj);
}

class WorkflowService {
  constructor(coreDb, jobQueue, authService) {
    this.db = coreDb.db;
    this.jobs = jobQueue;
    this.auth = authService;
    this.seedBuiltInWorkflows();

    // Register workflow execution on the Job Queue itself so workflows run asynchronously & recoverably
    this.jobs.registerHandler('workflow', 'execute', async (job, { reportProgress }) => {
      return this._runWorkflowJob(job, reportProgress);
    });
  }

  seedBuiltInWorkflows() {
    const builtIns = [
      {
        slug: 'reference-to-reel-production',
        name: 'Reference Video Analysis → Social Reel Production',
        description:
          'Inspects a reference video in the Reverse Engineering Lab to extract pacing & color recipe, then renders a finished 9:16 vertical reel with mastered audio and an OpenTimelineIO timeline.',
        version: '1.0.0',
        steps: [
          {
            id: 'analyze_ref',
            engine: 'reverse_lab',
            operation: 'analyze_video',
            input: {
              projectId: '{{input.projectId}}',
              path: '{{input.referenceVideoPath}}'
            }
          },
          {
            id: 'compose_reel',
            engine: 'video',
            operation: 'compose_reel',
            input: {
              projectId: '{{input.projectId}}',
              clips: '{{input.clips}}',
              style: '{{input.style}}',
              brandName: '{{input.brandName}}',
              outputName: '{{input.outputName}}'
            }
          }
        ]
      },
      {
        slug: 'brand-social-campaign-pack',
        name: 'Brand Graphic Card + Animated Promo + Project Package',
        description:
          'Generates an editable SVG + PNG social design card, renders a kinetic typography promo animation, and packages the complete project archive.',
        version: '1.0.0',
        steps: [
          {
            id: 'design_card',
            engine: 'design',
            operation: 'create_graphic',
            input: {
              projectId: '{{input.projectId}}',
              template: 'social_poster',
              headline: '{{input.headline}}',
              subheadline: '{{input.subheadline}}',
              brandName: '{{input.brandName}}',
              accentColor: '{{input.accentColor}}'
            }
          },
          {
            id: 'kinetic_anim',
            engine: 'animation',
            operation: 'render_kinetic_typography',
            input: {
              projectId: '{{input.projectId}}',
              headline: '{{input.headline}}',
              subheadline: '{{input.subheadline}}',
              brandName: '{{input.brandName}}',
              accentColor: '{{input.accentColor}}',
              durationSec: 4
            }
          },
          {
            id: 'export_pkg',
            engine: 'exporter',
            operation: 'package_project',
            input: {
              projectId: '{{input.projectId}}'
            }
          }
        ]
      }
    ];

    const now = new Date().toISOString();
    for (const wf of builtIns) {
      const existing = this.db.prepare(`SELECT id FROM workflows WHERE slug = ?`).get(wf.slug);
      if (!existing) {
        const id = `wf_${crypto.randomBytes(6).toString('hex')}`;
        this.db
          .prepare(
            `INSERT INTO workflows (id, slug, name, description, steps_json, version, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(id, wf.slug, wf.name, wf.description, JSON.stringify(wf.steps), wf.version, now, now);
      }
    }
  }

  listWorkflows() {
    return this.db
      .prepare(`SELECT * FROM workflows ORDER BY name ASC`)
      .all()
      .map((r) => ({
        id: r.id,
        slug: r.slug,
        name: r.name,
        description: r.description,
        steps: JSON.parse(r.steps_json || '[]'),
        version: r.version,
        createdAt: r.created_at,
        updatedAt: r.updated_at
      }));
  }

  getWorkflow(idOrSlug) {
    const r = this.db
      .prepare(`SELECT * FROM workflows WHERE id = ? OR slug = ?`)
      .get(String(idOrSlug), String(idOrSlug));
    if (!r) throw new StorageError(`Workflow "${idOrSlug}" not found.`, 404, 'WORKFLOW_NOT_FOUND');
    return {
      id: r.id,
      slug: r.slug,
      name: r.name,
      description: r.description,
      steps: JSON.parse(r.steps_json || '[]'),
      version: r.version,
      createdAt: r.created_at,
      updatedAt: r.updated_at
    };
  }

  createWorkflow({ name, slug, description = '', steps = [], version = '1.0.0' }) {
    if (!name || !Array.isArray(steps) || steps.length === 0) {
      throw new StorageError('Workflow requires a name and at least one step.', 400, 'INVALID_WORKFLOW');
    }
    const cleanSlug =
      slug ||
      String(name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
    const id = `wf_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    this.db
      .prepare(
        `INSERT INTO workflows (id, slug, name, description, steps_json, version, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(id, cleanSlug, name, description, JSON.stringify(steps), version, now, now);
    return this.getWorkflow(id);
  }

  enqueueWorkflow(workflowIdOrSlug, input = {}, requestedBy = 'local-studio') {
    const wf = this.getWorkflow(workflowIdOrSlug);
    return this.jobs.enqueue({
      projectId: input.projectId || null,
      type: 'workflow',
      engine: 'workflow',
      operation: 'execute',
      title: `Workflow: ${wf.name}`,
      input: {
        workflowId: wf.id,
        workflowSlug: wf.slug,
        params: input
      },
      requestedBy
    });
  }

  async _runWorkflowJob(job, reportProgress) {
    const wf = this.getWorkflow(job.input.workflowId || job.input.workflowSlug);
    const context = {
      input: job.input.params || {},
      steps: {}
    };

    const stepResults = [];
    for (let i = 0; i < wf.steps.length; i++) {
      const step = wf.steps[i];
      const stepId = step.id || `step_${i}`;
      const pct = Math.round(((i + 0.1) / wf.steps.length) * 90) + 5;
      reportProgress(pct, `Running step ${i + 1}/${wf.steps.length}: ${step.engine}.${step.operation}`);

      const resolvedInput = resolveTemplateValue(step.input || {}, context);
      const childJob = this.jobs.enqueue({
        projectId: resolvedInput.projectId || job.projectId || null,
        type: 'workflow_step',
        engine: step.engine,
        operation: step.operation,
        title: `[${wf.slug}] ${stepId} (${step.engine}.${step.operation})`,
        input: resolvedInput,
        requestedBy: job.requestedBy
      });

      const finishedChild = await this.jobs.waitForJob(childJob.id, 300000);
      context.steps[stepId] = finishedChild.result || {};
      context.steps[String(i)] = finishedChild.result || {};
      stepResults.push({
        stepId,
        jobId: finishedChild.id,
        engine: step.engine,
        operation: step.operation,
        result: finishedChild.result
      });
    }

    return {
      workflowId: wf.id,
      workflowSlug: wf.slug,
      stepCount: stepResults.length,
      steps: stepResults
    };
  }
}

module.exports = { WorkflowService };
