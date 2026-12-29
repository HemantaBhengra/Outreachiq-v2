# BoardUI redesign of the web app

**Status:** approved 2026-12-29

## Intent

Make OutreachIQ look like a polished, modern dashboard by using BoardUI
components, with the existing bottle green as the main colour.

## Goals

- Every page uses one consistent BoardUI look, including the sign-in pages.
- BoardUI's sidebar replaces the green side panel, with the same six links and Sign out.
- Dashboard and analytics figures are shown as stat cards.
- Tables, forms, status labels and dialogs are restyled on every page.
- CSV import accepts drag and drop, scheduling has a date and time picker, and
  actions are confirmed by brief toast messages.

## Non-goals

- No changes to the API, the worker, routes, labels or existing behaviour.
- No BoardUI Pro components and no dark mode.

## Anti-goals

- No invented trends or figures that the app does not track.
- No loss of keyboard or screen reader support.
- No mix of the stationery style and the BoardUI style.

## Constraints

- Vite, React 19 and Tailwind 4 in an npm workspace. BoardUI is installed in `frontend/`.
- BoardUI CLI pinned to 0.5.13.
- The production Content-Security-Policy must keep working without being loosened.
- The letter-style email preview stays, because it shows what recipients read.

## Approaches

1. **BoardUI's look with the existing green (chosen).** Full polish and one
   consistent style. The serif stationery feel goes.
2. **The stationery look on BoardUI parts.** Familiar, but little visible change
   for the work involved.

## Order of work

Shared parts and the dashboard first, shown to the user before the other pages.

## Left to the builder

Exact spacing, icons, and which BoardUI component backs each shared part.
