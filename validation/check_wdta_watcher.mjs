import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { check, fingerprint } from '../cloudflare/trols-watch/worker.mjs';

const root = resolve(process.argv[2], 'wdta');
const manifest = JSON.parse(await readFile(resolve(root, 'manifest.json'), 'utf8'));
const watch = JSON.parse(await readFile(resolve(process.argv[3], 'current/trols-watch.json'), 'utf8'));
const tables = new Map();
for (const row of manifest.sections) {
  const section = JSON.parse(await readFile(resolve(root, row.path), 'utf8'));
  const contents = await readFile(resolve(root, section.results.raw_path), 'utf8');
  await fingerprint(contents);
  tables.set(section.native_season_id + '/' + section.native_id, contents);
}
assert(tables.size > 0, 'The WDTA capture contains no result tables.');
const grades = new Map(watch.map(row => [row[2] + '/' + row[0], row]));
assert.equal(grades.size, watch.length, 'The watch manifest contains duplicate grades');
assert.deepEqual(new Set(grades.keys()), new Set(tables.keys()), 'The watch manifest must include every grade');
for (const [, , , dates] of grades.values()) {
  assert(Array.isArray(dates) && dates.every(date => /^\d{4}-\d{2}-\d{2}$/.test(date)));
}

let dispatches = 0;
let githubStatus = { status: 'in_progress' };
const reads = new Set();
const store = new Map([['state', { digests: { BRTA: 'unchanged' } }]]);
const env = {
  GITHUB_DISPATCH_TOKEN: 'test-token',
  WATCH_STATE: {
    get: async key => structuredClone(store.get(key)),
    put: async (key, value) => store.set(key, JSON.parse(value)),
  },
};
const request = async (url, options) => {
  const target = new URL(url);
  if (target.hostname === 'raw.githubusercontent.com') {
    assert(target.pathname.endsWith('/data/wdta/watch/trols.json'));
    return Response.json(watch);
  }
  if (target.hostname === 'www.trols.org.au') {
    assert.equal(target.pathname, '/wdta/p_results.php');
    assert.equal(options.method, 'POST');
    const body = Object.fromEntries(options.body);
    const key = body.season + '/' + body.section;
    assert.equal(body.daytime, grades.get(key)[1]);
    assert.equal(body.which, '1');
    reads.add(key);
    return new Response(tables.get(key));
  }
  assert.equal(target.hostname, 'api.github.com');
  if (target.pathname.endsWith('/refresh-associations.yml/dispatches')) {
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { ref: 'main', inputs: { mode: 'watch' }, return_run_details: true });
    return Response.json({ workflow_run_id: ++dispatches });
  }
  assert(target.pathname.endsWith('/runs/' + dispatches));
  return Response.json(githubStatus);
};

const now = Date.parse('2026-07-01T00:00:00Z');
const observe = slot => check(env, new Date(now + slot * 900_000), request, 'wdta');
const ticks = Math.ceil(grades.size / 12);
for (let i = 0; i < ticks; i++) {
  const report = await observe(i);
  assert.equal(report.checked, Math.min(12, grades.size));
  assert.equal(report.total, grades.size);
  assert.equal(report.dispatched, i === ticks - 1 ? 1 : undefined);
}
assert.deepEqual(reads, new Set(grades.keys()));
assert.equal((await observe(ticks)).waitingFor, 1);
githubStatus = { status: 'completed', conclusion: 'failure' };
assert.equal((await observe(ticks + 1)).conclusion, 'failure');
assert.deepEqual(store.get('vtd:wdta:state').digests, {});
assert.equal((await observe(ticks + 3)).dispatched, 2);
githubStatus.conclusion = 'success';
assert.equal((await observe(ticks + 4)).finished, 2);
assert.equal(Object.keys(store.get('vtd:wdta:state').digests).length, grades.size);
assert.deepEqual((await observe(ticks + 5)).changed, []);

const [changedKey, [changedGrade]] = [...grades].at(-1);
const before = tables.get(changedKey);
const updated = before.replace(
  /(<\/form>\s*(?:<(?:br|hr)\b[^>]*>\s*)*<table\b[^>]*>)/i,
  '$1<!-- source result change for the replay -->',
);
assert.notEqual(await fingerprint(before), await fingerprint(updated));
tables.set(changedKey, updated);
let update;
for (let i = 0; i < ticks + 4 && !update?.dispatched; i++) update = await observe(ticks + 6 + i);
assert.equal(update.dispatched, 3);
assert.deepEqual(update.changed, [changedGrade]);
assert.deepEqual(Object.keys(store.get('vtd:wdta:state').pending.digests), [changedKey]);
assert.deepEqual(store.get('state'), { digests: { BRTA: 'unchanged' } });
console.log(`Confirmed ${tables.size} WDTA grade tables, a full sweep, failure retry, a later changed grade, and BRTA isolation.`);
