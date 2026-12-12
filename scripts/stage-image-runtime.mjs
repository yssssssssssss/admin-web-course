// The release is built locally. sharp loads a native module and libvips for
// the server's architecture, which can differ from the build machine.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {constants, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {basename, dirname, join, resolve} from 'node:path';

const [, , input, temp, target] = process.argv;
const cpu = new Map([['Linux x86_64', 'x64'], ['Linux aarch64', 'arm64']]).get(target);
assert(cpu, 'Unsupported image target: ' + target);
const source = resolve(input);
const stage = join(temp, 'standalone');
const read = file => JSON.parse(readFileSync(file, 'utf8'));
const lock = read(new URL('../package-lock.json', import.meta.url));
const sharp = read(join(source, 'node_modules/sharp/package.json'));
assert.equal(sharp.version, lock.packages['node_modules/sharp'].version, 'Rebuild standalone with the locked sharp version');

const runtime = 'linux-' + cpu;
const binaries = ['sharp-' + runtime, 'sharp-libvips-' + runtime];
const nativeDir = join(source, 'node_modules/@img');
const available = binaries.every(name => existsSync(join(nativeDir, name, 'lib')));
mkdirSync(stage);
cpSync(source, stage, {
  recursive: true, verbatimSymlinks: true, mode: constants.COPYFILE_FICLONE,
  filter: path => dirname(path) !== nativeDir || !basename(path).startsWith('sharp-')
    || (available && binaries.includes(basename(path))),
});

if (!available) {
  // A minimal, integrity-pinned install in a fresh directory. No install
  // scripts, dependency resolution on the server, or changes to .next.
  const dir = join(temp, 'native');
  mkdirSync(dir);
  const dependencies = {};
  const packages = {};
  for (const binary of binaries) {
    const name = '@img/' + binary;
    const path = 'node_modules/' + name;
    const entry = lock.packages[path];
    assert(entry?.integrity && entry.version === sharp.optionalDependencies[name], 'Missing locked binary ' + name);
    dependencies[name] = entry.version;
    packages[path] = entry;
  }
  packages[''] = {name: 'image-runtime', version: '1.0.0', private: true, dependencies};
  writeFileSync(join(dir, 'package.json'), JSON.stringify(packages['']));
  writeFileSync(join(dir, 'package-lock.json'), JSON.stringify({lockfileVersion: lock.lockfileVersion, packages}));
  execFileSync('npm', ['ci', '--os=linux', '--cpu=' + cpu, '--libc=glibc', '--ignore-scripts', '--no-audit', '--no-fund'], {
    cwd: dir, stdio: 'inherit',
  });
  for (const binary of binaries) {
    const path = join('node_modules/@img', binary);
    cpSync(join(dir, path), join(stage, path), {recursive: true});
  }
}
