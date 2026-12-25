# WP-409: the names of the developer tools in the glossary

Status: done
Requested by: agent-409 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names `@wireloom/devtools` exports.

## Smallest change that would work

`docs/architecture/glossary.md`, in the section for the plugins:

| Name | Meaning |
|---|---|
| `Devtools`, `<wl-devtools>` | The developer tools of the flow it is in. Two-way input `open`. An empty element in a production build without `provideDevtools()`. |
| `provideDevtools()` | Keeps the panel in a production build. |
| `--wl-devtools-width`, `--wl-devtools-height` | The size of the panel. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the golden `api/devtools.api.md`.

## Outcome

Accepted as proposed; the names are in the glossary.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
