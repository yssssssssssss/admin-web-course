import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
export function load(path, stubs, env = {}, globals = {}, commit) {
  const source = commit
    ? execFileSync('git',['show',commit+':src/'+path],{encoding:'utf8'})
    : readFileSync(new URL('../../src/' + path, import.meta.url), 'utf8');
  const {outputText} = ts.transpileModule(source, {compilerOptions: {
    esModuleInterop: true, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  }});
  const compiled = {exports: {}};
  vm.runInNewContext(outputText, {module:compiled, exports:compiled.exports, URL, Buffer, console, ...globals,
    process:{env}, require: id => stubs[id] ?? require(id)});
  return compiled.exports;
}
