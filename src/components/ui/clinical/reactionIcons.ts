import { Minus, Sprout, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import type { ReactionType } from '@/types';

/** One icon per outcome, shared by the consultation form, the visit history and Analytics. */
export const REACTION_ICONS: Record<ReactionType, LucideIcon> = {
  Decline: TrendingDown,
  'No Change': Minus,
  Improved: TrendingUp,
  'First Visit': Sprout,
};

/** The edge of a visit carries its outcome. A first visit has none, so it is neutral. */
export const REACTION_EDGE_CLASS: Record<ReactionType, string> = {
  Decline: 'bg-reaction-aggravated-container text-reaction-aggravated',
  'No Change': 'bg-reaction-stable-container text-reaction-stable',
  Improved: 'bg-reaction-improved-container text-reaction-improved',
  'First Visit': 'bg-brand-surface-subtle text-brand-primary',
};
