// 课程学习进度相关的 API 契约和后台展示类型。

export type LearningProgressEvent = 'heartbeat' | 'pause' | 'ended' | 'pagehide';

export type LearningProgressReport = {
  courseId: string;
  videoId: string;
  currentTime: number;
  duration: number;
};

export type LearningProgressRecord = {
  user_id: string;
  course_id: string;
  video_id: string;
  max_progress_percent: number;
  last_position_seconds: number;
  completed: boolean;
  last_viewed_at: string | null;
};

export type LearningProgressVideo = {
  videoId: string;
  title: string;
  chapterGroup: string | null;
  chapterNumber: number | null;
  percent: number;
  completed: boolean;
  lastPositionSeconds: number;
  lastViewedAt: string | null;
};

export type LearningProgressStudentSummary = {
  userId: string;
  userName: string;
  avatarUrl: string | null;
  percent: number;
  completedVideos: number;
  totalVideos: number;
  started: boolean;
  lastViewedAt: string | null;
};
