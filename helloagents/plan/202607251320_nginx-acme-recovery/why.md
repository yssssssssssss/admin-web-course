# 变更提案: Nginx 证书续期保护

## 需求背景
2026-07-25，OOTD 的 acme.sh 续期任务在 TLS-ALPN 验证前停止共享 Nginx。证书续期成功后，配置的 `systemctl reload nginx` 因服务已经停止而失败，导致 `keway.tech` 无法访问。2026-07-30 又发现 `keway.tech` 的 Certbot 手工 DNS-01 续期长期失败，最终使公网证书过期。

## 变更内容
1. 为 acme.sh 定时任务增加退出保护，任何结果下均尝试恢复 Nginx。
2. 将 OOTD 和 keway.tech 证书安装后的动作配置为 start。
3. 用 acme.sh 的 TLS-ALPN 续发 keway.tech 和 www.keway.tech 证书，停用失效的 Certbot 定时器。
4. 保留续期日志、备份原配置，并记录运维验收方法。

## 影响范围
- **模块:** 生产服务器 Nginx、OOTD 和 keway.tech 证书续期任务
- **文件:** root crontab、`/usr/local/sbin/acme-renew-with-nginx-guard`、acme.sh 域名配置、Certbot timer、部署文档
- **API:** 无
- **数据:** 无

## 核心场景

### 需求: 证书续期不影响网站可用性
**模块:** 生产运维
acme.sh 运行 TLS-ALPN 续期时，Nginx 即使被验证前置操作停止，也必须在脚本退出时恢复。

#### 场景: 续期后的服务恢复
- 续期成功、失败或超时后，Nginx 均为 active。
- `keway.tech` 的公网 HTTPS 请求返回 HTTP 200。

## 风险评估
- **风险:** 修改 root crontab 和证书续期行为会影响生产入口。
- **缓解:** 先备份、先做语法检查、在维护窗口执行受控测试，并保留直接回滚命令。
