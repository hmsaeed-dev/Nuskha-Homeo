import React from 'react';
import { SkeletonBar, SkeletonGroup } from '@/components/ui/Skeleton';

const card = 'rounded-2xl bg-white shadow-xs p-5 sm:p-6 flex flex-col gap-4';

/** The shape of the Analytics page: figures, two charts and the register. */
export const RegisterSkeleton: React.FC = () => (
  <SkeletonGroup label="Loading analytics" className="flex flex-col gap-5">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
      {[0, 1, 2, 3].map((figure) => (
        <div key={figure} className={card}>
          <SkeletonBar className="h-4 w-1/2 rounded-full" />
          <SkeletonBar className="h-8 w-2/3 rounded-xl" />
          <SkeletonBar className="h-3 w-3/4 rounded-full" />
        </div>
      ))}
    </div>
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      <div className={`${card} lg:col-span-7`}>
        <SkeletonBar className="h-4 w-40 rounded-full" />
        <SkeletonBar className="h-64 rounded-xl" />
      </div>
      <div className={`${card} lg:col-span-5`}>
        <SkeletonBar className="h-4 w-48 rounded-full" />
        <SkeletonBar className="h-64 rounded-xl" />
      </div>
    </div>
    <div className={card}>
      {[0, 1, 2, 3].map((row) => (
        <SkeletonBar key={row} className="h-9 rounded-xl" />
      ))}
    </div>
  </SkeletonGroup>
);
