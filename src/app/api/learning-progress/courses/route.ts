import { learningProgressResponse } from '@/lib/learning-progress-admin';

export async function GET(request: Request) {
  return learningProgressResponse(request, null, null);
}
