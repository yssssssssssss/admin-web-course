import { createRequire } from 'node:module';

// This diagnostic checks CommonJS exports, directory resolution and package metadata.
const require = createRequire(import.meta.url);

// 测试腾讯云SDK导入的脚本
console.log('开始测试腾讯云SDK导入...');

// 测试1: 尝试直接导入credential模块
try {
  console.log('\n测试1: 尝试直接导入credential模块');
  const credentialModule = require('tencentcloud-sdk-nodejs/tencentcloud/common');
  console.log('成功导入 credentialModule:', Object.keys(credentialModule).join(', '));
  console.log('Credential是否存在:', credentialModule.Credential ? '是' : '否');
  console.log('Credential类型:', typeof credentialModule.Credential);
} catch (e) {
  console.log('测试1失败:', e.message);
}

// 测试2: 尝试从tcm路径导入
try {
  console.log('\n测试2: 尝试从tcm路径导入');
  const tcmModule = require('tencentcloud-sdk-nodejs/tencentcloud/tcm');
  console.log('成功导入 tcmModule:', Object.keys(tcmModule).join(', '));
  console.log('Credential是否存在:', tcmModule.Credential ? '是' : '否');
} catch (e) {
  console.log('测试2失败:', e.message);
}

// 测试3: 尝试从common路径导入（没有tencentcloud前缀）
try {
  console.log('\n测试3: 尝试从common路径导入（没有tencentcloud前缀）');
  const commonModule = require('tencentcloud-sdk-nodejs/common');
  console.log('成功导入 commonModule:', Object.keys(commonModule).join(', '));
  console.log('Credential是否存在:', commonModule.Credential ? '是' : '否');
} catch (e) {
  console.log('测试3失败:', e.message);
}

// 测试4: 整体导入腾讯云SDK
try {
  console.log('\n测试4: 整体导入腾讯云SDK');
  const TencentCloud = require('tencentcloud-sdk-nodejs');
  console.log('成功导入 TencentCloud 主模块');
  console.log('主模块顶层属性:', Object.keys(TencentCloud).join(', '));
  
  // 检查common命名空间
  if (TencentCloud.common) {
    console.log('common命名空间属性:', Object.keys(TencentCloud.common).join(', '));
    console.log('common.Credential是否存在:', TencentCloud.common.Credential ? '是' : '否');
  } else {
    console.log('common命名空间不存在');
  }
  
  // 检查tcm命名空间
  if (TencentCloud.tcm) {
    console.log('tcm命名空间属性:', Object.keys(TencentCloud.tcm).join(', '));
    console.log('tcm.Credential是否存在:', TencentCloud.tcm.Credential ? '是' : '否');
  } else {
    console.log('tcm命名空间不存在');
  }
  
  // 检查vod模块
  if (TencentCloud.vod) {
    console.log('vod命名空间存在');
    console.log('vod版本:', Object.keys(TencentCloud.vod).join(', '));
    
    // 检查特定版本
    if (TencentCloud.vod.v20180717) {
      console.log('vod.v20180717模块属性:', Object.keys(TencentCloud.vod.v20180717).join(', '));
      console.log('Client是否存在:', TencentCloud.vod.v20180717.Client ? '是' : '否');
      console.log('Models是否存在:', TencentCloud.vod.v20180717.Models ? '是' : '否');
    } else {
      console.log('vod.v20180717不存在');
    }
  } else {
    console.log('vod命名空间不存在');
  }
} catch (e) {
  console.log('测试4失败:', e.message);
  console.error('详细错误:', e);
}

// 测试5: 检查node_modules中的实际结构
try {
  console.log('\n测试5: 检查SDK版本和安装');
  const packageJson = require('tencentcloud-sdk-nodejs/package.json');
  console.log('SDK版本:', packageJson.version);
  console.log('SDK主入口文件:', packageJson.main || 'index.js');
  
  // 尝试查看主入口文件
  const mainEntry = require.resolve('tencentcloud-sdk-nodejs');
  console.log('SDK主入口路径:', mainEntry);
  
} catch (e) {
  console.log('测试5失败:', e.message);
}

console.log('\n测试完成');
