const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');
const { StorageError } = require('./storage');

function execFilePromise(cmd, args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(cmd, args, { maxBuffer: 20 * 1024 * 1024, timeout: 120000, ...opts }, (err, stdout, stderr) => {
      if (err) {
        return reject(new Error(stderr || stdout || err.message));
      }
      resolve({ stdout, stderr });
    });
  });
}

class MediaToolsService {
  constructor(config, storage) {
    this.config = config;
    this.storage = storage;
    this.venvPython = path.join(config.repoRoot, '.venv', 'bin', 'python');
    this.scriptPath = path.join(config.repoRoot, 'scripts', 'media_tools.py');
    this.ffprobePath = path.join(
      config.repoRoot,
      'node_modules',
      '@ffprobe-installer',
      'linux-x64',
      'ffprobe'
    );
  }

  getPythonExe() {
    if (fs.existsSync(this.venvPython)) return this.venvPython;
    return 'python3';
  }

  async getStatus() {
    let pyStatus = { python: null, tools: {} };
    if (fs.existsSync(this.scriptPath)) {
      try {
        const { stdout } = await execFilePromise(this.getPythonExe(), [this.scriptPath, 'status']);
        pyStatus = JSON.parse(stdout);
      } catch (err) {
        pyStatus = { error: err.message, tools: {} };
      }
    }

    const nodePackages = {};
    for (const pkg of ['gsap', 'hyperframes', 'remotion']) {
      try {
        const p = path.join(this.config.repoRoot, 'node_modules', pkg, 'package.json');
        if (fs.existsSync(p)) {
          const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
          nodePackages[pkg] = { installed: true, version: parsed.version };
        } else {
          nodePackages[pkg] = { installed: false };
        }
      } catch {
        nodePackages[pkg] = { installed: false };
      }
    }

    nodePackages.ffprobe = {
      installed: fs.existsSync(this.ffprobePath),
      binary: fs.existsSync(this.ffprobePath) ? this.ffprobePath : null
    };

    return {
      python: pyStatus.python,
      pythonTools: pyStatus.tools || {},
      nodePackages
    };
  }

  async inspectMediaInfo(relPath) {
    const { absPath } = this.storage.resolveSafePath(relPath);
    if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
      throw new StorageError('Target media file does not exist.', 404, 'NOT_FOUND');
    }
    try {
      const { stdout } = await execFilePromise(this.getPythonExe(), [this.scriptPath, 'mediainfo', absPath]);
      return JSON.parse(stdout);
    } catch (err) {
      throw new StorageError(`MediaInfo analysis failed: ${err.message}`, 500, 'MEDIAINFO_ERROR');
    }
  }

  async detectVideoScenes(relPath, { exportOtio = true } = {}) {
    const { absPath } = this.storage.resolveSafePath(relPath);
    if (!fs.existsSync(absPath) || fs.statSync(absPath).isDirectory()) {
      throw new StorageError('Target video file does not exist.', 404, 'NOT_FOUND');
    }

    let otioAbs = null;
    let otioRel = null;
    if (exportOtio) {
      const base = path.basename(absPath, path.extname(absPath));
      const outDir = path.join(this.config.paths.projects, 'otio-timelines');
      fs.mkdirSync(outDir, { recursive: true });
      otioAbs = path.join(outDir, `${base}-cuts.otio`);
      otioRel = this.storage.toRelPath(otioAbs);
    }

    try {
      const args = [this.scriptPath, 'scenes', absPath];
      if (otioAbs) args.push(otioAbs);
      const { stdout } = await execFilePromise(this.getPythonExe(), args);
      const result = JSON.parse(stdout);
      if (result.error) {
        throw new Error(result.error);
      }
      return {
        ...result,
        otioRelPath: otioRel
      };
    } catch (err) {
      throw new StorageError(`PySceneDetect / OpenTimelineIO failed: ${err.message}`, 500, 'SCENEDETECT_ERROR');
    }
  }
}

module.exports = { MediaToolsService };
