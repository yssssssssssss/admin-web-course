export type Course = {
  course_id: string
  title: string
  description?: string | null
  cover_image?: string | null
  sort_number?: number | null
  video_url?: string | null
  vod_file_id?: string | null
  transcode_status?: string | null
  category?: string | null
  duration?: number | null
  created_at?: string | null
  space_id?: string | null
  owner_id?: string | null
  onshow?: boolean | null
  is_free?: boolean | null
}
