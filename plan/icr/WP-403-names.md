# WP-403: names of the helper lines, and a guide that says there are none

Status: done
Requested by: agent-403 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names of the plugin, and `docs/guides/from-ngx-vflow.md` says that Wireloom has no alignment helper.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `WlHelperLines`, `[wlHelperLines]`, `#x="wlHelperLines"` | The directive that lines nodes up while they are dragged or resized. Inputs `helperLinesTolerance`, `helperLinesReach`, `helperLinesOffKey`. |
| **guide** (helper lines) | A line through edges or centres that are in line, or a gap that is as wide as another one. |
| `--wl-helper-lines-color` | The colour of the guides. |

`docs/guides/from-ngx-vflow.md`:

```diff
-Wireloom has no counterpart to ngx-vflow's alignment helper or its lazily imported node components.
+The alignment helper of ngx-vflow is [`wlHelperLines`](/guides/plugins-helper-lines). Wireloom has no counterpart to its lazily imported node components.
```

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the golden `api/plugins-helper-lines.api.md`.

## Outcome

Accepted as proposed and applied.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
