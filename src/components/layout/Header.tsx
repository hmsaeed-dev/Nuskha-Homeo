'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { BookOpen, ChartColumn, Settings, Stethoscope, UserRoundPlus, Users } from 'lucide-react';
import { Button, FOCUS_RING } from '@/components/ui/Button';
import { useSettingsContext } from '@/context/SettingsContext';
import { getClinicName } from '@/config/clinic.config';
import { PRODUCT } from '../../../desktop/product';

const PAGES = [
  { href: '/', label: 'OPD', shortcut: 'F1', icon: Stethoscope },
  { href: '/register', label: 'Analytics', shortcut: 'F3', icon: ChartColumn },
  { href: '/medicines', label: 'Medicines', shortcut: 'F7', icon: BookOpen },
] as const;

interface HeaderProps {
  /** Left out on OPD, where the search bar has its own New Patient button. */
  onOpenNewPatient?: () => void;
  todayCount: number;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenNewPatient,
  todayCount,
}) => {
  const pathname = usePathname();
  const { clinicConfig, openSettings } = useSettingsContext();

  return (
		<header className="sticky top-0 z-30 mx-4 sm:mx-5 lg:mx-6 mt-3 rounded-2xl bg-white shadow-xs px-3 sm:px-6 min-h-17 flex flex-col justify-center">
			<div className="flex items-center justify-between gap-2 sm:gap-4">
				{/* The software's name is fixed; the clinic's own name sits below it. */}
				<div className="flex items-center flex-1 justify-start min-w-0">
					<Link href="/" className={`flex items-center gap-3 rounded-xl ${FOCUS_RING}`}>
						<div className="w-10 h-10 flex items-center justify-center shrink-0">
							<Image
								src="/logos/nuskha-logomark-full-color.svg"
								alt={PRODUCT.name}
								width={40}
								height={40}
								className="w-10 h-10 object-contain"
								priority
							/>
						</div>
						<div className="hidden sm:flex flex-col">
							<div className="flex items-center gap-2">
								<span className="font-display text-xl font-bold text-content-primary leading-none tracking-tight">
									{PRODUCT.name}
								</span>
							</div>
							<span className="text-xs text-content-secondary mt-0.5">
								{getClinicName(clinicConfig)}
							</span>
						</div>
					</Link>
				</div>

				<nav
					aria-label="Primary navigation"
					className="flex items-center justify-center shrink-0 gap-0.5 sm:gap-1.5"
				>
					{PAGES.map(({ href, label, shortcut, icon: Icon }) => (
						<Link
							key={href}
							href={href}
							aria-label={label}
							aria-current={pathname === href ? "page" : undefined}
							title={`${label} (${shortcut})`}
							className={`h-10 inline-flex items-center gap-2 px-2.5 lg:px-4 rounded-xl text-sm font-bold transition-colors ${FOCUS_RING} ${
								pathname === href
									? "bg-brand-primary-container text-brand-primary-dark"
									: "text-content-secondary hover:bg-brand-surface"
							}`}
						>
							<Icon className="w-4 h-4" />
							<span className="hidden lg:inline">{label}</span>
						</Link>
					))}
				</nav>

				<div className="flex items-center flex-1 justify-end gap-1.5 sm:gap-3">
					<span className="hidden sm:flex shrink-0 whitespace-nowrap items-center gap-2 text-content-secondary text-sm font-semibold tabular-nums">
						<Users className="w-4 h-4" />
						{todayCount} {todayCount === 1 ? "visitor" : "visitors"} today
					</span>

					<button
						type="button"
						onClick={() => openSettings("shortcuts")}
						aria-label="Settings and shortcuts"
						title="Settings and shortcuts (?)"
						className={`w-10 h-10 shrink-0 grid place-items-center rounded-xl text-brand-primary hover:bg-brand-surface transition-colors cursor-pointer ${FOCUS_RING}`}
					>
						<Settings className="w-5 h-5" />
					</button>

					{onOpenNewPatient && (
						<Button
							variant="primary"
							onClick={onOpenNewPatient}
							aria-label="New Patient"
							title="Register a new patient (F2)"
							className="max-xl:px-3"
						>
							<UserRoundPlus className="w-5 h-5" />
							<span className="hidden xl:inline">New Patient</span>
						</Button>
					)}
				</div>
			</div>
		</header>
  );
};
