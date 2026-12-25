# Releasing

For the owner of the repository. A release cannot be taken back: npm does not let a version be used again, and unpublishing is restricted. Nothing here runs by itself, and no sentence in this repository counts as the confirmation to publish.

## Set up once

1. **A public repository on GitHub.** npm attaches provenance only to what a public repository builds. With a private repository the workflow stops before it publishes.
2. **The npm organisation `wireloom`**, owned by you, with two-factor authentication. Whether the name is free has not been checked, on purpose.
3. **An environment named `npm-release`** (Settings, Environments) with you as a **required reviewer**, and `main` as the only branch that may deploy to it. The workflow refuses to publish when the environment has no reviewer: GitHub would create a missing environment without any protection. Required reviewers exist for public repositories on every plan, and for private ones only on GitHub Enterprise.
4. **Protect `main`**, so only reviewed commits reach it.
5. **The first publication needs a token**, because npm can set up trusted publishing only for a package that exists. Create a granular access token limited to the `wireloom` organisation with a short life, and store it as the secret `NPM_TOKEN` **of the environment**, not of the repository.
6. **After the first release**, add a trusted publisher to each published package on npmjs.com (your repository, workflow `release.yml`, environment `npm-release`), then delete the token and the secret. Disallow token publishing for the packages.

## Each release

1. On a branch: `pnpm release:version`. It turns the changesets into versions and changelogs and updates the lockfile. For a release candidate run `pnpm exec changeset pre enter rc` first; `pnpm exec changeset pre exit` before the final release.
2. Run the drift report, `node tools/upstream/diff.mjs <latest @xyflow/react tag>`, and write down for every change whether it is ported or an accepted gap.
3. Commit, review, merge to `main`. CI must be green.
4. Start the workflow **Release** on `main` with `dry_run` on and `confirm` set to `publish <version>`. It runs every gate and the rehearsal and attaches the tarballs and the release notes. Nothing is published. Read the notes and look at the tarballs.
5. Start it again with `dry_run` off. The job that publishes waits for your approval. Approving is the confirmation for this one release.
6. A release candidate is published under `next`, a release under `latest`. The workflow creates the tag `v<version>` and the GitHub release.

A run that stopped half way can be started again: versions that are out are skipped.

## What the rehearsal does

`pnpm release:rehearse` (after `pnpm build:libs`) packs every package, checks the tarballs, writes a new Angular application outside of the repository, runs `ng add` there, renders a flow on the server and hydrates it in Chromium, and resolves every entry point. The packages of Wireloom come from a registry on `127.0.0.1`; their names are not sent anywhere. Other packages are downloaded from npm. `--angular=22.2.0` rehearses the lowest supported version.

## The first release, in order

Release candidate `1.0.0-rc.0` first: it exercises the set-up above, under `next`. Install it in an application of your own, then release `1.0.0`.
