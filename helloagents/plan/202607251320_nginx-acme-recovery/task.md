# 任务清单: Nginx 证书续期保护

目录: `helloagents/plan/202607251320_nginx-acme-recovery/`

---

## 1. 生产基线与备份
- [√] 1.1 检查 Nginx 状态、配置语法和 `https://keway.tech/`，验证 why.md#需求-证书续期不影响网站可用性-场景-续期后的服务恢复
- [√] 1.2 备份 OOTD acme.sh 域名配置、keway.tech Certbot 续期配置与 root crontab，依赖 1.1

## 2. 续期保护
- [√] 2.1 在 `/usr/local/sbin/acme-renew-with-nginx-guard` 创建带 EXIT trap 的 root 专用包装脚本，依赖 1.2
- [√] 2.2 使用 acme.sh `--install-cert` 将 OOTD 的 reload 动作改为 `systemctl start nginx`，依赖 1.2
- [√] 2.3 将 root crontab 中的 acme.sh 任务改为调用包装脚本并写入 `/var/log/acme-renew.log`，依赖 2.1 和 2.2
- [√] 2.4 使用 TLS-ALPN 为 keway.tech 和 www.keway.tech 签发证书，写入 Nginx 现有路径并停用失效的 Certbot timer，依赖 2.1

## 3. 验证与回滚
- [√] 3.1 执行 Nginx 和脚本语法检查，验证 why.md#需求-证书续期不影响网站可用性-场景-续期后的服务恢复，依赖 2.3
- [√] 3.2 在维护窗口执行受控停止后恢复测试，确认 Nginx 最终为 active，依赖 3.1
- [√] 3.3 从公网验证 `keway.tech` 与 OOTD HTTPS 响应，依赖 3.2

## 4. 安全检查
- [√] 4.1 检查计划未输出证书私钥、未开放公网 80 端口、未改动应用和数据库。

## 5. 文档更新
- [√] 5.1 更新 `docs/UBUNTU_DEPLOYMENT_GUIDE.md`，记录续期守护脚本、日志位置、状态检查和回滚路径，依赖 3.3

## 执行总结

- 2026-07-30 已恢复 keway.tech 和 www.keway.tech 的有效 Let's Encrypt 证书，有效期至 2026-10-28。
- 续期统一由 acme.sh 处理；DNS API 自动化未配置，TLS-ALPN 仍会在续期窗口短暂停止 Nginx，但包装脚本会保证恢复。
