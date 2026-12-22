# The dashboards and muscle embeds keep separate range controls

There are two period controls in this codebase and there will go on being two. The dashboards (`/strength`, `/cardio`) share `PeriodPicker`; `/embed/muscles` keeps `RangeSelector` (and `Overview` drives its own client-side `7D / 30D / 90D` muscle range buttons). They look alike — a row of small pill buttons picking a number of days — and they are not the same component, because almost nothing they do is shared: the dashboards offer 28/90/180/365/all via `useState`, while `/embed/muscles` offers 7/30/90 via query-param `Link`s so the Notion iframe embed stays lightweight and server-rendered.

## Considered Options

- **One control for all routes**, taking both an `onSelect` handler and an href builder, plus its own preset list. Rejected: every one of those props exists to switch between callers, coupling an iframe embed and a dashboard that have no reason to change together.
- **Two controls, no shared code** (chosen). The dashboards' control is dashboard chrome and lives with the rest of it; `/embed/muscles` keeps `RangeSelector`.

## Consequences

A code review may flag these as visual duplication. They are similar on purpose and the similarity is not load-bearing: if the dashboards' presets or styling change, `/embed/muscles` should not follow.

## History

Updated during the standalone PWA rebuild when `/analytics` moved to `/strength`, `/muscles` moved to `/embed/muscles`, and the legacy fixed-corner overlay offset for `ManualRefreshButton` was removed.
