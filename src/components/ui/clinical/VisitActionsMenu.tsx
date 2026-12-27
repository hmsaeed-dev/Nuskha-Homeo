"use client";

import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  Copy,
  MoreHorizontal,
  Printer,
} from "lucide-react";
import { PastVisit, Patient } from "@/types";
import { useSettingsContext } from "@/context/SettingsContext";
import { playUiCue } from "@/utils/sound";
import { copyVisitPrescription, printPrescription } from "@/utils/print";
import {
  enterTransition,
  fadeAnimate,
  fadeInitial,
  menuExit,
  scaleAnimate,
  scaleInitial,
} from "@/lib/motion";

/** How long the menu waits after the mouse leaves, so it can be reached. */
const HOVER_CLOSE_DELAY_MS = 300;

interface VisitActionsMenuProps {
  visit: PastVisit;
  patient: Patient;
}

interface Action {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  run: () => void;
}

/**
 * A single, reusable actions affordance for a history card. Kept visible at
 * rest (rather than hover-only) so keyboard and touch users can discover it.
 */
export const VisitActionsMenu: React.FC<VisitActionsMenuProps> = ({
  visit,
  patient,
}) => {
  // Hovering previews the menu; a click keeps it open until it is dismissed.
  const [openedBy, setOpenedBy] = useState<"hover" | "click" | null>(null);
  const isOpen = openedBy !== null;
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const { audioChimeEnabled, clinicConfig } = useSettingsContext();
  const shouldReduceMotion = useReducedMotion() ?? false;

  const cancelClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  };
  const close = () => {
    cancelClose();
    setOpenedBy(null);
  };

  useEffect(() => cancelClose, []);

  // Only a click moves focus, so passing the mouse over never interrupts typing.
  useEffect(() => {
    if (openedBy !== "click") return;
    containerRef.current
      ?.querySelector<HTMLButtonElement>('[role="menuitem"]')
      ?.focus();
  }, [openedBy]);

  useEffect(() => {
    if (!isOpen) return;

    const handlePointer = (event: MouseEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) {
        setOpenedBy(null);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        setOpenedBy(null);
        if (containerRef.current?.contains(document.activeElement)) {
          triggerRef.current?.focus();
        }
      }
    };

    document.addEventListener("mousedown", handlePointer);
    document.addEventListener("keydown", handleKey, true);
    return () => {
      document.removeEventListener("mousedown", handlePointer);
      document.removeEventListener("keydown", handleKey, true);
    };
  }, [isOpen]);

  const handleCopy = async () => {
    const copied = await copyVisitPrescription(visit);
    playUiCue(copied ? "save" : "error", audioChimeEnabled);
  };

  const actions: Action[] = [
    {
      id: "copy",
      label: "Copy prescription",
      icon: Copy,
      run: () => void handleCopy(),
    },
    {
      id: "print",
      label: "Print prescription",
      icon: Printer,
      run: () => printPrescription(patient, visit, clinicConfig),
    },
  ];

  return (
		<div
			ref={containerRef}
			className="relative shrink-0"
			onMouseEnter={() => {
				cancelClose();
				setOpenedBy((current) => current ?? "hover");
			}}
			onMouseLeave={() => {
				cancelClose();
				closeTimerRef.current = setTimeout(
					() =>
						setOpenedBy((current) =>
							current === "hover" ? null : current,
						),
					HOVER_CLOSE_DELAY_MS,
				);
			}}
			onClick={(e) => e.stopPropagation()}
		>
			<button
				ref={triggerRef}
				type="button"
				aria-label="Visit actions"
				aria-haspopup="menu"
				aria-expanded={isOpen}
				onClick={() =>
					setOpenedBy((current) =>
						current === "click" ? null : "click",
					)
				}
				onKeyDown={(event) => {
					if (event.key === "Enter" || event.key === " ") {
						event.stopPropagation();
					}
				}}
				className="w-8 h-8 -mt-1 -mr-1 grid place-items-center rounded-lg text-content-secondary hover:text-brand-primary hover:bg-brand-surface transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
			>
				<MoreHorizontal className="w-4 h-4" />
			</button>

			<AnimatePresence>
				{isOpen && (
					<motion.div
						key="visit-actions-menu"
						role="menu"
						aria-label="Visit actions"
						className="absolute right-0 top-full mt-1 z-30 w-48 rounded-xl border border-border-subtle bg-white p-1 shadow-lg"
						initial={
							shouldReduceMotion ? fadeInitial : scaleInitial
						}
						animate={
							shouldReduceMotion ? fadeAnimate : scaleAnimate
						}
						exit={
							shouldReduceMotion
								? { opacity: 0, transition: { duration: 0 } }
								: menuExit
						}
						transition={
							shouldReduceMotion
								? { duration: 0 }
								: enterTransition
						}
						onClick={(e) => e.stopPropagation()}
						onKeyDown={(event) => {
							if (
								event.key !== "ArrowDown" &&
								event.key !== "ArrowUp"
							)
								return;
							event.preventDefault();
							const items = Array.from(
								containerRef.current?.querySelectorAll<HTMLButtonElement>(
									'[role="menuitem"]',
								) ?? [],
							);
							if (items.length === 0) return;
							const currentIndex = items.indexOf(
								document.activeElement as HTMLButtonElement,
							);
							const step = event.key === "ArrowDown" ? 1 : -1;
							const nextIndex =
								currentIndex === -1
									? 0
									: (currentIndex +
											step +
											items.length) %
										items.length;
							items[nextIndex]?.focus();
						}}
					>
						{actions.map((action) => {
							const Icon = action.icon;
							return (
								<button
									key={action.id}
									type="button"
									role="menuitem"
									onClick={() => {
										action.run();
										close();
									}}
									className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-semibold text-content-primary hover:bg-brand-surface hover:text-brand-primary transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-primary"
								>
									<Icon className="w-3.5 h-3.5 shrink-0" />
									{action.label}
								</button>
							);
						})}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
  );
};
