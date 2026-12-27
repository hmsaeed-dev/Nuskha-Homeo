import React from 'react';
import { SkeletonBar, SkeletonGroup } from '@/components/ui/Skeleton';

/** The shape of an open patient: banner and visits beside the consultation. */
export const PatientSkeleton: React.FC = () => (
  <SkeletonGroup
    label="Opening the patient"
    className="grid grid-cols-1 lg:grid-cols-[minmax(290px,1fr)_minmax(0,2fr)] gap-5 lg:gap-6 items-start"
  >
    <div className="flex flex-col gap-5">
      <SkeletonBar className="h-36 rounded-2xl" />
      <SkeletonBar className="h-5 w-32 rounded-full" />
      {[0, 1].map((card) => (
        <div key={card} className="rounded-2xl bg-white shadow-xs p-5 flex flex-col gap-3">
          <SkeletonBar className="h-4 w-2/5 rounded-full" />
          <SkeletonBar className="h-4 w-11/12 rounded-full" />
          <SkeletonBar className="h-4 w-3/5 rounded-full" />
        </div>
      ))}
    </div>
    <div className="hidden lg:flex rounded-2xl bg-white shadow-xs p-6 flex-col gap-6">
      <SkeletonBar className="h-6 w-40 rounded-full" />
      <SkeletonBar className="h-20 rounded-xl" />
      <SkeletonBar className="h-11 rounded-xl" />
      <SkeletonBar className="h-16 rounded-xl" />
      <SkeletonBar className="h-12 rounded-2xl" />
    </div>
  </SkeletonGroup>
);
