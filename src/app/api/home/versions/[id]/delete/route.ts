import { writeHome } from '@/lib/services/homeConfig';

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return writeHome(request, 'delete', (await params).id);
}
