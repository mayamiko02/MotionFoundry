const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { StorageError } = require('../storage');

class ProjectExporterService {
  constructor(config, storage, projectService, jobQueue, authService) {
    this.config = config;
    this.storage = storage;
    this.projects = projectService;
    this.jobs = jobQueue;
    this.auth = authService;

    this.jobs.registerHandler('exporter', 'package_project', async (job, { reportProgress }) => {
      const projId = job.input?.projectId || job.projectId;
      if (!projId) {
        throw new StorageError('projectId is required for exporter.package_project.', 400, 'MISSING_PROJECT_ID');
      }
      return this.exportProjectPackage(projId, {
        includeLargeSources: job.input?.includeLargeSources !== false,
        reportProgress,
        actor: job.requestedBy
      });
    });
  }

  exportProjectPackage(
    projectIdOrSlug,
    { includeLargeSources = true, maxSourceFileBytes = 150 * 1024 * 1024, reportProgress = null, actor = 'local-studio' } = {}
  ) {
    const proj = this.projects.getProject(projectIdOrSlug);
    const exportDir = path.join(this.config.paths.storageRoot, proj.rootRelPath, 'exports');
    fs.mkdirSync(exportDir, { recursive: true });

    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const archiveName = `${proj.slug}-package-${stamp}.mfpkg.tar.gz`;
    const archiveAbs = path.join(exportDir, archiveName);

    const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-export-'));
    const bundleDir = path.join(stageRoot, proj.slug);
    fs.mkdirSync(bundleDir, { recursive: true });

    try {
      if (reportProgress) reportProgress(20, `Staging assets & editable source files for ${proj.name}...`);

      const includedFiles = [];
      const referencedExternalFiles = [];

      for (const asset of proj.assets) {
        if (asset.role === 'export_package') continue;
        try {
          const { absPath } = this.storage.resolveSafePath(asset.relPath);
          if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) continue;
          const sz = fs.statSync(absPath).size;

          if (asset.role === 'source_media' && (!includeLargeSources || sz > maxSourceFileBytes)) {
            referencedExternalFiles.push({
              name: asset.name,
              role: asset.role,
              originalRelPath: asset.relPath,
              sizeBytes: sz,
              reason: 'Referenced externally (exceeds bundle threshold or excluded by flag)'
            });
            continue;
          }

          const relInsideBundle = path.join(asset.role, asset.name);
          const dst = path.join(bundleDir, relInsideBundle);
          fs.mkdirSync(path.dirname(dst), { recursive: true });
          fs.copyFileSync(absPath, dst);
          includedFiles.push({
            id: asset.id,
            name: asset.name,
            role: asset.role,
            editableType: asset.editableType,
            bundlePath: relInsideBundle,
            sizeBytes: sz
          });
        } catch {
          // Skip missing file gracefully
        }
      }

      const editabilitySummary = {
        native_editable: 0,
        interchange: 0,
        rendered_output: 0,
        source_raw: 0,
        binary: 0
      };
      for (const f of includedFiles) {
        editabilitySummary[f.editableType] = (editabilitySummary[f.editableType] || 0) + 1;
      }

      const manifest = {
        format: 'MotionFoundry-Project-Package',
        formatVersion: '1.0.0',
        exportedAt: new Date().toISOString(),
        project: {
          id: proj.id,
          slug: proj.slug,
          name: proj.name,
          description: proj.description,
          aspectRatio: proj.aspectRatio,
          resolution: proj.resolution,
          fps: proj.fps,
          notes: proj.notes
        },
        editabilitySummary,
        compatibilityNotes: {
          native_editable: 'Directly editable source files (.svg, .design.json, .motion.json, .blender.py, .md).',
          interchange: 'Open editorial interchange (.otio for OpenTimelineIO / Resolve / Kdenlive; .mlt for Shotcut / Kdenlive).',
          rendered_output: 'Final encoded distribution masters (.mp4, .mov, .wav, .mp3, .png, .jpg, .pdf).'
        },
        includedFiles,
        referencedExternalFiles,
        versions: proj.versions
      };

      fs.writeFileSync(path.join(bundleDir, 'manifest.mfpkg.json'), JSON.stringify(manifest, null, 2), 'utf8');

      if (reportProgress) reportProgress(75, 'Compressing portable .mfpkg.tar.gz archive...');
      execFileSync('tar', ['-czf', archiveAbs, '-C', stageRoot, proj.slug]);

      const archiveRel = this.storage.toRelPath(archiveAbs);
      const stat = fs.statSync(archiveAbs);

      this.projects.registerExistingFile(proj.id, {
        relPath: archiveRel,
        role: 'export_package',
        editableType: 'binary',
        metadata: {
          includedCount: includedFiles.length,
          referencedCount: referencedExternalFiles.length
        }
      });

      if (this.auth) {
        this.auth.logAudit({
          actor,
          scope: 'projects:write',
          action: 'project.export_package',
          target: proj.id,
          details: { archiveRel, sizeBytes: stat.size, includedCount: includedFiles.length }
        });
      }

      return {
        projectId: proj.id,
        packageRelPath: archiveRel,
        packagePath: archiveRel,
        packageName: archiveName,
        sizeBytes: stat.size,
        includedCount: includedFiles.length,
        referencedCount: referencedExternalFiles.length,
        manifest
      };
    } finally {
      fs.rmSync(stageRoot, { recursive: true, force: true });
    }
  }
}

module.exports = { ProjectExporterService };
