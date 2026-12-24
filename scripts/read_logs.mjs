#!/usr/bin/env node
// Readable CLI log viewer for Kaldreth's Big Adventure D1 client_logs.
// Usage:
//   /workspace/infra/bw_bot/bw_bot run dave -- node scripts/read_logs.mjs [--limit 20] [--kind js_error|freeze|stall|raf_tick|server_error] [--level error|warn|info] [--session sess_...] [--since-hours 24] [--raw]

import { execFileSync } from 'node:child_process';

const args = process.argv.slice(2);
function getFlag(name, fallback = null) {
  const idx = args.indexOf('--' + name);
  if (idx === -1) return fallback;
  return args[idx + 1] ?? fallback;
}
const hasFlag = (name) => args.includes('--' + name);

const limit = Math.max(1, Math.min(200, Number(getFlag('limit', '20')) || 20));
const kind = getFlag('kind');
const level = getFlag('level');
const session = getFlag('session');
const sinceHours = Number(getFlag('since-hours', '0')) || 0;
const raw = hasFlag('raw');

const esc = (s) => "'" + String(s).replace(/'/g, "''") + "'";
const where = [];
if (kind) where.push('kind = ' + esc(kind));
if (level) where.push('level = ' + esc(level));
if (session) where.push('session_id = ' + esc(session));
if (sinceHours > 0) {
  const cutoff = Math.floor(Date.now() / 1000) - Math.floor(sinceHours * 3600);
  where.push('created_at >= ' + cutoff);
}

const sql = `SELECT id, created_at, session_id, level, kind, build, map_index, difficulty, mode, viewport, message, stack, state_json, breadcrumbs_json, user_agent FROM client_logs ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT ${limit};`;

const env = { ...process.env };
if (!env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_API_TOKEN_WORKERS) {
  env.CLOUDFLARE_API_TOKEN = env.CLOUDFLARE_API_TOKEN_WORKERS;
}

let out = '';
try {
  out = execFileSync(
    'npx',
    ['wrangler', 'd1', 'execute', 'kaldreth-preview-db', '--remote', '--json', '--command', sql],
    { env, encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
  );
} catch (err) {
  console.error('Failed to query D1 client_logs:', err.stderr || err.message);
  process.exit(1);
}

const parsed = JSON.parse(out);
const rows = (parsed && parsed[0] && parsed[0].results) || [];

if (raw) {
  console.log(JSON.stringify(rows, null, 2));
  process.exit(0);
}

const fmtCT = (sec) =>
  new Date(sec * 1000).toLocaleString('en-US', {
    timeZone: 'America/Chicago',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }) + ' CT';

if (!rows.length) {
  console.log('No matching rows in client_logs.');
  process.exit(0);
}

console.log(`=== Kaldreth client_logs (${rows.length} row${rows.length === 1 ? '' : 's'}) ===`);
for (const r of rows) {
  console.log('\n' + '─'.repeat(78));
  console.log(
    `#${r.id} [${String(r.level || '').toUpperCase()} / ${r.kind}] ${fmtCT(r.created_at)} | build=${r.build || '-'} | sess=${r.session_id}`,
  );
  console.log(
    `   map=${r.map_index ?? '-'} diff=${r.difficulty || '-'} mode=${r.mode || '-'} vp=${r.viewport || '-'}`,
  );
  console.log(`   MSG: ${r.message}`);
  if (r.stack) {
    const stackLines = String(r.stack).split('\n').slice(0, 8);
    console.log('   STACK:');
    for (const line of stackLines) console.log('     ' + line);
  }
  if (r.state_json && r.state_json !== '{}') {
    console.log('   STATE: ' + r.state_json);
  }
  if (r.breadcrumbs_json && r.breadcrumbs_json !== '[]') {
    try {
      const crumbs = JSON.parse(r.breadcrumbs_json);
      if (Array.isArray(crumbs) && crumbs.length) {
        const tail = crumbs.slice(-10);
        console.log(`   LAST ${tail.length}/${crumbs.length} BREADCRUMBS:`);
        for (const c of tail) {
          const ts = c.t ? new Date(c.t).toISOString().slice(11, 23) : '';
          const d = c.d ? ' ' + JSON.stringify(c.d) : '';
          console.log(`     [${ts}] (${c.cat}) ${c.msg}${d}`);
        }
      }
    } catch {
      console.log('   BREADCRUMBS: ' + r.breadcrumbs_json.slice(0, 300));
    }
  }
  if (r.user_agent) {
    console.log('   UA: ' + r.user_agent);
  }
}
console.log('\n' + '─'.repeat(78));
