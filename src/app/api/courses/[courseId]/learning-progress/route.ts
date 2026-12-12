import { learningProgressResponse } from '@/lib/learning-progress-admin';

export async function GET(request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  return learningProgressResponse(request, (await params).courseId, null);
}
