import { redirect } from 'next/navigation';

export default async function LegacyTatibRedirect({ searchParams }) {
  const params = await searchParams;
  const tab = typeof params?.tab === 'string' ? `?tab=${encodeURIComponent(params.tab)}` : '';
  redirect(`/ketertiban${tab}`);
}
