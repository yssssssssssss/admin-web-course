# PM2 部署说明

## 配置文件

已生成 `ecosystem.config.js` 配置文件，包含了应用的基本配置。请根据实际情况修改以下内容：

1. `cwd`: 修改为你的项目实际路径
2. 添加必要的环境变量
3. 根据服务器配置调整 `instances` 和 `max_memory_restart`

## 常用命令

### 1. 启动应用

```bash
# 使用配置文件启动
pm run pm2:start

# 或直接使用命令启动
pm run build
pm run start
```

### 2. 停止应用

```bash
# 停止所有应用
pm run pm2:stop

# 停止指定应用
pm run pm2:stop -- admin-web
```

### 3. 重启应用

```bash
# 重启所有应用
pm run pm2:restart

# 重启指定应用
pm run pm2:restart -- admin-web

# 重新加载配置并重启
npm run pm2:reload
```

### 4. 查看应用状态

```bash
# 查看所有应用状态
npm run pm2:status

# 查看指定应用状态
npm run pm2:show -- admin-web
```

### 5. 查看日志

```bash
# 查看所有日志
npm run pm2:logs

# 查看指定应用日志
npm run pm2:logs -- admin-web

# 实时查看日志
npm run pm2:logs -- admin-web --lines 100
```

### 6. 监控应用

```bash
# 监控应用资源使用情况
npm run pm2:monit
```

### 7. 查看应用列表

```bash
npm run pm2:list
```

### 8. 删除应用

```bash
# 删除指定应用
npm run pm2:delete -- admin-web

# 删除所有应用
npm run pm2:delete-all
```

### 9. 保存和恢复进程列表

```bash
# 保存当前进程列表
npm run pm2:save

# 系统重启后恢复进程列表
pm run pm2:resurrect
```

## 添加 package.json 脚本

请在 `package.json` 的 `scripts` 中添加以下命令：

```json
{
  "scripts": {
    "pm2:start": "pm2 start ecosystem.config.js --env production",
    "pm2:stop": "pm2 stop",
    "pm2:restart": "pm2 restart",
    "pm2:reload": "pm2 reload ecosystem.config.js",
    "pm2:status": "pm2 status",
    "pm2:show": "pm2 show",
    "pm2:logs": "pm2 logs",
    "pm2:monit": "pm2 monit",
    "pm2:list": "pm2 list",
    "pm2:delete": "pm2 delete",
    "pm2:delete-all": "pm2 delete all",
    "pm2:save": "pm2 save",
    "pm2:resurrect": "pm2 resurrect"
  }
}
```

## 首次部署步骤

1. 在服务器上安装 Node.js 和 npm
2. 安装 PM2：`npm install -g pm2`
3. 克隆代码到服务器
4. 安装依赖：`npm install`
5. 构建应用：`npm run build`
6. 启动应用：`npm run pm2:start`
7. 保存进程列表：`npm run pm2:save`
8. 设置开机自启：`pm2 startup`

## 注意事项

1. 确保 `logs` 目录存在，否则 PM2 启动可能失败
2. 定期清理日志文件，避免占用过多磁盘空间
3. 根据服务器配置调整 `instances` 数量
4. 定期备份 `ecosystem.config.js` 配置文件
5. 确保应用使用正确的环境变量

## 日志管理

```bash
# 创建日志目录
mkdir -p logs

# 清理旧日志
pm run pm2:logs -- admin-web --clear
```

## 性能监控

PM2 提供了性能监控功能，可以查看应用的 CPU、内存、网络和磁盘使用情况：

```bash
npm run pm2:monit
```

或者使用 PM2 Plus（付费服务）获取更详细的监控数据：

```bash
pm install pm2 -g
pm run pm2:plus
```

## 自动重启

PM2 会在应用崩溃时自动重启，确保应用的高可用性。你可以通过以下配置调整自动重启策略：

```javascript
{
  "autorestart": true,
  "restart_delay": 5000,
  "watch": false,
  "ignore_watch": [".git", "node_modules", "logs"]
}
```

## 负载均衡

对于高流量应用，可以使用 PM2 的负载均衡功能：

```javascript
{
  "instances": "max", // 使用所有可用 CPU 核心
  "exec_mode": "cluster"
}
```

## 更多信息

- [PM2 官方文档](https://pm2.keymetrics.io/docs/usage/quick-start/)
- [PM2 配置选项](https://pm2.keymetrics.io/docs/usage/application-declaration/)
- [PM2 日志管理](https://pm2.keymetrics.io/docs/usage/log-management/)
- [PM2 负载均衡](https://pm2.keymetrics.io/docs/usage/cluster-mode/)

## 常见问题

### 1. 应用无法启动

检查日志文件：
```bash
npm run pm2:logs -- admin-web --lines 100
```

### 2. 环境变量不生效

确保 `ecosystem.config.js` 中配置了正确的环境变量，或者使用 `.env` 文件。

### 3. 内存占用过高

调整 `max_memory_restart` 和 `instances` 配置，或者优化应用代码。

### 4. 日志文件过大

设置日志文件大小限制：
```javascript
{
  "out_file": "./logs/out.log",
  "error_file": "./logs/error.log",
  "log_file_size": 10000000, // 10MB
  "max_logs": 5 // 保留5个日志文件
}
```

### 5. 应用无法自动重启

检查 `autorestart` 配置，确保设置为 `true`。

### 6. 端口被占用

确保应用使用的端口没有被其他进程占用，或者修改应用端口配置。

### 7. PM2 无法启动

检查 PM2 版本是否与 Node.js 版本兼容，或者重新安装 PM2。

### 8. 应用启动后立即退出

检查应用代码是否有错误，查看日志文件获取详细信息。

### 9. 系统重启后应用没有自动启动

确保执行了 `pm2 startup` 和 `pm2 save` 命令，设置了开机自启。

### 10. 无法访问应用

检查服务器防火墙设置，确保应用端口已开放。

## 版本更新

1. 拉取最新代码：`git pull`
2. 安装依赖：`npm install`
3. 构建应用：`npm run build`
4. 重启应用：`npm run pm2:restart -- admin-web`

## 性能优化建议

1. 使用 `cluster` 模式提高应用性能
2. 合理设置 `max_memory_restart` 避免内存泄漏
3. 启用 `watch` 模式进行开发环境热重载
4. 使用 `pm2-logrotate` 插件自动管理日志
5. 定期清理日志文件和旧版本代码
6. 使用 PM2 Plus 进行详细的性能监控
7. 优化应用代码，减少资源占用
8. 合理配置服务器资源，确保应用有足够的内存和 CPU
9. 使用 CDN 加速静态资源访问
10. 启用 HTTP/2 和 HTTPS 提高传输效率

## 安全建议

1. 确保应用使用最新版本的依赖
2. 配置正确的环境变量，避免泄露敏感信息
3. 启用 HTTPS 加密传输
4. 配置合适的 CORS 策略
5. 限制访问频率，防止 DDoS 攻击
6. 定期备份应用数据和配置文件
7. 启用日志审计，监控应用活动
8. 限制应用权限，最小化安全风险
9. 定期更新 Node.js 和 PM2 版本
10. 使用防火墙限制应用端口访问

## 监控和告警

1. 使用 PM2 Plus 或 Datadog 进行应用监控
2. 配置告警规则，及时发现应用异常
3. 定期查看应用日志，分析应用状态
4. 监控服务器资源使用情况，避免资源耗尽
5. 设置应用响应时间告警，确保应用性能
6. 监控应用错误率，及时发现并修复问题

## 总结

PM2 是一个强大的 Node.js 应用进程管理工具，可以帮助你轻松部署、管理和监控应用。通过合理配置和使用 PM2，可以提高应用的可用性、可靠性和性能。

请根据实际情况调整配置文件和命令，确保应用在服务器上稳定运行。