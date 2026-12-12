import { learningProgressResponse } from '@/lib/learning-progress-admin';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ courseId: string; userId: string }> },
) {
  const { courseId, userId } = await params;
  return learningProgressResponse(request, courseId, userId);
}
