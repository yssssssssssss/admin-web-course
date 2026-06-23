import { redirect } from 'next/navigation';
import { canAccessWechatAuthorizations } from '@/lib/feature-access';
import { getSessionUser } from '@/lib/server-session';
import { WechatAuthorizationsClient } from './WechatAuthorizationsClient';

export default async function WechatAuthorizationsPage() {
  const session = await getSessionUser();
  if (!session) {
    redirect('/login');
  }

  if (!canAccessWechatAuthorizations(session)) {
    redirect('/home');
  }

  return <WechatAuthorizationsClient />;
}
