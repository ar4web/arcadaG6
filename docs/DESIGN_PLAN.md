# Arcada UI plan: design system and HRMS direction

Status: **plan for review. No UI has been rebuilt yet.** Build starts only after this plan is approved.

## 1. What we are building

Arcada (HRplus) is one bilingual (English and Arabic, right-to-left) workspace for Saudi HR. Its modules:

- **People and records:** employees, leave, documents, expiry dates.
- **Attendance:** check-in inside a site geofence, and manager review of flagged punches.
- **Client work:** worker assignments and transfers, a client (vendor) portal, timesheet approval, invoices.
- **Payroll:** payroll runs, payslips, and the WPS bank file.
- **Control:** role-based access (Admin, Manager, Finance, Viewer, Employee, Vendor) and an append-only audit log.

Source: `README.md`, `docs/MODULES.md`, `docs/OPERATIONS.md`, `docs/BRAND.md`.

## 2. Why the current UI feels inconsistent (measured)

| Symptom | Evidence in the code |
|---|---|
| Panels look bare on some pages and boxed on others | 7 different card-like class names (`card`, `lp-card`, `signin-card`, `candidate-card`, and others) |
| The same rule is defined many times, so the last one wins | `.card-heading` 19 times, `.badge` 13, `.button` 11, `.kpi-comparison` 8, `.nav-link` 7 in `src/index.css` and related files |
| Styling lives in components, not in shared rules | 56 inline `style={{}}` attributes in `src/` |
| Stylesheet is hard to change safely | 415 lines in `src/index.css`, mostly one-line minified rules |

Root cause: there is no design system. Each page was styled by adding rules, not by using shared building blocks.

## 3. Core principles

These come from the project brand rules and from the research below. Each one should settle a design argument.

1. **One source for every value.** Colours, spacing, type and radius are tokens. Components never hold raw hex values or pixel numbers.
2. **Few building blocks, used everywhere.** A panel, a page header, a table, a badge and a button look the same on every page.
3. **Task first.** Each page answers "what do I need to do or know now?" before showing analytics. Admin screens are dense. Employee screens are short and single-task.
4. **Show permissions.** A hidden, masked, read-only, or editable field looks different each time. An admin preview is labelled.
5. **Mask sensitive data by default.** Bank numbers and national IDs show the last digits. Revealing is an explicit, logged action.
6. **AI suggests, people decide.** No AI output changes a record until a named person accepts it. Every suggestion shows its evidence and its source (AI or rules fallback). Overriding costs the same effort as accepting.
7. **Accessible by default.** WCAG 2.2 AA: visible focus ring, minimum target size, labels always visible, errors tied to their field, paste allowed in login fields.
8. **Bilingual from the start.** Arabic is laid out right-to-left, not translated after the fact. Copy is short, plain language.

Sources for the principles and patterns: [void.ma design system guide](https://void.ma/en/publications/design-system-guide-complet-2024/), [SaglitzDesign methodology](https://saglitz.com/design/design-systems-methodology), [Pegasus design tokens](https://www.pegasusdesignsystem.com/blog/what-are-design-tokens), [BrainStormers](https://brco.dev/insights/how-to-create-a-design-system/), [Wolfpixel](https://www.wolfpixel.agency/blogs/how-to-build-a-design-system).

## 4. Design system structure

Three token tiers (from the W3C Design Tokens format, version 2025.10):

- **Primitive:** raw values only, e.g. `blue-600`, `space-4`. Never used directly in components.
- **Semantic:** intent, e.g. `color.text.default`, `color.surface.raised`, `color.action.primary`, `color.feedback.danger`. Components use these.
- **Component (optional):** e.g. `button.primary.background`. Added only when one component needs its own value.

Initial set (kept small on purpose):

| Layer | Items |
|---|---|
| Principles | the 8 above |
| Tokens | colour (text, surface, border, action, feedback), spacing scale, type scale, radius, shadow |
| Components (6 first) | Button (primary, secondary, ghost; 3 sizes), Panel, Page header, Badge (green, orange, red, gray tones), Form field (label, input, help, error), Empty state |
| Patterns (later) | Data table with filters, Form with steps, Approval queue |

Brand values stay in `src/brand.css` and `docs/BRAND.md`. The brand palette is blue (primary) and orange (accent), with slate neutrals and no green surfaces.

## 5. HRMS direction

Patterns from the HR software sources below, applied to Arcada:

- **Two products, one data model.** Admin and Manager screens are dense: tables, filters, bulk actions, exceptions. Employee (My space) screens are short: one task per screen, large actions, phone first. Vendor portal is its own view, with no internal rates or margins.
- **Action queue first on home pages.** The Admin dashboard lists what needs action (leave requests, expiring documents, pending timesheets, runaway filings), then trends. Each count leads to the queue it refers to.
- **Clear next step.** Every request shows its status, the responsible role, and the next action. After submit, say what happens next and who approves.
- **Access states look different:** hidden, masked, read-only, editable.
- **Managers get their own team view** between Admin and Employee, not the full admin console.
- **Define each metric on screen,** and show a small set of trends, not many snapshots.

Sources: [Designify, HR dashboard design](https://designify.design/blog/hr-dashboard-design), [HR SaaS UI guide](https://designpixil.com/blog/hr-saas-ui-design), [Issue #7 employee dashboard](https://github.com/islambassiem/hrms/issues/7), [HR Tech Institute, self-service portals](https://www.hr-tech-institute.com/self-service-hr-portals-what-employees-actually-use-versus-what-hr-teams-keep-building), [Upslide, HR workflow UX](https://upslidedesignstudio.com/blogs/redesigning-hr-software-ux-how-we-improved-sarvhr-workflow-and-user-experience).

## 6. AI integration direction

Arcada already has an AI connection setup in Settings. The floating quick-access button is a shortcut, not a live agent. Rules for any future AI feature:

- **Risk tiers decide review.** Low-risk (formatting, summaries): spot check. Medium (triage, extraction): review on exceptions or low confidence. High (HR, policy, pay, leave decisions): mandatory human approval before the action.
- **No path from "AI output" to "applied" that skips a person.** Drafts stay drafts until someone submits or accepts them.
- **Evidence beside every suggestion:** the source text, the policy clause, the past cases used, and the confidence.
- **Equal effort to accept, edit, or reject.** Record which one happened and who did it.
- **Label the engine.** If the model is unavailable and a rules engine answers, the screen says so.
- **Log the decision:** AI suggestion, human decision, time, reason for an override.
- **Monitor acceptance and override rates** monthly. Very high acceptance in seconds signals automation bias.

Sources: [Cognaptus, human review for AI](https://cognaptus.com/academy/privacy/how-to-design-human-review-for-ai-systems/), [ThePowerHR, human in the loop HR](https://thepowerhr.com/en/human-in-the-loop-hr/), [Prime AgentHR, AI that suggests](https://secureaillc.com/blog/human-in-the-loop-ai-hr-assistants.html), [Cognota, AI governance for HR workflows](https://cognota.com/blog/can-ai-govern-hr-workflows/), [AI Expert, human-in-the-loop patterns](https://aiexpert.ee/en/articles/human-in-the-loop-design-patterns).

## 7. Step-by-step plan

Each step ends with: lint, build, the existing suites (unit, API, RBAC, employee, operations, language, accounts, payroll), and a screenshot check at 390, 1024 and 1440 px in English and Arabic.

| Step | Work | Done when |
|---|---|---|
| 0 | This plan, reviewed | You approve it |
| 1 | **Tokens:** write the semantic token layer in `src/brand.css`, mapped to the existing brand values. No visual change yet | Every new token resolves to the same colour and size as before |
| 2 | **Six components:** Button, Panel, Page header, Badge, Form field, Empty state, in one file with a short usage note each. Built but not yet used | Each has all states (default, hover, focus, disabled, error, loading, empty) |
| 3 | **Reference page: Leave & attendance** (table, filters, status badges, request form). Rebuilt entirely from the six components. Delete its old rules | Page passes the checks in step 7 and you approve its look |
| 4 | **Remove duplicate rules** for the six components. Each rule defined once. Remove the inline styles that the components replace | Rule count for these classes is 1 each; no visual regression on the reference page |
| 5 | **Dashboard (Admin):** action queue first, then trends | Approved, same checks |
| 6 | **My space (Employee):** one task per screen, large actions, phone first | Approved, same checks |
| 7 | **Roll out** to remaining pages in this order: People, Recruitment, Attendance, Payroll, Finance, Reports, Settings, Vendor portal, Sign-in. One page per commit | Each page passes the checks |
| 8 | **AI and quick access:** the floating launcher and AI connection use the components and the review rules in section 6 | Review and evidence rules tested with one AI flow |

Stop rule: if a step causes a regression in an existing test suite, fix it in the same step before moving on.

## 8. Decisions needed from you

1. Approve this plan, or change the principles or the step order.
2. Choose the reference page for step 3 (proposed: Leave & attendance).
3. Confirm the brand: keep blue and orange as the only accent colours.
