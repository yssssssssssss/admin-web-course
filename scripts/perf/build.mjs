import {execFileSync} from 'node:child_process';
import {constants, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';

const git = (...args) => execFileSync('git', args, {encoding:'utf8'}).trim();
const copy = (from, to) => cpSync(from, to, {
  recursive:true, verbatimSymlinks:true, mode:constants.COPYFILE_FICLONE,
});

// Only committed files are exported. Never start the developer's .next server
// or copy .env, uploads, the real Python environment, or any runtime state.
export function build(dir, ref, env, prepare) {
  const commit = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}');
  const archive = join(dir, 'source.tar');
  execFileSync('git', ['archive', '--output', archive, commit, '--', '.', ':(exclude).env*']);
  execFileSync('tar', ['-xf', archive], {cwd:dir});
  unlinkSync(archive);
  if (readdirSync(dir).some(name => name.startsWith('.env'))) throw Error('unexpected environment file');
  prepare?.(dir);
  copy('node_modules', join(dir, 'node_modules'));
  // Tiny sentinels for ignored local directories, never copy real user files.
  const probes = ['venv', 'venv_dir', '副本', '-', '-2511221303'];
  for (const name of probes) {
    mkdirSync(join(dir, name), {recursive:true});
    writeFileSync(join(dir, name, 'perf-probe.py'), '# fixture\n');
  }
  const start = performance.now();
  execFileSync(process.execPath, ['node_modules/next/dist/bin/next', 'build'], {
    cwd:dir, env, stdio:['ignore', 2, 2],
  });
  const buildMs = Math.round(performance.now()-start);
  const root = join(dir, '.next/standalone');
  const kb = Number.parseInt(execFileSync('du', ['-sk', root], {encoding:'utf8'}), 10);
  const included = [...probes, 'docs', 'scripts', 'migration', 'helloagents', 'src']
    .filter(name => existsSync(join(root, name)));
  copy(join(dir, '.next/static'), join(root, '.next/static'));
  copy(join(dir, 'public'), join(root, 'public'));
  const packed = join(dir, 'release.tgz');
  execFileSync('tar', ['-czf', packed, '-C', root, '.'], {env});
  const next = JSON.parse(readFileSync('node_modules/next/package.json')).version;
  return {root, metrics:{commit, node:process.version, next, buildMs,
    standaloneKiB:kb, archiveBytes:statSync(packed).size, included}};
}
