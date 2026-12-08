'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function LegacyProcedureSuppliesRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace('/medical/requests');
  }, [router]);
  return null;
}
