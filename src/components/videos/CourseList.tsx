"use client";
import type { Course } from "@/types/course";

type Props = {
  courses: Course[];
};

export function CourseList({ courses }: Props) {
  if (!courses.length) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-slate-500">
        暂无课程，请先上传。
      </div>
    );
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {courses.map((course) => (
        <article
          key={course.course_id}
          className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm"
        >
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-lg font-semibold text-slate-900">
                {course.title}
              </h3>
              <p className="text-sm text-slate-500">
                {course.category || "通用"}
              </p>
            </div>
            <span className="text-xs text-slate-400">
              {course.created_at
                ? new Date(course.created_at).toLocaleDateString()
                : ""}
            </span>
        </div>
        <p className="mt-3 text-sm text-slate-600 line-clamp-3">
          {course.description || "未添加简介"}
        </p>
        <div className="mt-4 space-y-1">
          <p className="text-xs font-medium uppercase text-slate-400">
            播放地址
          </p>
          <a
            href={course.video_url || undefined}
            target="_blank"
            rel="noreferrer"
            className="block truncate text-sm text-blue-600"
          >
            {course.video_url || "未设置"}
          </a>
        </div>
        <div className="mt-4 space-y-1 text-xs text-slate-500">
          <p>
            FileId：{" "}
            <span className="font-mono">
              {course.vod_file_id || "未同步"}
            </span>
          </p>
          <p>转码状态：{course.transcode_status || "pending"}</p>
        </div>
      </article>
    ))}
  </div>
);
}
