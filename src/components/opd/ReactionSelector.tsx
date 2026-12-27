"use client";

import React from "react";
import { ReactionType } from "@/types";
import { REACTION_ICONS } from "@/components/ui/clinical";
import { FOLLOW_UP_REACTIONS, getReactionMeta } from "@/constants/vocab";

interface ReactionSelectorProps {
	/** Null until the doctor chooses one. */
	currentReaction: ReactionType | null;
	onSelectReaction: (reaction: ReactionType) => void;
}

export const ReactionSelector: React.FC<ReactionSelectorProps> = ({
	currentReaction,
	onSelectReaction,
}) => {
	const reactionCount = FOLLOW_UP_REACTIONS.length;
	const activeIndex = Math.max(
		0,
		FOLLOW_UP_REACTIONS.findIndex((r) => r.value === currentReaction)
	);
	const progressPercent =
		(activeIndex / (reactionCount - 1)) * 100;
	const trackClass = currentReaction
		? getReactionMeta(currentReaction).trackClass
		: "";
	const trackInset = `${50 / reactionCount}%`;

	return (
		<div role="group" aria-label="Reaction to the last medicine" className="py-1">
			<div className="relative grid" style={{ gridTemplateColumns: `repeat(${reactionCount}, minmax(0, 1fr))` }}>
				{/* Continuous hairline track centered across the reaction nodes */}
				<div
					aria-hidden="true"
					className="pointer-events-none absolute top-5 h-0.5 -translate-y-1/2 rounded-full bg-border-subtle overflow-hidden"
					style={{ left: trackInset, right: trackInset }}
				>
					<div
						className={`h-full w-full origin-left transition-transform duration-(--motion-component) motion-reduce:transition-none ${trackClass}`}
						style={{ transform: `scaleX(${progressPercent / 100})` }}
					/>
				</div>

				{FOLLOW_UP_REACTIONS.map((meta) => {
					const reaction = meta.value;
					const Icon = REACTION_ICONS[reaction];
					const isSelected = currentReaction === reaction;

					return (
						<button
							key={reaction}
							type="button"
							aria-pressed={isSelected}
							onClick={() => onSelectReaction(reaction)}
							data-opd-focusable
							className="group relative z-10 flex flex-col items-center gap-2 px-1 cursor-pointer focus:outline-none"
						>
							<span
								className={`flex h-10 w-10 items-center justify-center rounded-full border-2 press group-focus-visible:ring-2 group-focus-visible:ring-offset-2 group-focus-visible:ring-brand-primary ${
									isSelected
										? meta.nodeActiveClass
										: "bg-white border-border-subtle text-content-secondary group-hover:border-brand-primary group-hover:text-brand-primary"
								}`}
							>
								<Icon className="h-4 w-4 shrink-0" />
							</span>

							<span className="flex items-center gap-1 max-w-full">
								<span
									className={`truncate text-xs font-semibold transition-colors ${
										isSelected
											? meta.labelActiveClass
											: "text-content-secondary group-hover:text-content-primary"
									}`}
								>
									{meta.label}
								</span>
							</span>
						</button>
					);
				})}
			</div>
		</div>
	);
};
