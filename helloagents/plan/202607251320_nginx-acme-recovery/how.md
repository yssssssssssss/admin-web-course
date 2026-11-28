# 技术设计: Nginx 证书续期保护

## 技术方案

### 核心技术
- Ubuntu systemd
- Nginx
- acme.sh TLS-ALPN 证书续期
- root crontab

### 实现要点
- 保留 TLS-ALPN，避免因公网 80 端口不可达而引入 HTTP-01、防火墙和安全组修改。
- 使用 `/usr/local/sbin/acme-renew-with-nginx-guard` 包装 `acme.sh --cron`。
- 包装脚本在 EXIT trap 中检查并启动 Nginx；无论 acme.sh 返回成功或失败都执行。
- 使用 acme.sh 的 `--install-cert` 将 OOTD 与 keway.tech 的 `Le_ReloadCmd` 更新为 `systemctl start nginx`。
- 用 acme.sh TLS-ALPN 为 keway.tech 与 www.keway.tech 签发证书并写入现有 Nginx 路径；停用失效的 Certbot timer。

## 架构决策 ADR

### ADR-001: 保留 TLS-ALPN 并增加服务恢复保护
**上下文:** OOTD 当前依赖 TLS-ALPN，前置 hook 会停止共享 Nginx；公网 80 端口不可达。keway.tech 的历史 Certbot 手工 DNS-01 配置无法自动续期。
**决策:** 使用守护包装脚本和 start 动作保护现有流程。
**理由:** 改动面最小，不改变域名验证方式和网络暴露面。
**替代方案:** 改为 HTTP-01 Webroot 验证 → 拒绝原因: 需要开放公网 80 端口并调整安全组。
**影响:** 续期日志改为保留在 `/var/log/acme-renew.log`，root crontab 只能调用包装脚本，Certbot timer 保持 disabled。

## 安全与性能
- **安全:** 不读取或输出私钥、不新增公网端口、不改变应用或数据库。
- **性能:** 续期仅在每日定时任务执行；`flock` 避免重叠运行。

## 测试与部署
- **测试:** Nginx 语法检查、脚本语法检查、维护窗口内的停止后恢复测试、本机与公网 HTTPS 检查。
- **部署:** 备份原 acme 配置和 crontab，安装脚本，更新 acme 安装动作，替换单行 cron，验证后观察下一次续期日志。
