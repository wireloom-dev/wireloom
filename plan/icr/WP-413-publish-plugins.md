# WP-413: take `private` off `@wireloom/plugins` when the first plugin is to be published

Status: accepted
Requested by: agent-413 on 2026-12-24
Blocks: nothing. The entry point builds, is tested and has its golden; only publishing waits.

## Need

`packages/plugins/package.json` is `"private": true`, and the changeset configuration does not version private packages, so `.changeset/WP-413-context-menu.md` releases nothing. The report of WP-400 says that whoever finishes a plugin asks for this.

## Smallest change that would work

```diff
--- a/packages/plugins/package.json
-  "private": true,
```

One package holds every plugin, so the integrator has to decide when: with the flag off, the entry points that are still empty are published too.

## Alternatives considered

Do nothing until the wave is done, which costs nothing but a release of the plugins.

## Meanwhile

Everything else is done.

## Outcome

The flag stays until the release that is to contain the plugins (WP-322), because one package holds them all and an entry point that is still empty must not be published.
