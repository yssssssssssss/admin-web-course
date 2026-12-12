import { readHome } from '@/lib/services/homeConfig';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return readHome(request, (await params).id);
}
