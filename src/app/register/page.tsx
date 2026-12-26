'use client';

import React, { Suspense } from 'react';
import { useRouter } from 'next/navigation';
import { DailyRegisterView } from '@/components/register/DailyRegisterView';
import { usePatientsContext } from '@/context/PatientsContext';

function RegisterContent() {
  const router = useRouter();
  const { setSelectedPatientId, setFocusedVisitId } = usePatientsContext();

  const handleOpenVisit = (patientId: string, visitId: string) => {
    setSelectedPatientId(patientId);
    setFocusedVisitId(visitId);
    router.push('/');
  };

  return <DailyRegisterView onOpenVisit={handleOpenVisit} />;
}

export default function RegisterPage() {
  return (
    <main className="content-reveal flex-1 p-4 sm:p-5 lg:p-6 max-w-7xl w-full mx-auto">
      <Suspense fallback={<div className="p-8 text-center text-xs text-content-secondary font-medium">Loading register...</div>}>
        <RegisterContent />
      </Suspense>
    </main>
  );
}
