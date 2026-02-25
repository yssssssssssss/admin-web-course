const settingBlocks = [
  {
    title: "预览与设备",
    items: ["默认设备尺寸（小程序 / iPhone）", "预览刷新策略", "示例数据填充开关"],
  },
  {
    title: "存储与上传",
    items: ["Supabase Storage 桶选择", "上传大小限制", "图片压缩策略"],
  },
  {
    title: "权限与角色",
    items: ["管理员 / 编辑 / 访客", "删除/驳回操作仅管理员", "角色映射表 user_roles"],
  },
  {
    title: "接口与环境",
    items: ["Supabase 项目 URL/Key", "Tencent VOD 相关配置保留", "API 速率与错误提示"],
  },
];

export default function SettingsPage() {
  return (
    <div className="space-y-4">
      <section className="glass-panel shadow-border p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="pill text-xs">Settings / 配置</p>
            <h1 className="text-2xl font-semibold text-white">全局配置</h1>
            <p className="text-sm text-muted">存储桶、权限、预览与环境变量的占位面板。</p>
          </div>
          <div className="rounded-xl bg-white/5 px-4 py-2 text-sm text-muted">后续接入表单与 API</div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2">
        {settingBlocks.map((block) => (
          <div key={block.title} className="glass-panel shadow-border space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-white">{block.title}</h2>
              <span className="pill text-[11px]">待接入</span>
            </div>
            <ul className="space-y-1 text-sm text-muted">
              {block.items.map((item) => (
                <li key={item} className="flex items-center gap-2">
                  <span className="h-1.5 w-1.5 rounded-full bg-white/50" />
                  {item}
                </li>
              ))}
            </ul>
            <div className="rounded-2xl border p-3" style={{ borderColor: "var(--border)" }}>
              <p className="text-xs text-muted">表单与保存按钮留位，接入 Supabase 后写入配置表。</p>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}