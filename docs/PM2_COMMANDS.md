# PM2 手动运行项目到8004端口 - Ubuntu命令

## 1. 进入项目目录
```bash
cd /path/to/your/project
```

## 2. 运行项目到8004端口
### 使用npm start（推荐，Next.js标准启动方式）
```bash
pm run build && pm2 start npm --name "admin-web" -- run start -- --port 8004
```

### 或者直接设置环境变量
```bash
pm run build && PORT=8004 pm2 start npm --name "admin-web" -- run start
```

## 3. 常用PM2管理命令

### 查看运行状态
```bash
pm run build && pm2 list
```

### 查看日志
```bash
pm run build && pm2 logs admin-web
```

### 查看实时日志（带时间戳）
```bash
pm run build && pm2 logs admin-web --timestamp
```

### 停止项目
```bash
npm run build && pm2 stop admin-web
```

### 重启项目
```bash
npm run build && pm2 restart admin-web
```

### 删除项目
```bash
npm run build && pm2 delete admin-web
```

### 查看项目详情
```bash
npm run build && pm2 show admin-web
```

## 4. 设置PM2开机自启
```bash
npm run build && pm2 startup
npm run build && pm2 save
```

## 5. 监控PM2进程
```bash
npm run build && pm2 monit
```

## 6. 注意事项

1. 确保项目已经构建完成（`npm run build`）
2. 替换`/path/to/your/project`为实际项目路径
3. 如果遇到端口被占用，可使用`lsof -i :8004`查看占用进程，然后使用`kill <PID>`终止
4. 可以通过`pm2 ecosystem`生成生态配置文件，方便后续管理

## 7. 完整操作流程示例
```bash
# 1. 进入项目目录
cd /path/to/your/project

# 2. 构建项目
npm run build

# 3. 启动项目到8004端口
pm run build && PORT=8004 pm2 start npm --name "admin-web" -- run start

# 4. 设置开机自启
npm run build && pm2 startup
npm run build && pm2 save

# 5. 验证运行状态
npm run build && pm2 list
```

## 8. 查看项目是否成功运行
```bash
curl -I http://localhost:8004
```

如果返回`HTTP/1.1 200 OK`或类似成功状态码，则表示项目已成功运行在8004端口。