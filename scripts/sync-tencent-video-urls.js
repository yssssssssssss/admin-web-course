#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const ts = require('typescript');
const vm = require('vm');
const { createClient } = require('@supabase/supabase-js');
const tencentcloud = require('tencentcloud-sdk-nodejs');

const loadTencentVideoUrlHelper = () => {
  const helperPath = path.resolve(process.cwd(), 'src/lib/tencent-video-url.ts');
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
    require,
  }, { filename: helperPath });

  return sandboxModule.exports;
};

const {
  hasTranscodedVideoOutput,
  isLikelySourceVodUrl,
  pickBestVideoUrl,
} = loadTencentVideoUrlHelper();

const parseArgs = () => {
  const args = process.argv.slice(2);
  const result = {
    write: false,
    limit: 500,
    status: 'FINISH',
    scope: 'missing',
    envFile: '',
  };

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--write') {
      result.write = true;
      continue;
    }
    if (arg === '--limit' && args[i + 1]) {
      result.limit = Number(args[i + 1]);
      i += 1;
      continue;
    }
    if (arg.startsWith('--limit=')) {
      result.limit = Number(arg.split('=')[1]);
      continue;
    }
    if (arg === '--status' && args[i + 1]) {
      result.status = String(args[i + 1]).toUpperCase();
      i += 1;
      continue;
    }
    if (arg.startsWith('--status=')) {
      result.status = String(arg.split('=')[1]).toUpperCase();
      continue;
    }
    if (arg === '--scope' && args[i + 1]) {
      result.scope = String(args[i + 1]).toLowerCase();
      i += 1;
      continue;
    }
    if (arg.startsWith('--scope=')) {
      result.scope = String(arg.split('=')[1]).toLowerCase();
      continue;
    }
    if (arg === '--env' && args[i + 1]) {
      result.envFile = args[i + 1];
      i += 1;
      continue;
    }
    if (arg.startsWith('--env=')) {
      result.envFile = arg.split('=')[1];
    }
  }

  if (!Number.isFinite(result.limit) || result.limit <= 0) {
    throw new Error(`无效的 --limit 参数: ${result.limit}`);
  }
  if (!['FINISH', 'PROCESSING', 'UPLOADING', 'ALL'].includes(result.status)) {
    throw new Error(`无效的 --status 参数: ${result.status}`);
  }
  if (!['missing', 'source', 'all'].includes(result.scope)) {
    throw new Error(`无效的 --scope 参数: ${result.scope}`);
  }

  return result;
};

const loadEnvFile = (filePath) => {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const match = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (!match) continue;

    const key = match[1];
    let value = match[2].trim();

    const isDoubleQuoted = value.startsWith('"') && value.endsWith('"')
    const isSingleQuoted = value.startsWith("'") && value.endsWith("'")

    if (
      isDoubleQuoted ||
      isSingleQuoted
    ) {
      value = value.slice(1, -1);
    } else {
      // 支持 .env 行尾注释：KEY=value # comment
      const commentIndex = value.indexOf(' #');
      if (commentIndex >= 0) {
        value = value.slice(0, commentIndex);
      }
    }

    process.env[key] = value.trim();
  }
};

const isBlank = (value) => !value || !String(value).trim();

const deriveStatus = (info, currentStatus, recoveredUrl) => {
  const transcodeTaskSet = info?.TranscodeInfo?.TranscodeTaskSet || [];
  const procedureTaskSet = info?.ProcedureInfo?.ProcedureTaskSet || [];

  const statuses = [];
  for (const item of [...transcodeTaskSet, ...procedureTaskSet]) {
    if (item?.Status) statuses.push(String(item.Status).toUpperCase());
  }

  if (statuses.some((status) => ['FAIL', 'FAILED', 'TERMINATED'].includes(status))) return 'FAILED';
  if (statuses.some((status) => ['SUCCESS', 'FINISH'].includes(status)) || hasTranscodedVideoOutput(info)) return 'FINISH';
  if (!isBlank(recoveredUrl) && currentStatus === 'FINISH') return 'FINISH';
  return currentStatus || 'PROCESSING';
};

const run = async () => {
  const args = parseArgs();
  const cwd = process.cwd();

  if (args.envFile) {
    loadEnvFile(path.resolve(cwd, args.envFile));
  } else {
    loadEnvFile(path.resolve(cwd, '.env'));
    loadEnvFile(path.resolve(cwd, '.env.local'));
    loadEnvFile(path.resolve(cwd, '.env.production'));
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const secretId = process.env.TENCENT_SECRET_ID;
  const secretKey = process.env.TENCENT_SECRET_KEY;
  const region = process.env.TENCENT_REGION || 'ap-guangzhou';
  const subAppId = process.env.TENCENT_SUB_APP_ID ? Number(process.env.TENCENT_SUB_APP_ID) : null;

  if (!supabaseUrl || !supabaseServiceRoleKey) {
    throw new Error('缺少 Supabase 环境变量：NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
  }
  if (!secretId || !secretKey) {
    throw new Error('缺少腾讯云环境变量：TENCENT_SECRET_ID / TENCENT_SECRET_KEY');
  }

  const supabase = createClient(supabaseUrl, supabaseServiceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
    },
  });

  const VodClient = tencentcloud.vod.v20180717.Client;
  const vodClient = new VodClient({
    credential: { secretId, secretKey },
    region,
    profile: {
      httpProfile: {
        endpoint: 'vod.tencentcloudapi.com',
      },
    },
  });

  let query = supabase
    .from('course_chapters')
    .select('id, title, video_url, transcoding_status, transcoding_task_id, transcoding_error', { count: 'exact' })
    .not('transcoding_task_id', 'is', null)
    .neq('transcoding_task_id', '')
    .order('created_at', { ascending: false })
    .limit(args.limit);

  if (args.scope === 'missing') {
    query = query.or('video_url.is.null,video_url.eq.');
  }

  if (args.status === 'ALL') {
    query = query.in('transcoding_status', ['FINISH', 'PROCESSING', 'UPLOADING']);
  } else {
    query = query.eq('transcoding_status', args.status);
  }

  const { data: chapters, error: fetchError, count } = await query;
  if (fetchError) {
    throw new Error(`查询待同步章节失败: ${fetchError.message}`);
  }

  if (!chapters || chapters.length === 0) {
    console.log('没有发现待同步数据。');
    if (args.scope === 'missing') {
      console.log('提示：可尝试 --scope all 做全量对账。');
    }
    return;
  }

  console.log(`待处理章节: ${chapters.length} 条（总匹配: ${count ?? chapters.length}）`);
  console.log(`运行模式: ${args.write ? '写入模式' : '预览模式（dry-run）'}`);
  console.log(`扫描范围: ${
    args.scope === 'missing'
      ? '仅空URL'
      : args.scope === 'source'
        ? '仅腾讯云源片URL'
        : '全量(按status筛选)'
  }`);

  const stats = {
    scanned: 0,
    updated: 0,
    unchanged: 0,
    skippedSessionContext: 0,
    skippedScope: 0,
    failed: 0,
  };

  for (const chapter of chapters) {
    stats.scanned += 1;

    const chapterId = chapter.id;
    const title = chapter.title || '';
    const currentStatus = chapter.transcoding_status || '';
    const taskId = String(chapter.transcoding_task_id || '').trim();

    if (args.scope === 'source' && !isLikelySourceVodUrl(chapter.video_url)) {
      stats.skippedScope += 1;
      continue;
    }

    if (!taskId) {
      stats.failed += 1;
      console.warn(`[${chapterId}] 跳过：transcoding_task_id 为空`);
      continue;
    }

    if (taskId.startsWith('upload_') || taskId.startsWith('edit_')) {
      stats.skippedSessionContext += 1;
      console.warn(`[${chapterId}] 跳过：task_id 看起来是 SessionContext，无法直接作为 FileId 查询 (${taskId})`);
      continue;
    }

    try {
      const payload = { FileIds: [taskId] };
      if (subAppId) {
        payload.SubAppId = subAppId;
      }

      const mediaResult = await vodClient.DescribeMediaInfos(payload);
      const info = mediaResult?.MediaInfoSet?.[0];

      if (!info) {
        stats.failed += 1;
        console.warn(`[${chapterId}] 未获取到媒体信息: task_id=${taskId}, title=${title}`);
        continue;
      }

      const recoveredUrl = pickBestVideoUrl(info, chapter.video_url);
      const nextStatus = deriveStatus(info, currentStatus, recoveredUrl);

      const updatePayload = {};
      if (!isBlank(recoveredUrl) && recoveredUrl !== chapter.video_url) {
        updatePayload.video_url = recoveredUrl;
      }
      if (nextStatus && nextStatus !== currentStatus) {
        updatePayload.transcoding_status = nextStatus;
      }
      if (nextStatus === 'FINISH' && chapter.transcoding_error) {
        updatePayload.transcoding_error = null;
      }

      if (Object.keys(updatePayload).length === 0) {
        stats.unchanged += 1;
        console.log(`[${chapterId}] 无变化: status=${currentStatus}, title=${title}`);
        continue;
      }

      if (!args.write) {
        stats.updated += 1;
        console.log(`[${chapterId}] [dry-run] 将更新:`, updatePayload);
        continue;
      }

      const { error: updateError } = await supabase
        .from('course_chapters')
        .update(updatePayload)
        .eq('id', chapterId);

      if (updateError) {
        stats.failed += 1;
        console.error(`[${chapterId}] 更新失败: ${updateError.message}`);
        continue;
      }

      stats.updated += 1;
      console.log(`[${chapterId}] 更新成功:`, updatePayload);
    } catch (error) {
      stats.failed += 1;
      console.error(`[${chapterId}] 同步失败: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log('\n同步完成，统计如下:');
  console.log(`- 扫描: ${stats.scanned}`);
  console.log(`- ${args.write ? '更新' : '可更新'}: ${stats.updated}`);
  console.log(`- 无变化: ${stats.unchanged}`);
  console.log(`- 跳过(SessionContext): ${stats.skippedSessionContext}`);
  console.log(`- 跳过(范围过滤): ${stats.skippedScope}`);
  console.log(`- 失败: ${stats.failed}`);
  console.log(args.write ? '已完成写入。' : '当前为 dry-run，未实际写入。加 --write 可执行写入。');
};

run().catch((error) => {
  console.error('执行失败:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});
