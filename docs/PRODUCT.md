# Product

<!-- impeccable:product-schema 1 -->

## Platform

Windows desktop (Electron), with a web interface for local development

## Users

A homoeopathic clinician working through a busy OPD queue, at a single Windows clinic desk. The immediate job is to find the right patient, read recent clinical context, and record a consultation without losing momentum.

## Product Purpose

Nuskha brings patient history, consultation notes, prescriptions, follow-ups, fees and a searchable homoeopathic reference library onto the clinic PC. A clinician can check a source independently of the patient record.

## Positioning

An offline OPD and reference library for a homoeopathic doctor. Lead with the return visit. Show the previous prescription, then demonstrate how a familiar Urdu phrase opens a route into an English repertory. See the [pitch and demo](Nuskha-Pitch.md).

## Operating Context

Windows desktop with local SQL Server. The OPD screen places patient search, recent history, and the consultation composer side by side. The history column holds a patient's complete record, and their details are edited or deleted from the same place.

## Capabilities and Constraints

- Next.js App Router, TypeScript, Tailwind CSS, and `motion/react`.
- Medicines is read-only. Lookups use selected English, Urdu and Roman Urdu phrases. Names support aliases, abbreviations and spelling suggestions.
- After local book setup, users can browse Kent by chapter and grade, search within Boericke profiles, follow Clarke index citations and inspect coverage in Statistics.
- Patient records contain past visits with reaction, symptoms, prescriptions, follow-up duration, fee, and fee status.
- Vocabulary values are registry-driven; persisted labels must not be invented in the UI.
- Focused popups lock background scrolling and keep their content stable while exiting.
- Motion stays short, state-driven, and respects `prefers-reduced-motion`.

## Brand Commitments

The `brand-kit/DESIGN.md` identity governs the product: forest green, saffron, warm parchment, high-contrast ink, disciplined 4px/8px spacing, and accessible contrast. Existing app tokens in `src/app/globals.css` are the implementation source of truth.

## Evidence on Hand

- `docs/history-card-design.png` — user-supplied reference for the OPD history card redesign.
- `brand-kit/DESIGN.md` — packaged brand system and contrast pairings.
- `src/data/mockPatients.ts` — representative clinical records and terminology.

## Product Principles

1. Keep clinical context visible while the clinician writes.
2. Prefer immediate, familiar controls over choreography.
3. Preserve recorded vocabulary and factual content.
4. Make dense information scannable at a glance.
5. Keep motion calm, reversible, and reduced-motion aware.

## Accessibility & Inclusion

The interface targets WCAG AA/AAA contrast, keyboard shortcuts, visible focus, and reduced-motion behavior.
