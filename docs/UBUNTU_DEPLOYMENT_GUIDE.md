# Ubuntu 服务器 Next.js 项目部署手册 

## 1. 环境准备 
- 确保目标服务器已安装 Ubuntu 20.04 LTS 或更高版本操作系统 
- 确认服务器已配置基本网络环境，能够正常访问互联网 
- 安装 Node.js 18.x 或更高版本：
  ```bash
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
  ```
- 验证 Node.js 和 npm 版本：
  ```bash
  node -v
  npm -v
  ```

## 2. 代码部署 
### 2.1 项目目录准备 
- 通过 SSH 登录服务器，执行以下命令创建项目目录：
  ```bash
  sudo mkdir -p /var/www/admin-web
  sudo chown -R $USER:$USER /var/www/admin-web
  ```
- 验证目录是否创建成功：
  ```bash
  ls -ld /var/www/admin-web
  ```

### 2.2 代码上传 
- 通过 SFTP 或 SCP 工具将本地项目文件手动上传至服务器的 `/var/www/admin-web` 目录
- **重要：确保完整上传以下关键文件和目录**：
  - `src/` 目录（包含所有源代码文件）
  - `public/` 目录（静态资源）
  - `package.json` 和 `package-lock.json`
  - `next.config.ts`（Next.js配置文件）
  - `tsconfig.json`（TypeScript配置文件）
  - `.env.production`（环境变量文件）
- 上传完成后，通过 SSH 登录服务器，验证文件完整性：
  ```bash
  ls -l /var/www/admin-web
  # 特别检查src目录是否存在且完整
  ls -la src/
  ```

### 2.3 环境变量配置
- 创建 `.env.production` 文件，配置生产环境变量：
  ```bash
  cd /var/www/admin-web
  nano .env.production
  ```
- 配置以下必要的环境变量（根据实际情况填写）：
  ```
  # Supabase 配置
  NEXT_PUBLIC_SUPABASE_URL=your_supabase_url
  NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
  SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key

  # Tencent Cloud VOD 配置
  TENCENT_SECRET_ID=your_secret_id
  TENCENT_SECRET_KEY=your_secret_key
  TENCENT_VOD_REGION=your_region
  ```

### 2.4 项目依赖安装与构建
- 进入项目目录：
  ```bash
  cd /var/www/admin-web
  ```
- 安装项目依赖：
  ```bash
  npm install
  ```
- 执行构建命令：
  ```bash
  npm run build
  ```

> 重要提示：确保你已经上传了完整的项目结构，包括`src`目录或`app`目录（Next.js 13+ App Router）

```bash
# 确保src或app目录存在且完整
ls -la src app 2>/dev/null || echo "目录不存在"
```

### 常见问题排查

#### 错误：Couldn't find any `pages` or `app` directory

如果出现这个错误，通常是因为缺少`src`目录或`app`目录。请执行以下操作：

```bash
# 检查目录结构
ls -la

# 如果缺少必要目录，创建并上传源代码
mkdir -p src/app  # 根据项目结构创建必要目录
# 使用SFTP或其他方式上传相应目录的所有内容
```

#### 错误：Module not found (模块找不到)

如果出现类似`Module not found: Can't resolve '@/components/auth/LoginForm'`的错误，这表明缺少相关的组件或库文件。请执行以下操作：

```bash
# 检查src目录是否完整
ls -la src/
ls -la src/components/
ls -la src/lib/

# 确保所有必要的子目录和文件都存在
ls -la src/components/auth/
ls -la src/components/videos/
ls -la src/lib/

# 如果缺少某些文件或目录，请重新上传完整的src目录
# 确保上传时保留完整的目录结构
```

**修复步骤**：
1. 在本地环境中验证所有文件是否存在
2. 使用SFTP/SCP工具重新上传整个`src`目录
3. 确保上传过程中没有错误或中断
4. 上传完成后，再次检查服务器上的目录结构
5. 重新尝试构建：`npm run build`

#### 快速部署方案（使用预构建文件）

如果你不想在服务器上构建项目，可以使用本地预构建的文件：

```bash
# 在本地构建项目
npm run build

# 上传以下文件到服务器（确保目录结构一致）
# - .next/ (构建输出目录)
# - public/ (静态资源目录)
# - package.json
# - package-lock.json
# - .env.production (环境变量)
# - next.config.js 或 next.config.ts

# 在服务器上只需要安装依赖并启动
npm install --production
npm start
```

> **注意**：如果你计划在服务器上运行构建命令，**必须**上传完整的`src`目录及其所有子文件。快速部署方案只适用于直接使用预构建文件的情况。

## 3. PM2 进程管理配置 
### 3.1 PM2 安装 
- 安装 PM2：
  ```bash
  sudo npm install -g pm2
  ```
- 验证 PM2 是否安装成功：
  ```bash
  pm2 --version
  ```

### 3.2 项目启动配置 
- 在项目根目录创建 PM2 配置文件：
  ```bash
  nano ecosystem.config.js
  ```
- 配置文件内容（适用于 Next.js 项目）：
  ```javascript 
  module.exports = {
    apps: [{
      name: "admin-web",
      script: "npm",
      args: "run start",
      instances: "max",
      exec_mode: "cluster",
      env: {
        NODE_ENV: "production"
      },
      log_date_format: "YYYY-MM-DD HH:mm:ss",
      error_file: "./logs/err.log",
      out_file: "./logs/out.log",
      merge_logs: true,
      autorestart: true
    }]
  };
  ```
- 创建日志目录：
  ```bash
  mkdir -p ./logs
  ```

### 3.3 使用 PM2 启动项目 
- 通过配置文件启动项目：
  ```bash
  pm2 start ecosystem.config.js
  ```
- 设置 PM2 开机自启，并按照提示执行生成的命令：
  ```bash
  pm2 startup
  ```
- 保存当前 PM2 进程状态：
  ```bash
  pm2 save
  ```
- 验证项目是否启动成功：
  ```bash
  pm2 list
  ```
  确保项目状态为 "online"

### 3.4 PM2 常用管理命令 
- 查看项目日志：
  ```bash
  pm2 logs admin-web
  ```
- 重启项目：
  ```bash
  pm2 restart admin-web
  ```
- 停止项目：
  ```bash
  pm2 stop admin-web
  ```
- 监控项目资源使用：
  ```bash
  pm2 monit
  ```

## 4. NGINX 配置 
### 4.1 NGINX 安装 
- 安装 NGINX：
  ```bash
  sudo apt update && sudo apt install nginx
  ```
- 验证 NGINX 是否安装成功并启动：
  ```bash
  sudo systemctl status nginx
  ```

### 4.2 NGINX 反向代理配置 
- 创建项目 NGINX 配置文件：
  ```bash
  sudo nano /etc/nginx/sites-available/admin-web
  ```
- 配置文件内容（指向 Next.js 默认端口 3000）：
  ```nginx 
  server {
    listen 80;
    server_name your_domain.com;  # 替换为实际域名或服务器 IP

    location / {
      proxy_pass http://localhost:3000;
      proxy_http_version 1.1;
      proxy_set_header Upgrade $http_upgrade;
      proxy_set_header Connection 'upgrade';
      proxy_set_header Host $host;
      proxy_cache_bypass $http_upgrade;
      proxy_set_header X-Real-IP $remote_addr;
      proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
      proxy_set_header X-Forwarded-Proto $scheme;
    }

    access_log /var/log/nginx/admin-web-access.log;
    error_log /var/log/nginx/admin-web-error.log;
  }
  ```
- 启用站点配置：
  ```bash
  sudo ln -s /etc/nginx/sites-available/admin-web /etc/nginx/sites-enabled/
  ```
- 测试 NGINX 配置是否有误：
  ```bash
  sudo nginx -t
  ```
- 重启 NGINX 服务：
  ```bash
  sudo systemctl restart nginx
  ```

## 5. SSL 证书配置
### 5.1 当前生产证书管理
- `keway.tech`、`www.keway.tech` 和 `ootd.ysssss.online` 由 root 用户的 acme.sh 管理。
- 续期使用 TLS-ALPN 验证；验证前会暂时释放 443 端口，因此必须通过 `/usr/local/sbin/acme-renew-with-nginx-guard` 运行。
- root crontab 的唯一续期入口为：
  ```cron
  56 6 * * * flock -n /tmp/acme-nginx-renew.lock /usr/local/sbin/acme-renew-with-nginx-guard >> /var/log/acme-renew.log 2>&1
  ```
- `certbot.timer` 已停用。历史 Certbot 配置使用不可自动化的手工 DNS-01 验证，禁止重新启用定时续期或执行 `certbot renew`。

### 5.2 SSL 配置验证
- 检查 Nginx、证书和公网入口：
  ```bash
  sudo systemctl is-active nginx
  sudo openssl x509 -in /etc/letsencrypt/live/keway.tech/fullchain.pem -noout -dates
  curl -fsSI https://keway.tech/login
  ```
- 查看下一次续期或失败原因：
  ```bash
  sudo tail -n 100 /var/log/acme-renew.log
  ```
- 若续期后网站无法访问，先执行 `sudo systemctl start nginx`，再检查 `/var/log/acme-renew.log` 和 `sudo journalctl -u nginx -n 100 --no-pager`。

## 6. 项目特性配置说明

### 6.1 Supabase 配置
- 确保已在 `.env.production` 中配置了以下 Supabase 环境变量：
  - NEXT_PUBLIC_SUPABASE_URL
  - NEXT_PUBLIC_SUPABASE_ANON_KEY
  - SUPABASE_SERVICE_ROLE_KEY
- 这些变量将用于连接 Supabase 数据库和进行认证

### 6.2 Tencent Cloud VOD 配置
- 确保已在 `.env.production` 中配置了以下腾讯云点播环境变量：
  - TENCENT_SECRET_ID
  - TENCENT_SECRET_KEY
  - TENCENT_VOD_REGION
- 这些变量将用于视频上传、转码和播放功能

## 7. 部署验证与维护 
### 7.1 项目访问验证 
- 通过服务器 IP 或域名访问项目，验证是否能正常访问
- 检查项目各项功能是否正常运行，特别是视频上传和管理功能

### 7.2 日常维护 
- 定期查看项目日志：
  ```bash
  pm2 logs admin-web
  ```
- 定期更新项目代码时，执行以下步骤：
  1. 上传新代码至服务器
  2. 进入项目目录：`cd /var/www/admin-web`
  3. 更新环境变量（如需要）：编辑 `.env.production`
  4. 安装新依赖：`npm install`
  5. 构建项目：`npm run build`
  6. 重启 PM2 进程：`pm2 restart admin-web`
  7. 验证项目是否正常运行：`pm2 logs admin-web`

### 7.3 故障排查 
- 如项目无法访问，依次检查：
  1. PM2 进程状态：`pm2 list`
  2. 项目日志：`pm2 logs admin-web`
  3. NGINX 状态：`sudo systemctl status nginx`
  4. NGINX 日志：`sudo tail -f /var/log/nginx/admin-web-error.log`
  5. 服务器防火墙设置：`sudo ufw status`
  6. 检查环境变量配置：`cat .env.production`

## 8. 性能优化建议

### 8.1 Next.js 性能优化
- 确保已启用静态生成和服务器端渲染
- 配置适当的缓存策略
- 优化图片和视频资源

### 8.2 服务器性能优化
- 根据服务器资源调整 PM2 实例数量
- 配置适当的 NGINX 缓存
- 监控服务器资源使用情况，及时调整配置

本部署手册专门针对 Next.js + Supabase + Tencent Cloud VOD 技术栈的项目定制，涵盖了从环境准备到项目部署、进程管理、Web 服务器配置及 SSL 证书配置的完整流程。

### 课程权限和视频上传升级

1. 在测试数据库按文件名顺序执行 `migration/sql/` 下的 001、002、003 脚本。确认后在目标数据库执行同一版本。视频迁移保留历史任务编号，并回填可识别的数字文件编号。
2. 在点播应用配置 3.0 HTTP 回调，启用「视频上传完成」与「任务流状态变更」。通过腾讯云 ModifyEventConfig 配置 SignKey，在服务端设置同值的 `TENCENT_VOD_CALLBACK_SIGN_KEY`。签名错误的通知会返回 403。
3. 保持现有 `JWT_SECRET`。只有旧版未签名会话的账号需重新登录。密码哈希写入默认关闭，确认所有共享账号库的服务均能识别 scrypt-v1，且 users.user_code 可保存 171 个字符后，再设置 `MIGRATE_LOGIN_PASSWORDS=true`。切换后旧账号在成功登录时逐个迁移。回退应用时须保留哈希验证能力。
4. 在干净检出运行 `npm ci`、`npm test` 和 `npm run build`，通过后设置目标 `HOST`，运行 `npm run deploy:prod`。服务器继续提供自己的环境配置。
5. 用独立测试课程检查跨小程序权限、保存失败后刷新重试及转码回调。排查时通过上传编号关联 vod_uploads.id、file_id、task_id 和课程章节；待保存草稿可在同一课程重新打开上传窗口恢复。
