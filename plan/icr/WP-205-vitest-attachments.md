# WP-205: the screenshots of failed browser tests are tracked

Status: done
Requested by: agent-205 on 2026-12-23
Blocks: nothing, nice to have

## Need
`347c891` committed six files under `.vitest/attachments`. The browser tests write there, so a run adds untracked
files next to them, and cleaning up removes tracked ones.

## Smallest change that would work
`git rm -r --cached .vitest` and the line `.vitest/` in `.gitignore`. Not tried: both are shared.

## Alternatives considered
Doing nothing leaves the next agent to stage them by mistake.

## Meanwhile
Files are staged by name.

## Outcome

Accepted 2026-12-23 as proposed.

Done, checked in the review of WP-310: see `.gitignore`.
