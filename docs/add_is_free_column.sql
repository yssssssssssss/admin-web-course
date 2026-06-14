-- 课程免费开关：为 courses 表新增 is_free 字段
-- 执行方式：在 Supabase Dashboard -> SQL Editor 中运行此脚本

ALTER TABLE courses ADD COLUMN IF NOT EXISTS is_free BOOLEAN DEFAULT FALSE;

-- 添加列注释
COMMENT ON COLUMN courses.is_free IS '是否免费课程，true=免费（无需授权即可观看），false=需要授权';
