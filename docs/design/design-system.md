# CBTS visual design

## Idea

The site looks like the place. Its purple and gold come from the seminary crest. Its one ornament is the breeze-block screen on the wall of the Kumba academic complex, drawn as a repeating pattern (`components/ui/lattice.tsx`). Everything else stays quiet: white pages, clear type, few boxes and no decorative shadows.

Use the lattice once per screen, as an edge: beside the hero, on a page title band, above the footer. It is never a background for text.

## Colours

Defined at the top of `src/app/globals.css`. Components use the names, never the values.

| Name | Value | Use |
|---|---|---|
| `crest` | `#5a1a86` | Main buttons, links, the current item |
| `crest-deep` | `#341052` | Title bands, footer, the "next step" panel |
| `crest-tint` | `#f1e9f7` | Hover and selected backgrounds |
| `gold` | `#dcae34` | The main button on purple, the lattice, progress |
| `ink`, `muted` | `#241a2c`, `#5f5568` | Text, secondary text |
| `wash`, `line` | `#f8f6fa`, `#e2dbe8` | Work areas, dividers |
| `success`, `danger` | `#1b6b3a`, `#b3261e` | Results, always with words as well |

`npm test` checks that text pairs keep at least 4.5:1 contrast.

## Type

- **Young Serif** for headings: sturdy, like painted signboard lettering.
- **Atkinson Hyperlegible Next** for everything else: made for easy reading, with letters and digits that are hard to confuse in matricules and phone numbers.

Both are served from our own site. Body text is 17px and nothing is smaller than 16px, except the campus name under the logo.

## Behaviour

- Nothing moves by itself. Photos change only when someone moves them.
- Every control is at least 44px high on phones.
- The focus ring is purple on light surfaces and gold on purple ones.
- Reduced-motion settings are respected.

## Words

- Say what a button does: "Save and continue", "Return to applicant". The result uses the same word.
- An error says what is wrong and what to do next.
- Do not invent programmes, fees, people or policies. If a fact is missing, leave it out.

## A screen is finished when

1. Its main task is clear and there is one main button.
2. It works at 390px and 1280px without sideways scrolling.
3. Loading, empty, error, success and no-access states exist.
4. It works with only a keyboard, and errors are announced.
