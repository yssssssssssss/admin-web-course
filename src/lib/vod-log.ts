export function logVodEvent(event: 'upload_reserved' | 'chapter_saved' | 'notification' | 'retry_started',
  ids: {uploadId?: string; chapterId?: string; fileId?: string; taskId?: string}) {
  // Keep correlation IDs available in production without logging signed URLs or credentials.
  process.stdout.write(JSON.stringify({event, ...ids}) + '\n')
}
