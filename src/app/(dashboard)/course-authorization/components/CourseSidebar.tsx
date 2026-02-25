import React from 'react';

// 定义课程数据类型
interface Course {
  course_id: string;
  title: string;
  description?: string;
  cover_image?: string | null;
  created_at: string;
  owner_id: string;
  onshow?: boolean;
}

// 定义组件属性类型
interface CourseSidebarProps {
  courses: Course[];
  activeTab: string;
  onTabChange: (courseId: string) => void;
}

/**
 * 课程侧边栏组件
 * 显示所有专栏课程，支持课程选择和切换
 */
export const CourseSidebar: React.FC<CourseSidebarProps> = ({ courses, activeTab, onTabChange }) => {
  return (
    <aside className="glass-panel shadow-border rounded-lg overflow-hidden border-r border-white/5 p-4 space-y-2 h-full">
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-medium text-white">我的课程</span>
      </div>
      {courses.length > 0 ? (
        <ul className="space-y-1">
          {courses.map(course => (
            <li
              key={course.course_id}
              className={`rounded-md p-2 cursor-pointer transition-all duration-200 ${activeTab === course.course_id ? 'bg-primary/10 border border-primary/20' : 'hover:bg-white/5 border border-transparent'}`}
              onClick={() => onTabChange(course.course_id)}
            >
              <div className="text-sm text-white truncate">{course.title}</div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="text-sm text-white/60 py-4">暂无课程</div>
      )}
    </aside>
  );
};
