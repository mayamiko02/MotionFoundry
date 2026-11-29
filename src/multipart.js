const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { StorageError, sanitizeSegment } = require('./storage');

/**
 * Streaming multipart/form-data parser with strict size enforcement.
 * Writes files directly to `tempDir` first, then moves them atomically into target storage.
 */
function parseMultipartUpload(req, { tempDir, maxBytes }) {
  return new Promise((resolve, reject) => {
    const contentType = req.headers['content-type'] || '';
    const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
    if (!match) {
      return reject(new StorageError('Missing multipart/form-data boundary.', 400, 'INVALID_MULTIPART'));
    }

    const contentLength = Number(req.headers['content-length'] || 0);
    if (contentLength && contentLength > maxBytes) {
      return reject(
        new StorageError(
          `Upload exceeds configured limit of ${formatBytes(maxBytes)}.`,
          413,
          'PAYLOAD_TOO_LARGE'
        )
      );
    }

    const boundaryStr = match[1] || match[2];
    const dashBoundary = Buffer.from(`--${boundaryStr}`);
    const crlfBoundary = Buffer.from(`\r\n--${boundaryStr}`);
    const headerEndMarker = Buffer.from('\r\n\r\n');

    const fields = {};
    const tempFiles = [];
    const openStreams = [];

    let totalReceived = 0;
    let buffer = Buffer.alloc(0);
    let state = 'PREAMBLE'; // PREAMBLE | HEADERS | BODY | DONE
    let currentPart = null;
    let aborted = false;

    const cleanupTemp = () => {
      for (const s of openStreams) {
        try {
          s.destroy();
        } catch {}
      }
      for (const tf of tempFiles) {
        try {
          if (fs.existsSync(tf.tempPath)) fs.unlinkSync(tf.tempPath);
        } catch {}
      }
    };

    const fail = (err) => {
      if (aborted) return;
      aborted = true;
      cleanupTemp();
      req.resume(); // drain socket cleanly so HTTP 413/400 reaches client
      reject(err);
    };

    const closeCurrentPart = () => {
      if (!currentPart) return;
      if (currentPart.isFile) {
        currentPart.stream.end();
        tempFiles.push({
          fieldName: currentPart.name,
          originalName: currentPart.filename,
          mimeType: currentPart.contentType,
          tempPath: currentPart.tempPath,
          size: currentPart.bytesWritten,
          streamPromise: currentPart.streamPromise
        });
      } else {
        const val = Buffer.concat(currentPart.chunks).toString('utf8');
        fields[currentPart.name] = val;
      }
      currentPart = null;
    };

    const parsePartHeaders = (rawHeaderStr) => {
      const lines = rawHeaderStr.split('\r\n');
      let disposition = '';
      let partContentType = 'application/octet-stream';
      for (const line of lines) {
        const idx = line.indexOf(':');
        if (idx === -1) continue;
        const key = line.slice(0, idx).trim().toLowerCase();
        const val = line.slice(idx + 1).trim();
        if (key === 'content-disposition') disposition = val;
        if (key === 'content-type') partContentType = val;
      }

      const nameMatch = disposition.match(/\bname="([^"]*)"/i);
      const fileMatch = disposition.match(/\bfilename="([^"]*)"/i);
      const name = nameMatch ? nameMatch[1] : 'file';
      const filename = fileMatch ? decodeFilename(fileMatch[1]) : null;

      if (filename !== null && filename !== '') {
        let cleanName;
        try {
          cleanName = sanitizeSegment(path.basename(filename));
        } catch (err) {
          throw err;
        }
        const tempName = `upload-${Date.now()}-${crypto.randomBytes(6).toString('hex')}.part`;
        const tempPath = path.join(tempDir, tempName);
        const stream = fs.createWriteStream(tempPath);
        openStreams.push(stream);
        const streamPromise = new Promise((res, rej) => {
          stream.on('finish', res);
          stream.on('error', rej);
        });
        return {
          isFile: true,
          name,
          filename: cleanName,
          contentType: partContentType,
          tempPath,
          stream,
          streamPromise,
          bytesWritten: 0
        };
      }

      return {
        isFile: false,
        name,
        chunks: []
      };
    };

    const writeToCurrentPart = (slice) => {
      if (!currentPart || slice.length === 0) return;
      if (currentPart.isFile) {
        currentPart.bytesWritten += slice.length;
        currentPart.stream.write(slice);
      } else {
        currentPart.chunks.push(slice);
      }
    };

    const processBuffer = () => {
      while (!aborted && state !== 'DONE') {
        if (state === 'PREAMBLE') {
          const idx = buffer.indexOf(dashBoundary);
          if (idx === -1) {
            if (buffer.length > dashBoundary.length + 4) {
              buffer = buffer.subarray(buffer.length - dashBoundary.length);
            }
            return;
          }
          const after = idx + dashBoundary.length;
          if (buffer.length < after + 2) return;
          const nextTwo = buffer.subarray(after, after + 2).toString('ascii');
          if (nextTwo === '--') {
            state = 'DONE';
            return;
          }
          if (nextTwo === '\r\n') {
            buffer = buffer.subarray(after + 2);
            state = 'HEADERS';
          } else {
            return fail(new StorageError('Malformed multipart preamble.', 400, 'INVALID_MULTIPART'));
          }
        } else if (state === 'HEADERS') {
          const hEnd = buffer.indexOf(headerEndMarker);
          if (hEnd === -1) {
            if (buffer.length > 32 * 1024) {
              return fail(new StorageError('Multipart headers too large.', 400, 'HEADERS_TOO_LARGE'));
            }
            return;
          }
          const headerText = buffer.subarray(0, hEnd).toString('utf8');
          buffer = buffer.subarray(hEnd + 4);
          try {
            currentPart = parsePartHeaders(headerText);
          } catch (err) {
            return fail(err);
          }
          state = 'BODY';
        } else if (state === 'BODY') {
          const bIdx = buffer.indexOf(crlfBoundary);
          if (bIdx === -1) {
            // Keep tail large enough so a boundary split across chunks is preserved
            const safeFlushLen = buffer.length - (crlfBoundary.length + 4);
            if (safeFlushLen > 0) {
              writeToCurrentPart(buffer.subarray(0, safeFlushLen));
              buffer = buffer.subarray(safeFlushLen);
            }
            return;
          }
          const afterBoundary = bIdx + crlfBoundary.length;
          if (buffer.length < afterBoundary + 2) {
            // Wait for the 2 bytes after boundary (\r\n or --)
            return;
          }
          // Flush body up to boundary
          writeToCurrentPart(buffer.subarray(0, bIdx));
          closeCurrentPart();

          const suffix = buffer.subarray(afterBoundary, afterBoundary + 2).toString('ascii');
          if (suffix === '--') {
            buffer = buffer.subarray(afterBoundary + 2);
            state = 'DONE';
            return;
          }
          if (suffix === '\r\n') {
            buffer = buffer.subarray(afterBoundary + 2);
            state = 'HEADERS';
          } else {
            return fail(new StorageError('Malformed multipart boundary delimiter.', 400, 'INVALID_MULTIPART'));
          }
        }
      }
    };

    req.on('data', (chunk) => {
      if (aborted) return;
      totalReceived += chunk.length;
      if (totalReceived > maxBytes) {
        return fail(
          new StorageError(
            `Upload exceeds configured limit of ${formatBytes(maxBytes)}.`,
            413,
            'PAYLOAD_TOO_LARGE'
          )
        );
      }
      buffer = buffer.length === 0 ? chunk : Buffer.concat([buffer, chunk]);
      processBuffer();
    });

    req.on('error', (err) => {
      fail(new StorageError(`Upload stream error: ${err.message}`, 400, 'UPLOAD_STREAM_ERROR'));
    });

    req.on('end', async () => {
      if (aborted) return;
      if (state !== 'DONE') {
        return fail(new StorageError('Incomplete multipart upload stream.', 400, 'INCOMPLETE_UPLOAD'));
      }
      try {
        await Promise.all(tempFiles.map((tf) => tf.streamPromise));
        resolve({ fields, tempFiles, cleanupTemp });
      } catch (err) {
        fail(new StorageError(`Failed writing temporary upload: ${err.message}`, 500, 'TEMP_WRITE_FAILED'));
      }
    });
  });
}

function decodeFilename(raw) {
  try {
    return raw.replace(/\\"/g, '"');
  } catch {
    return raw;
  }
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

module.exports = { parseMultipartUpload, formatBytes };
