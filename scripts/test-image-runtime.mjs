import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';

function release(t) {
  const dir = mkdtempSync(join(tmpdir(), 'p10-runtime-'));
  t.after(() => rmSync(dir, {force: true, recursive: true}));
  const source = join(dir, 'app');
  const stage = join(dir, 'standalone');
  function write(path, contents = 'fixture') {
    const file = join(source, path);
    mkdirSync(dirname(file), {recursive: true});
    writeFileSync(file, contents);
  }
  write('server.js');
  write('node_modules/sharp/package.json', readFileSync('node_modules/sharp/package.json'));
  write('node_modules/@img/colour/index.js');
  write('node_modules/@img/sharp-darwin-arm64/lib/sharp-darwin-arm64.node');
  const pack = target => spawnSync(process.execPath, ['scripts/stage-image-runtime.mjs', source, dir, target], {
    encoding: 'utf8', env: {...process.env, npm_config_offline: 'true'},
  });
  return {write, source, stage, pack};
}

test('Ubuntu packaging retains the target binaries and leaves the original build alone', t => {
  const {source, stage, write, pack} = release(t);
  const targets = ['sharp-linux-x64/lib/sharp-linux-x64.node', 'sharp-libvips-linux-x64/lib/libvips-cpp.so.8.17.3'];
  for (const binary of targets) write('node_modules/@img/' + binary);
  const result = pack('Linux x86_64');
  assert.equal(result.status, 0, result.stderr);
  for (const binary of [...targets, 'colour/index.js']) {
    assert(existsSync(join(stage, 'node_modules/@img', binary)));
  }
  assert(existsSync(join(stage, 'server.js')));
  assert(!existsSync(join(stage, 'node_modules/@img/sharp-darwin-arm64')));
  assert(existsSync(join(source, 'node_modules/@img/sharp-darwin-arm64')));
});

test('unknown architectures and stale standalone builds fail before packaging', t => {
  const {stage, write, pack} = release(t);
  assert.match(pack('Linux unknown').stderr, /Unsupported image target/);
  write('node_modules/sharp/package.json', '{"version":"0.1.0"}');
  assert.match(pack('Linux aarch64').stderr, /sharp version/);
  assert(!existsSync(stage));
});
