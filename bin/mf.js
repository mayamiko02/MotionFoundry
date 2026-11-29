#!/usr/bin/env node
/**
 * MotionFoundry Command-Line Interface (`bin/mf.js`)
 * Operates against a running MotionFoundry HTTP server (`MF_URL`, default `http://127.0.0.1:3000`)
 * or boots local services directly when `--offline-direct` is passed.
 */

const baseUrl = (process.env.MF_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const token = process.env.MF_TOKEN || '';

async function apiCall(method, pathname, body = null) {
  const headers = { Accept: 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const opts = { method, headers };
  if (body !== null) {
    headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${baseUrl}${pathname}`, opts);
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `HTTP ${res.status}`);
  }
  return data;
}

function parseFlags(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const eq = a.indexOf('=');
      if (eq !== -1) {
        flags[a.slice(2, eq)] = a.slice(eq + 1);
      } else if (i + 1 < argv.length && !argv[i + 1].startsWith('--')) {
        flags[a.slice(2)] = argv[++i];
      } else {
        flags[a.slice(2)] = true;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

async function main() {
  const { positional, flags } = parseFlags(process.argv.slice(2));
  const cmd = positional[0] || 'help';
  const sub = positional[1] || '';

  if (cmd === 'health') {
    console.log(JSON.stringify(await apiCall('GET', '/api/health'), null, 2));
    return;
  }

  if (cmd === 'capabilities') {
    console.log(JSON.stringify(await apiCall('GET', '/api/capabilities'), null, 2));
    return;
  }

  if (cmd === 'projects') {
    if (!sub || sub === 'list') {
      console.log(JSON.stringify(await apiCall('GET', '/api/projects'), null, 2));
    } else if (sub === 'create') {
      console.log(
        JSON.stringify(
          await apiCall('POST', '/api/projects', {
            name: flags.name || positional[2] || 'Untitled Project',
            description: flags.description || '',
            aspectRatio: flags.aspect || '9:16',
            resolution: flags.resolution || '1080x1920',
            fps: Number(flags.fps || 30)
          }),
          null,
          2
        )
      );
    } else if (sub === 'inspect') {
      const id = flags.id || positional[2];
      console.log(JSON.stringify(await apiCall('GET', `/api/projects/${encodeURIComponent(id)}`), null, 2));
    } else if (sub === 'bind-asset') {
      const id = flags.id || positional[2];
      const payload = flags.content
        ? { role: flags.role || 'storyboard', fileName: flags.fileName || 'note.md', content: flags.content }
        : { relPath: flags.path || positional[3], role: flags.role || 'source_media', copyIntoProject: flags.copy === 'true' };
      console.log(JSON.stringify(await apiCall('POST', `/api/projects/${encodeURIComponent(id)}/assets`, payload), null, 2));
    } else if (sub === 'export') {
      const id = flags.id || positional[2];
      console.log(JSON.stringify(await apiCall('POST', `/api/projects/${encodeURIComponent(id)}/export`, {}), null, 2));
    }
    return;
  }

  if (cmd === 'skills') {
    if (!sub || sub === 'list') {
      console.log(JSON.stringify(await apiCall('GET', '/api/skills/native'), null, 2));
    } else if (sub === 'library') {
      const qs = new URLSearchParams();
      if (flags.q) qs.set('q', flags.q);
      if (flags.category) qs.set('category', flags.category);
      if (flags.disposition) qs.set('disposition', flags.disposition);
      if (flags.license) qs.set('license', flags.license);
      if (flags.limit) qs.set('limit', String(flags.limit));
      const suffix = qs.toString() ? `?${qs.toString()}` : '';
      console.log(JSON.stringify(await apiCall('GET', `/api/skills/library${suffix}`), null, 2));
    } else if (sub === 'inspect-library') {
      const id = flags.id || positional[2];
      console.log(JSON.stringify(await apiCall('GET', `/api/skills/library/${encodeURIComponent(id)}`), null, 2));
    } else if (sub === 'audit') {
      const q = flags.q ? `?q=${encodeURIComponent(flags.q)}` : '';
      console.log(JSON.stringify(await apiCall('GET', `/api/skills/audit${q}`), null, 2));
    } else if (sub === 'inspect') {
      const id = flags.id || positional[2];
      console.log(JSON.stringify(await apiCall('GET', `/api/skills/native/${encodeURIComponent(id)}`), null, 2));
    } else if (sub === 'run') {
      const id = flags.id || positional[2];
      const input = flags.input ? JSON.parse(flags.input) : {};
      console.log(
        JSON.stringify(
          await apiCall('POST', `/api/skills/native/${encodeURIComponent(id)}/execute`, {
            input,
            wait: flags.wait !== 'false'
          }),
          null,
          2
        )
      );
    }
    return;
  }

  if (cmd === 'jobs') {
    if (!sub || sub === 'list') {
      console.log(JSON.stringify(await apiCall('GET', '/api/jobs'), null, 2));
    } else if (sub === 'status') {
      const id = flags.id || positional[2];
      console.log(JSON.stringify(await apiCall('GET', `/api/jobs/${encodeURIComponent(id)}`), null, 2));
    } else if (sub === 'run') {
      const input = flags.input ? JSON.parse(flags.input) : {};
      console.log(
        JSON.stringify(
          await apiCall('POST', '/api/jobs', {
            projectId: flags.project || input.projectId || null,
            engine: flags.engine || positional[2],
            operation: flags.op || positional[3],
            input,
            wait: flags.wait !== 'false'
          }),
          null,
          2
        )
      );
    }
    return;
  }

  if (cmd === 'analyze') {
    const targetPath = flags.path || positional[1];
    const kind = flags.kind || 'video';
    console.log(
      JSON.stringify(
        await apiCall('POST', '/api/jobs', {
          projectId: flags.project || null,
          engine: 'reverse_lab',
          operation: kind === 'image' ? 'analyze_image' : 'analyze_video',
          input: { path: targetPath, projectId: flags.project || null },
          wait: true
        }),
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'tokens' && sub === 'create') {
    console.log(
      JSON.stringify(
        await apiCall('POST', '/api/auth/tokens', {
          name: flags.name || 'CLI Agent Token',
          agentType: flags.agent || 'cli',
          scopes: flags.scopes ? flags.scopes.split(',') : undefined
        }),
        null,
        2
      )
    );
    return;
  }

  console.log(`MotionFoundry CLI (v2.0.0) — Server: ${baseUrl}

Commands:
  mf health                                  Check server health
  mf capabilities                            Inspect operational creative engines
  mf projects list                           List all projects
  mf projects create --name "Campaign"       Create a new project
  mf projects inspect <id|slug>              Inspect project assets & versions
  mf projects export <id|slug>               Export portable .mfpkg.tar.gz bundle
  mf skills list                             List verified MotionFoundry native skills
  mf skills library [--q svg] [--license MIT] Query the 952-entry migrated skills library
  mf skills inspect-library <stableId|slug>  Inspect a migrated skill & reverse-engineering record
  mf skills audit [--q remotion]             Audit the 952+ imported skill catalogue
  mf skills run <skill-id> --input '{...}'   Execute a native skill
  mf analyze <media-rel-path> [--kind video] Run Reverse Engineering Lab analysis
  mf jobs list | mf jobs status <job-id>     Monitor asynchronous production jobs
  mf tokens create --name "Claude"           Create a scoped agent API token
`);
}

main().catch((err) => {
  console.error(`MotionFoundry CLI Error: ${err.message}`);
  process.exit(1);
});
