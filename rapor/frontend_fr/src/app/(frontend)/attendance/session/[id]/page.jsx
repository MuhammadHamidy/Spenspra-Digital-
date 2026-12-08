'use client';

import { useParams } from 'next/navigation';
import KesiswaanRedirectPage from '@/components/KesiswaanRedirectPage';

export default function AttendanceSessionRedirectPage() {
  const params = useParams();
  const id = params?.id ? encodeURIComponent(String(params.id)) : '';
  const targetPath = id ? `/attendance/session/${id}` : '/attendance';
  return <KesiswaanRedirectPage targetPath={targetPath} title="Sesi Scanner QR Dipindahkan ke Kesiswaan" />;
}
