import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

// Probe the optional CommonJS subpath using the SDK's original resolution rules.
const require = createRequire(import.meta.url);

// 检查腾讯云SDK结构的脚本
console.log('开始检查腾讯云SDK结构...');

try {
  // 尝试整体导入
  const { default: TencentCloud } = await import('tencentcloud-sdk-nodejs');
  console.log('整体导入成功');
  console.log('SDK顶层属性:', Object.keys(TencentCloud || {}));
  
  // 检查版本信息
  console.log('SDK版本:', TencentCloud?.VERSION || '未知');
  
  // 检查是否有common和vod模块
  console.log('是否有common属性:', 'common' in TencentCloud);
  if (TencentCloud?.common) {
    console.log('common模块属性:', Object.keys(TencentCloud.common));
    console.log('common中是否有Credential:', 'Credential' in TencentCloud.common);
  }
  
  console.log('是否有vod属性:', 'vod' in TencentCloud);
  if (TencentCloud?.vod) {
    console.log('vod模块属性:', Object.keys(TencentCloud.vod));
    
    // 检查各种可能的版本路径
    const versions = ['v20180717', 'v20190423', 'v20201214'];
    versions.forEach(version => {
      if (TencentCloud.vod[version]) {
        console.log(`\n${version}版本存在，属性:`, Object.keys(TencentCloud.vod[version]));
        console.log(`${version}中是否有Client:`, 'Client' in TencentCloud.vod[version]);
        console.log(`${version}中是否有Models:`, 'Models' in TencentCloud.vod[version]);
      }
    });
  }
  
  // 尝试直接导入common模块
  try {
    const common = require('tencentcloud-sdk-nodejs/tencentcloud/common');
    console.log('\n直接导入common模块成功，属性:', Object.keys(common || {}));
  } catch (e) {
    console.log('\n直接导入common模块失败:', e.message);
  }
  
  // 检查node_modules中的实际文件结构
  const sdkPath = fileURLToPath(new URL('./node_modules/tencentcloud-sdk-nodejs', import.meta.url));
  console.log('\nSDK安装路径:', sdkPath);
  
  if (fs.existsSync(sdkPath)) {
    const mainFiles = fs.readdirSync(sdkPath);
    console.log('SDK根目录文件:', mainFiles);
    
    // 检查是否有tencentcloud目录
    const tencentcloudPath = path.join(sdkPath, 'tencentcloud');
    if (fs.existsSync(tencentcloudPath)) {
      console.log('\ntencentcloud目录存在');
      const tencentcloudFiles = fs.readdirSync(tencentcloudPath);
      console.log('tencentcloud目录内容:', tencentcloudFiles);
      
      // 检查common目录
      const commonPath = path.join(tencentcloudPath, 'common');
      if (fs.existsSync(commonPath)) {
        console.log('\ncommon目录存在');
        const commonFiles = fs.readdirSync(commonPath);
        console.log('common目录内容:', commonFiles);
      }
      
      // 检查vod目录
      const vodPath = path.join(tencentcloudPath, 'vod');
      if (fs.existsSync(vodPath)) {
        console.log('\nvod目录存在');
        const vodFiles = fs.readdirSync(vodPath);
        console.log('vod目录内容:', vodFiles);
        
        // 检查vod下的版本目录
        vodFiles.forEach(file => {
          const versionPath = path.join(vodPath, file);
          if (fs.statSync(versionPath).isDirectory()) {
            console.log(`\n${file}版本目录内容:`, fs.readdirSync(versionPath));
          }
        });
      }
    }
  }
  
} catch (error) {
  console.error('检查SDK时出错:', error);
}