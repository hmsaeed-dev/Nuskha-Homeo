'use client';

import React, { useState } from 'react';
import { MotionConfig } from 'motion/react';
import { usePathname, useRouter } from 'next/navigation';
import { PatientsProvider, usePatientsContext } from '@/context/PatientsContext';
import { ConsultationDraftsProvider } from '@/context/ConsultationDraftsContext';
import { SettingsProvider, useSettingsContext } from '@/context/SettingsContext';
import { Header, pagePosition } from '@/components/layout/Header';
import { NewPatientDrawer } from '@/components/patients/NewPatientDrawer';
import { SettingsModal } from '@/components/settings/SettingsModal';
import { useKeyboardShortcuts } from '@/hooks/useKeyboardShortcuts';

function AppShellInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    isNewPatientOpen,
    registrationRequest,
    openNewPatient,
    closeNewPatient,
    registerPatient,
    searchQuery,
    setSearchQuery,
    setFocusedVisitId,
    todayCount,
  } = usePatientsContext();

  const { openSettings } = useSettingsContext();

  // A page comes in from the side its tab is on.
  const [arrival, setArrival] = useState({ pathname, shift: 0 });
  if (arrival.pathname !== pathname) {
    const direction = Math.sign(pagePosition(pathname) - pagePosition(arrival.pathname));
    setArrival({ pathname, shift: direction * 8 });
  }

  const isOpd = pathname === '/';
  // On OPD, whatever is in the search bar becomes the starting point.
  const startRegistration = () => openNewPatient(isOpd ? searchQuery : '');

  // Registering leads straight into the consultation, from any page.
  const handleRegister: typeof registerPatient = async (data) => {
    const patient = await registerPatient(data);
    setSearchQuery('');
    setFocusedVisitId(null);
    window.scrollTo({ top: 0 });
    if (!isOpd) router.push('/');
    return patient;
  };

  // Global Page & Modal Keyboard Navigation
  useKeyboardShortcuts({
    onOpenNewPatient: startRegistration,
    onOpenSettings: () => openSettings('shortcuts'),
    onSelectTab: (tab) => {
      if (tab === 'opd') {
        router.push('/');
      } else if (tab === 'analytics') {
        router.push('/register');
      } else if (tab === 'medicines') {
        router.push('/medicines');
      }
    },
  });

  return (
    <div className="min-h-screen w-full max-w-[1600px] mx-auto flex flex-col text-content-primary">
      {/* Top Application Shell Header */}
      <Header
        onOpenNewPatient={isOpd ? undefined : startRegistration}
        todayCount={todayCount}
      />

      {/* Main Page Content, keyed by route for a soft enter transition. Clipped
          sideways so the shift never brings up a scrollbar. */}
      <div className="flex-1 flex flex-col overflow-x-clip">
        <div
          key={pathname}
          className="page-enter flex flex-1 flex-col"
          style={{ '--page-shift': `${arrival.shift}px` } as React.CSSProperties}
        >
          {children}
        </div>
      </div>

      {/* Patient registration (F2 on any page) */}
      <NewPatientDrawer
        isOpen={isNewPatientOpen}
        request={registrationRequest}
        onClose={closeNewPatient}
        onRegisterPatient={handleRegister}
        nextDailyToken={todayCount + 1}
      />

      {/* Shortcuts Guide & Clinic Settings Modal (Active on any page via ?) */}
      <SettingsModal />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <SettingsProvider>
        <PatientsProvider>
          <ConsultationDraftsProvider>
            <AppShellInner>{children}</AppShellInner>
          </ConsultationDraftsProvider>
        </PatientsProvider>
      </SettingsProvider>
    </MotionConfig>
  );
}
