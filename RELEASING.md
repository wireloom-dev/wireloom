# Releasing

For the owner of the repository. A release cannot be taken back: npm does not let a version be used again, and unpublishing is restricted. Nothing here runs by itself, and no sentence in this repository counts as the confirmation to publish.

## Set up once

1. **A public repository on GitHub.** npm attaches provenance only to what a public repository builds. With a private repository the workflow stops before it publishes.
2. **The npm organisation `wireloom`**, owned by you, with two-factor authentication on your account.
3. **An environment named `npm-release`** (Settings, Environments) with you as a **required reviewer**, and `main` as the only branch that may deploy to it. It exists since 2026-12-25. The workflow refuses to publish when the environment has no reviewer.
4. **Protect `main`**, so only reviewed commits reach it.
5. **Let npm trust the workflow.** There is no token, here or on GitHub: npm ends direct publishing with tokens in January 2027. On your computer, in this repository, at most two days before the first release:

   ```sh
   npm login
   node tools/build/npm-setup.mjs           # says what it would do
   node tools/build/npm-setup.mjs --apply
   ```

   npm can trust a workflow only for a package that exists, so the script publishes an empty `0.0.0` of each package first. npm asks for the second factor in the browser; there you can skip it for the next five minutes. Until 1.0.0 is out, an install without a tag finds that empty version.
6. **After the first release**, open the settings of each package on npmjs.com and choose "Require two-factor authentication and disallow tokens".

## Each release

1. On a branch: `pnpm release:version`. It turns the changesets into versions and changelogs and updates the lockfile. For a release candidate run `pnpm exec changeset pre enter rc` first; `pnpm exec changeset pre exit` before the final release.
2. Run the drift report, `node tools/upstream/diff.mjs <latest @xyflow/react tag>`, and write down for every change whether it is ported or an accepted gap.
3. Commit, review, merge to `main`. CI must be green.
4. Start the workflow **Release** on `main` with `dry_run` on and `confirm` set to `publish <version>`. It runs every gate and the rehearsal and attaches the tarballs and the release notes. Nothing is published. Read the notes and look at the tarballs.
5. Start it again with `dry_run` off. The job that publishes waits for your approval. Approving is the confirmation for this one release.
6. A release candidate is published under `next`, a release under `latest`. The workflow creates the tag `v<version>` and the GitHub release.

Push nothing that changes `.github/workflows` between starting the workflow and the end of it. GitHub does not let a workflow tag a commit whose workflow files differ from those of `main`: the packages are published then, and the tag and the GitHub release are missing. It happened with 1.1.0. Make them by hand, from the artifact `release` of the run: `gh release create v<version> tarballs/*.tgz --target <commit> --title v<version> --notes-file notes.md`.

The documentation needs no step of its own. The site of `main` is the newest version; when the version of the packages goes to the next minor, `apps/docs/tools/versions.mjs` builds the one before from its tag and puts it at `/v<major>.<minor>/`.

A run that stopped half way can be started again: versions that are out are skipped.

## What the rehearsal does

`pnpm release:rehearse` (after `pnpm build:libs`) packs every package, checks the tarballs, writes a new Angular application outside of the repository, runs `ng add` there, renders a flow on the server and hydrates it in Chromium, and resolves every entry point. The packages of Wireloom come from a registry on `127.0.0.1`; their names are not sent anywhere. Other packages are downloaded from npm. `--angular=22.2.0` rehearses the lowest supported version.

## The first release, in order

Release candidate `1.0.0-rc.0` first: it exercises the set-up above, under `next`. Install it in an application of your own, then release `1.0.0`.
