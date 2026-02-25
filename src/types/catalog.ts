export type CourseMeta = {
  id: string
  owner_id: string
  title: string
  description?: string | null
  cover_image?: string | null
  category?: string | null
  space_id?: string | null
  created_at?: string | null
}

export type CourseChapter = {
  id: string
  course_id: string
  title: string
  category_id?: string | null
  chapter_number?: number | null
  created_at?: string | null
}

export type CourseLesson = {
  id: string
  course_id: string
  chapter_id?: string | null
  title: string
  description?: string | null
  cover_image?: string | null
  video_url?: string | null
  duration?: number | null
  vod_file_id?: string | null
  transcode_status?: string | null
  created_at?: string | null
}