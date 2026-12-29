# BoardUI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every page of the web app one BoardUI look with the existing green as the main colour.

**Architecture:** BoardUI source is installed in `frontend/src/components/base` and stays unedited where possible. The app's own shared components in `frontend/src/components/*.tsx` keep their names and props and wrap it, so pages change little.

**Tech Stack:** React 19, Vite 8, Tailwind 4, BoardUI 0.5.13, react-aria-components, Remix Icon.

**Spec:** `docs/superpowers/specs/2026-12-29-boardui-redesign-design.md`

## Global Constraints

- BoardUI CLI pinned to 0.5.13. Free components only. Light mode only.
- No change to the API, worker, routes, labels or existing behaviour.
- No invented trends or figures. No fake progress.
- The Content-Security-Policy in `frontend/nginx.conf.template` is not loosened; fonts are served from the app.
- Small text has a contrast of at least 4.5:1.
- The letter-style email preview stays.

## Decisions

- **Tables stay native `<table>`** with BoardUI styling. BoardUI's Table has the `grid` role, which changes how screen readers announce rows.
- **Stat cards and the sidebar are written here in BoardUI's style.** Its StatCards needs a trend; its sidebar installs about 40 demo files.
- **The CSV drop area is written here in BoardUI's style.** Its FileUpload simulates an upload.
- **Dialogs do not close on a backdrop press**, as today, so typed text is not lost.
- **Launch and stop results stay on the page.** They contain counts. Short confirmations become toasts.

## Review Focus

- A select or date picker opened inside a dialog must be usable by mouse and keyboard (Tasks 1 and 3).
- Pressing Escape in a select inside a dialog closes only the select (Task 1).
- Dropping a file that is not a CSV shows an error and imports nothing (Task 3).
- A page number beyond the last page, after deletions, still offers a way back (Task 1).
- At 375px wide no page scrolls sideways and the menu is reachable (Task 2).

---

### Task 1: Foundation, shared components, menu and dashboard

**Files:**
- Create: `frontend/src/components/base/**`, `frontend/src/components/foundations/**`, `frontend/src/styles/**`, `frontend/src/utils/cx.ts` (from the CLI)
- Modify: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/src/index.css`, `frontend/src/components/*.tsx`, `frontend/src/layouts/AppLayout.tsx`, `frontend/src/features/dashboard/DashboardPage.tsx`, every user of `SelectField`
- Test: `tests/workflow.e2e.test.ts`

**Interfaces:**
- Produces: `Button` (`variant`: primary, secondary, danger, quiet; `busy`; `icon`), `buttonClass(variant)`, `Dialog`, `ConfirmDialog`, `Field`, `SelectField({ label, value, onChange(value: string), options: { value, label, disabled? }[] })`, `Checkbox`, `Stat({ label, value, hint?, icon })`, `StatusBadge`, `Pagination`: otherwise the props they have today.

- [ ] **Step 1:** Run typecheck, unit tests and the browser test. Record the baseline.
- [ ] **Step 2:** In the browser test add `choose(page, label, option)`, which opens a select button and clicks the option, and use it for every `selectOption`. In the import dialog, assert that Escape closes an open select and leaves the dialog open. Run it: it fails, because selects are still native.
- [ ] **Step 3:** Install the BoardUI parts, the `@/` alias and Inter; set the accent ramp around `#1f4a3d`; darken the secondary and error text tokens to 4.5:1.
- [ ] **Step 4:** Rewrite the shared components, the menu and the dashboard.
- [ ] **Step 5:** Run typecheck, unit tests and the browser test: all pass.
- [ ] **Step 6:** Take screenshots at 1440px and 375px, check them, and commit.
- [ ] **Step 7:** Show the user the dashboard and wait for their view of the look.

### Task 2: The remaining pages

**Files:**
- Modify: `frontend/src/features/{analytics,auth,campaigns,failed,groups,recipients,settings}/*.tsx`, `frontend/index.html`, `frontend/public/favicon.svg`
- Test: `tests/workflow.e2e.test.ts`

**Interfaces:**
- Consumes: everything Task 1 produces.

- [ ] **Step 1:** In the browser test, visit each menu page at 375px wide and assert `document.documentElement.scrollWidth <= 375`. Run it and record the result.
- [ ] **Step 2:** Replace the old colour, font and corner classes on every page with BoardUI tokens. Keep the letter preview.
- [ ] **Step 3:** Search for the old tokens (`ink`, `desk`, `line-strong`, `seal`, `font-serif`): only the letter preview may use a serif.
- [ ] **Step 4:** Run typecheck, unit tests and the browser test; check screenshots of every page; commit.

### Task 3: Drag and drop, date and time picker, toasts

**Files:**
- Create: `frontend/src/components/FileDrop.tsx`, `frontend/src/components/DateTimeField.tsx`
- Modify: `frontend/src/features/recipients/ImportDialog.tsx`, `frontend/src/features/campaigns/ScheduleDialog.tsx`, `frontend/src/App.tsx`, the callers of short notices
- Test: `tests/workflow.e2e.test.ts`

**Interfaces:**
- Produces: `FileDrop({ label, accept, error?, disabled?, onFile(file: File) })`, `DateTimeField({ value: Date | null, onChange(value: Date | null), error?, hint? })`.

- [ ] **Step 1:** Browser test: drop `notes.txt` and expect `Choose a CSV file`; drop a valid CSV and expect the ready count.
- [ ] **Step 2:** Browser test: schedule for today at 12:00 AM and expect `Choose a time in the future`; schedule for the first day of next month at 9:00 AM and expect `Goes out`.
- [ ] **Step 3:** Browser test: after saving a recipient expect the toast `Recipient added`.
- [ ] **Step 4:** Run it: it fails. Implement. Run it again: it passes. Commit.

### Task 4: Clean up and verify production

**Files:**
- Modify: `frontend/package.json`, `README.md`

- [ ] **Step 1:** Remove `lucide-react` and the two old fonts; update the technology table in the README.
- [ ] **Step 2:** Build the `web` image and open it with its real Content-Security-Policy: no console violations.
- [ ] **Step 3:** Run typecheck, unit, integration and browser tests; commit.
