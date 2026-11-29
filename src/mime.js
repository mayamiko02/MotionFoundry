const path = require('path');

const MIME_MAP = {
  // Video
  '.mp4': { mime: 'video/mp4', kind: 'video', previewable: true },
  '.webm': { mime: 'video/webm', kind: 'video', previewable: true },
  '.mov': { mime: 'video/quicktime', kind: 'video', previewable: true },
  '.m4v': { mime: 'video/x-m4v', kind: 'video', previewable: true },
  '.ogv': { mime: 'video/ogg', kind: 'video', previewable: true },
  '.mkv': { mime: 'video/x-matroska', kind: 'video', previewable: false },
  '.avi': { mime: 'video/x-msvideo', kind: 'video', previewable: false },

  // Audio
  '.mp3': { mime: 'audio/mpeg', kind: 'audio', previewable: true },
  '.wav': { mime: 'audio/wav', kind: 'audio', previewable: true },
  '.ogg': { mime: 'audio/ogg', kind: 'audio', previewable: true },
  '.flac': { mime: 'audio/flac', kind: 'audio', previewable: true },
  '.m4a': { mime: 'audio/mp4', kind: 'audio', previewable: true },
  '.aac': { mime: 'audio/aac', kind: 'audio', previewable: true },
  '.opus': { mime: 'audio/opus', kind: 'audio', previewable: true },

  // Images
  '.png': { mime: 'image/png', kind: 'image', previewable: true },
  '.jpg': { mime: 'image/jpeg', kind: 'image', previewable: true },
  '.jpeg': { mime: 'image/jpeg', kind: 'image', previewable: true },
  '.gif': { mime: 'image/gif', kind: 'image', previewable: true },
  '.webp': { mime: 'image/webp', kind: 'image', previewable: true },
  '.svg': { mime: 'image/svg+xml', kind: 'image', previewable: true },
  '.avif': { mime: 'image/avif', kind: 'image', previewable: true },
  '.bmp': { mime: 'image/bmp', kind: 'image', previewable: true },
  '.ico': { mime: 'image/x-icon', kind: 'image', previewable: true },

  // Documents & Code
  '.pdf': { mime: 'application/pdf', kind: 'pdf', previewable: true },
  '.md': { mime: 'text/markdown; charset=utf-8', kind: 'text', previewable: true },
  '.txt': { mime: 'text/plain; charset=utf-8', kind: 'text', previewable: true },
  '.json': { mime: 'application/json; charset=utf-8', kind: 'code', previewable: true },
  '.yaml': { mime: 'text/yaml; charset=utf-8', kind: 'code', previewable: true },
  '.yml': { mime: 'text/yaml; charset=utf-8', kind: 'code', previewable: true },
  '.toml': { mime: 'text/plain; charset=utf-8', kind: 'code', previewable: true },
  '.csv': { mime: 'text/csv; charset=utf-8', kind: 'text', previewable: true },
  '.xml': { mime: 'application/xml; charset=utf-8', kind: 'code', previewable: true },
  '.js': { mime: 'text/javascript; charset=utf-8', kind: 'code', previewable: true },
  '.mjs': { mime: 'text/javascript; charset=utf-8', kind: 'code', previewable: true },
  '.ts': { mime: 'text/plain; charset=utf-8', kind: 'code', previewable: true },
  '.tsx': { mime: 'text/plain; charset=utf-8', kind: 'code', previewable: true },
  '.jsx': { mime: 'text/plain; charset=utf-8', kind: 'code', previewable: true },
  '.py': { mime: 'text/x-python; charset=utf-8', kind: 'code', previewable: true },
  '.sh': { mime: 'text/x-shellscript; charset=utf-8', kind: 'code', previewable: true },
  '.css': { mime: 'text/css; charset=utf-8', kind: 'code', previewable: true },
  '.html': { mime: 'text/html; charset=utf-8', kind: 'code', previewable: true },
  '.glsl': { mime: 'text/plain; charset=utf-8', kind: 'code', previewable: true },
  '.srt': { mime: 'text/plain; charset=utf-8', kind: 'text', previewable: true },
  '.vtt': { mime: 'text/vtt; charset=utf-8', kind: 'text', previewable: true },

  // Archives
  '.zip': { mime: 'application/zip', kind: 'archive', previewable: false },
  '.tar': { mime: 'application/x-tar', kind: 'archive', previewable: false },
  '.gz': { mime: 'application/gzip', kind: 'archive', previewable: false },
  '.tgz': { mime: 'application/gzip', kind: 'archive', previewable: false },
  '.7z': { mime: 'application/x-7z-compressed', kind: 'archive', previewable: false },
  '.rar': { mime: 'application/vnd.rar', kind: 'archive', previewable: false },

  // Creative / Project files
  '.aep': { mime: 'application/octet-stream', kind: 'project', previewable: false },
  '.prproj': { mime: 'application/octet-stream', kind: 'project', previewable: false },
  '.blend': { mime: 'application/octet-stream', kind: 'project', previewable: false },
  '.psd': { mime: 'image/vnd.adobe.photoshop', kind: 'project', previewable: false },
  '.ai': { mime: 'application/postscript', kind: 'project', previewable: false },
  '.fig': { mime: 'application/octet-stream', kind: 'project', previewable: false },
  '.fbx': { mime: 'application/octet-stream', kind: 'asset', previewable: false },
  '.glb': { mime: 'model/gltf-binary', kind: 'asset', previewable: false },
  '.gltf': { mime: 'model/gltf+json', kind: 'code', previewable: true },
  '.obj': { mime: 'text/plain; charset=utf-8', kind: 'text', previewable: true },
  '.lottie': { mime: 'application/zip', kind: 'asset', previewable: false },
  '.otio': { mime: 'application/json; charset=utf-8', kind: 'code', previewable: true },
  '.kdenlive': { mime: 'application/xml; charset=utf-8', kind: 'project', previewable: true },
  '.mlt': { mime: 'application/xml; charset=utf-8', kind: 'project', previewable: true },
  '.xcf': { mime: 'image/x-xcf', kind: 'project', previewable: false },
  '.graphite': { mime: 'application/json; charset=utf-8', kind: 'project', previewable: true },
  '.penpot': { mime: 'application/zip', kind: 'project', previewable: false }
};

const TEXT_FILENAMES = new Set([
  'readme',
  'license',
  'licence',
  'copying',
  'makefile',
  'dockerfile',
  '.gitignore',
  '.env.example',
  'requirements.txt',
  'pyproject.toml',
  'skill.md'
]);

function getFileTypeInfo(filename) {
  const lower = String(filename || '').toLowerCase();
  const ext = path.extname(lower);
  if (MIME_MAP[ext]) {
    return { ext, ...MIME_MAP[ext] };
  }
  if (TEXT_FILENAMES.has(lower)) {
    return { ext, mime: 'text/plain; charset=utf-8', kind: 'text', previewable: true };
  }
  return {
    ext,
    mime: 'application/octet-stream',
    kind: 'file',
    previewable: false
  };
}

module.exports = { getFileTypeInfo };
