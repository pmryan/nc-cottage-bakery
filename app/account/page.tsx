import { auth } from '@/lib/auth';
import { AccountOrders } from './AccountOrders';
import { redirect } from 'next/navigation';

export default async function AccountPage() {
  const session = await auth();
  if (!session?.user?.email) {
    redirect('/login');
  }

  return <AccountOrders email={session.user.email} name={session.user.name} />;
}
