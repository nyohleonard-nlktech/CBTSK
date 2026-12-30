# CBTSK visual design system

Status: foundation specification for the Kumba Campus experience.

## Design direction

The visual identity should communicate a serious theological institution: grounded, welcoming, scholarly and contemporary. The public website can be editorial and photographic; authenticated workspaces should be calm, information-dense and operationally clear. Avoid generic gradients, excessive glass effects, decorative charts and template-like dashboard cards.

## Foundations

### Colour tokens

| Token | Value | Purpose |
|---|---|---|
| Paper | `#f1f8f2` | Main page background |
| Surface | `#ffffff` | Cards, forms and elevated content |
| Soft surface | `#f7f0db` | Editorial sections and gentle contrast |
| Ink | `#202b24` | Primary text |
| Forest | `#0f5200` | Primary institutional action and navigation |
| Deep forest | `#0b3b08` | Dark emphasis and hover states |
| Gold | `#d6ad2e` | Accent, highlights and active indicators |
| Muted | `#536255` | Secondary text |
| Accent | `#6e238e` | Limited editorial accent only |
| Line | `#d6e5d8` | Dividers and subtle boundaries |

Use semantic tokens rather than hard-coded colours in new components. Colour must never be the only way to communicate status.

### Typography

- Editorial headings: Georgia / system serif, with restrained italic emphasis.
- Interface and body copy: Arial / system sans-serif.
- Use a clear hierarchy: page title, section heading, card title, body, metadata.
- Avoid all-caps for long labels. Reserve uppercase tracking for short eyebrow labels and metadata.
- Keep body copy comfortably readable; do not reduce essential instructions to tiny text.

### Layout and spacing

- Use a consistent content width and responsive page gutters.
- Prefer clear section rhythm and alignment over excessive card containers.
- Admin pages should use a stable application shell: sidebar, top utility bar, page title/actions, content region.
- On narrow screens, convert side navigation into an accessible drawer and wide tables into intentionally designed responsive views.
- Keep touch targets at least 44px where practical.

### Components

Build and reuse primitives for:
- Buttons: primary, secondary, quiet, destructive, loading and disabled.
- Form fields: label, hint, validation message, required indicator and accessible error association.
- Navigation: active, hover, focus and disabled states.
- Data tables: sorting, filtering, pagination, row actions, empty and loading states.
- Status badges: semantic states with text labels and sufficient contrast.
- Dialogs and confirmation flows for consequential actions.
- Toasts and inline feedback with clear success/error semantics.
- Skeletons and empty states that explain what happens next.

### Interaction and accessibility

- Every interactive element must be keyboard reachable and have a visible focus state.
- Respect reduced-motion preferences.
- Do not use colour alone to communicate validation or workflow status.
- Inputs must retain labels; placeholder text is not a label.
- Confirm destructive and irreversible actions.
- Provide useful loading, empty, error, success and offline states.
- Maintain semantic landmarks, heading order and accessible names.

## Product-specific visual rules

### Public website
Use strong campus photography, editorial typography, concise copy, restrained motion and clear admissions calls to action. Do not invent academic programmes, fees, staff biographies or institutional claims.

### Admissions
Use a guided application workspace with a persistent progress indicator, save/resume feedback, clear document requirements and a visible application status. Explain why sensitive information is requested.

### Administration
Prioritise task completion: queues, filters, actionable status, audit context and confirmation before decisions. Avoid decorative metrics that have no operational definition.

### Student and lecturer workspaces
Prioritise today's tasks, academic calendar, course information, deadlines and clear navigation. Student-facing language should be supportive; staff-facing controls should be precise.

## Definition of done for a screen

A screen is not complete until:
1. Its purpose and primary user task are clear.
2. Desktop, tablet and mobile layouts are checked.
3. Loading, empty, error, success and permission-denied states exist.
4. Keyboard and screen-reader basics are checked.
5. It uses shared tokens and components.
6. It has realistic content without invented institutional facts.
7. Relevant unit, integration and end-to-end tests pass.
