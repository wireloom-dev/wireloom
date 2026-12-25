# WP-407: names of the export and the persistence plugin

Status: done
Requested by: agent-407 on 2026-12-24
Blocks: nothing, the branch works without it

## Need

The glossary does not have the names the two plugins export.

## Smallest change that would work

`docs/architecture/glossary.md`, section "Plugins":

| Name | Meaning |
|---|---|
| `WlExport`, `[wlExport]`, `#x="wlExport"` | The directive that makes pictures of a flow. No inputs. |
| `injectExport()`, `FlowExport` | `toSvg`, `toPng`. |
| `PictureOptions`, `PngOptions`, `PicturePart` | What a picture shows; with a pixel ratio; what can be left out of it. |
| `FlowPicture`, `PictureProblem` | A picture with its size; what it does not show. |
| `WlPersistence`, `[wlPersistence]`, `#x="wlPersistence"` | The directive that saves and restores a flow. Its value is the key. Inputs `storageAdapter`, `snapshotVersion`, `snapshotMigrations`, `autosave`, `autosaveDelay`. |
| `injectPersistence()`, `FlowPersistence`, `RestoreOptions` | `save`, `saveSoon`, `restore`, `remove`, `loading`, `unsaved`, `error`. |
| `FlowSnapshot`, `toSnapshot()`, `fromSnapshot()` | A stored diagram with its versions; from and to a `FlowDocument`. |
| `StorageAdapter`, `localStorageAdapter()`, `indexedDbAdapter()` | Where snapshots are stored. |
| `SnapshotMigration`, `SnapshotMigrations`, `StoredDocument`, `StoredElement` | From one version to the next; a document of an older version, of which only the outline is known. |
| `PersistenceError`, `PersistenceErrorCode` | Why something was not saved or restored: `storage`, `data`, `invalid`, `newer`, `migration`. |

## Alternatives considered

Other names: say so and I rename; nothing depends on them yet.

## Meanwhile

The names are in use on the branch and in the goldens `api/plugins-export.api.md` and `api/plugins-persistence.api.md`.

## Outcome

Accepted as proposed; the names are in the glossary. Decided with it:

- Loading at the start is not a step of the history, and a `restore()` somebody asks for is one.
- After a load that failed the autosave stops until `save()`, `remove()` or a restore that works. Losing what an older version of an application would overwrite is worse than a save that somebody has to ask for, and `error()` says so.
- The limit of the export stays at 8,000 B. What the next change needs is decided with that change.

Done, checked in the review of WP-310: see `docs/architecture/glossary.md`.
