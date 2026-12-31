# Versions and deprecations

What a version number of Wireloom promises, and how something is taken away again.

## One version for all packages

All `@wireloom/*` packages carry the same version and are released together. Install the same version of every one you use. A package may be released without a change of its own.

## The documentation of each version

This site is about the newest version. Each older minor version keeps a site of its own, with its guides, its reference and its running examples. The picker beside the name takes you to the same page of another version. A patch has no site, because it brings nothing new to learn.

[What is new](/guides/whats-new) says what each version brought.

## What a version number means

Versions follow [Semantic Versioning](https://semver.org): major, minor, patch.

- **Major**: something you use can stop working, or behave differently.
- **Minor**: something new. Your application keeps working.
- **Patch**: a repair. A repair that changes behaviour you could rely on is named in the release notes.

In a release candidate such as `2.0.0-rc.0`, anything may change. A release candidate is published under the npm tag `next`, so an install without a tag does not take it.

## What the promise covers

- Everything a package exports from its entry points, the selectors, inputs, outputs and models of its components and directives.
- The names and input schemas of commands, which are also the tools of agents.
- The CSS classes `angular-flow__*`, the custom properties `--xy-*` and the paths of the stylesheets.
- The data model of nodes, edges and viewports, and the shape of saved snapshots.
- The `ng add` and `ng generate` options. A change that needs an edit of your application comes with a migration for `ng update`.

## What it does not cover

- Anything marked `@experimental`: it can change in a minor version.
- Anything marked `@internal`, and anything imported from a path that is not an entry point.
- The structure of the DOM inside a component beyond the classes above.
- The text of error messages and warnings, and what development mode writes to the console.
- Code that a generator has written into your application. It is yours.
- Support for WebMCP, which follows a draft of the browser and changes with it.

## Angular and TypeScript

Wireloom supports the Angular versions of its peer range, `>=22.2.0 <23.0.0`. A new Angular major is added in a minor version when it works without a change of your code. Dropping an Angular version is a major version. TypeScript is the range Angular asks for.

## Browsers

The latest two versions of Chromium, Firefox and Safari. A browser that falls out of that window is not a major version.

## Following React Flow

Behaviour follows React Flow at one pinned version, which the release notes name. A later change of React Flow is taken over in a minor or a patch version; where taking it over would break your application, it waits for the next major.

## Deprecations

Something that will be removed is deprecated first.

- It is marked `@deprecated` in its documentation, with what to use instead, so your editor shows it.
- The release notes of the minor version that deprecates it say so.
- It goes on working until the next major version, and for at least six months.
- The major version that removes it brings a migration for `ng update` where the change can be made for you.

A security problem can shorten this. The release notes then say why.
