import { readHome, writeHome } from '@/lib/services/homeConfig';

export function GET(request: Request) {
  return readHome(request);
}

export function POST(request: Request) {
  return writeHome(request, 'save');
}
