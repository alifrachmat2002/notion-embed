# The theme follows the OS through CSS variables

Every page — both the standalone PWA (`/`, `/log`, `/strength`, `/cardio`) and the public Notion embeds (`/embed/calendar`, `/embed/muscles`) — follows `prefers-color-scheme`. Every themeable colour is a CSS custom property with a dark base value and a light override in one media block in `app/globals.css`, exposed to Tailwind as semantic utilities. Dark is the default; the light values use Notion's light palette so embeds blend cleanly into light Notion pages, and body typography uses the loaded Geist font (`--font-geist-sans`) with tabular numerals for metrics.

## Considered Options

- **A `?theme=` query parameter** on each embed. Rejected: the owner would have to set it per embed and keep it in sync with the Notion page by hand.
- **An on-page toggle** (with a remembered preference). Rejected: a stored preference needs JavaScript before first paint to avoid a flash of the wrong theme.
- **A `matchMedia` hook in JavaScript.** Rejected: the server cannot know the OS setting, so it would always render dark and swap on hydration, giving a dark flash and hydration mismatches.
- **CSS variables switched by `prefers-color-scheme`** (chosen). Server-rendered HTML is correct before any JavaScript runs.

## Consequences

The theme cannot follow Notion's own theme independently of the OS: Notion does not pass it into the iframe. A light Notion page on a dark-mode machine still shows a dark embed. This is accepted, not a bug to fix.

Colour constants consumed by JavaScript libraries are `var(--…)` strings, not hex literals: the chart palette returns them (Recharts writes them into SVG `fill`/`stroke`, where browsers resolve `var()`), and the consistency calendar is handed the same references in both its light and dark theme arrays with its colour scheme pinned, so the library never chooses a scheme itself.

A colour added anywhere should be a token with both values, or one theme gets left behind.
