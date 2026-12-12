#!/usr/bin/env node
import assert from 'node:assert/strict';
import { load } from './support/load.mjs';

const videoUrls = load('lib/tencent-video-url.ts', {});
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

const { readTranscodeTask } = load('lib/tencent-transcode-task.ts', {
  './tencent-video-url': videoUrls,
});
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
