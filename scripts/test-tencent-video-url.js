#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const vm = require('vm');

const repoRoot = path.resolve(__dirname, '..');
const loadHelper = (name, resolveModule = require) => {
  const helperPath = path.join(repoRoot, 'src/lib', name);
  const source = fs.readFileSync(helperPath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;

  const sandboxModule = { exports: {} };
  vm.runInNewContext(compiled, {
    module: sandboxModule,
    exports: sandboxModule.exports,
    URL,
    console,
    require: resolveModule,
  }, { filename: helperPath });

  return sandboxModule.exports;
};

const videoUrls = loadHelper('tencent-video-url.ts');
const {
  isLikelySourceVodUrl,
  isTranscodedVodUrl,
  pickBestVideoUrl,
  hasTranscodedVideoOutput,
} = videoUrls;

const sourceUrl = 'https://132cdb3bvodcq1312406422.vod-qcloud.com/ea16c8e3vodcq1312406422/df15a1b95145403727077241621/eVpfzva1qCEA.mp4';
const transcodedUrl = 'https://1312406422.vod-qcloud.com/ea16c8e3vodtranscq1312406422/df15a1b95145403727077241621/v.f100030.mp4';

const mediaInfo = {
  BasicInfo: {
    MediaUrl: sourceUrl,
    PlayUrl: sourceUrl,
  },
  TranscodeInfo: {
    TranscodeSet: [
      {
        Definition: 100030,
        Url: transcodedUrl,
        Width: 720,
        Height: 1280,
        Bitrate: 860,
      },
    ],
  },
};

assert.strictEqual(isLikelySourceVodUrl(sourceUrl), true, 'source VOD URL should be detected');
assert.strictEqual(isTranscodedVodUrl(sourceUrl), false, 'source VOD URL should not be treated as transcoded');
assert.strictEqual(isTranscodedVodUrl(transcodedUrl), true, 'v.f100030.mp4 should be detected as transcoded');
assert.strictEqual(hasTranscodedVideoOutput(mediaInfo), true, 'media info should report transcoded output');
assert.strictEqual(pickBestVideoUrl(mediaInfo), transcodedUrl, 'best URL should be the 100030 transcode URL');

const sourceOnlyInfo = {
  BasicInfo: {
    MediaUrl: sourceUrl,
  },
};

assert.strictEqual(pickBestVideoUrl(sourceOnlyInfo), sourceUrl, 'source URL remains the final fallback');
assert.strictEqual(hasTranscodedVideoOutput(sourceOnlyInfo), false, 'source-only media should not report transcode output');

const { readTranscodeTask } = loadHelper('tencent-transcode-task.ts', name =>
  name === './tencent-video-url' ? videoUrls : require(name));
const taskDetail = (...tasks) => ({
  Status: 'PROCESSING',
  ProcedureTask: { MediaProcessResultSet: tasks.map(TranscodeTask => ({ TranscodeTask })) },
});
assert.strictEqual(readTranscodeTask({ Status: 'WAITING' }).progress, null);
assert.strictEqual(readTranscodeTask(taskDetail({ Progress: 0 })).progress, 0);
assert.strictEqual(readTranscodeTask(taskDetail({ Progress: 74 }, { Progress: 38 })).progress, 38);
assert.strictEqual(readTranscodeTask(taskDetail({ Status: 'PROCESSING' })).progress, null);
assert.strictEqual(readTranscodeTask({ Status: 'ABORTED' }).status, 'FAILED');
assert.strictEqual(readTranscodeTask(taskDetail({ Status: 'FAIL', Message: 'codec' })).error, 'codec');
assert.strictEqual(readTranscodeTask(taskDetail({ Status: 'SUCCESS', Output: { Url: transcodedUrl } })).videoUrl, transcodedUrl);
assert.strictEqual(readTranscodeTask({ ...taskDetail({ Status: 'SUCCESS' }), Status: 'FINISH' }), null);

console.log('Tencent video URL and transcode progress tests passed.');
