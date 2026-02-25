import { HomeConfigClient } from "./HomeConfigClient";

export default function HomePage() {
  return (
    <div className="space-y-4">
      <section className="glass-panel shadow-border p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            {/* <p className="pill text-xs ">Home / 官网</p> */}
            <h1 className="text-2xl font-semibold text-white">官网参数配置</h1>
            <p className="text-sm text-muted hidden">
              左侧配置项与现有 home-config.vue 对齐，右侧预览模拟小程序页面。
            </p>
          </div>
          <div className="rounded-xl bg-white/5 px-4 py-2 text-sm text-muted">
            实时预览 · 设备切换
          </div>
        </div>
      </section>

      <HomeConfigClient />
    </div>
  );
}
