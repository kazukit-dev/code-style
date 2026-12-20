# Releasing

Releases are driven by [changesets](https://github.com/changesets/changesets) and run
entirely in CI through [`.github/workflows/release.yml`](../.github/workflows/release.yml).
The only version published from a local machine is the `0.0.0` that
[bootstraps a new package](#adding-a-new-package).

## Overview

Every push to `main` runs the Release workflow, which behaves differently depending on
whether unreleased changesets exist:

| State on `main`                                    | What the workflow does                                     |
| -------------------------------------------------- | ---------------------------------------------------------- |
| Unreleased changesets exist                        | Opens or updates the **Version Packages** PR               |
| No changesets, but a package version is not on npm | Publishes to npm, pushes git tags, creates GitHub Releases |
| No changesets, everything published                | Does nothing                                               |

So a release always takes two merges: the PR carrying your change plus its changeset, then
the Version Packages PR.

## 1. Add a changeset

Any change to `packages/**` that consumers can observe needs a changeset. That includes
metadata-only changes such as `peerDependencies` ranges and `engines.node` — without a
changeset the new `package.json` sits on `main` but never reaches npm.

```sh
pnpm changeset
```

Pick the affected packages and the bump type, then commit the generated file in
`.changeset/` alongside your change.

Changes that only touch the workspace root (CI config, dev tooling, the root
`package.json`) do not need one.

## 2. Merge the Version Packages PR

Once your PR lands on `main`, the workflow opens a **Version Packages** PR. It runs
`pnpm run ci:version` (`changeset version && pnpm install --lockfile-only`), which applies
the pending changesets: package versions are bumped, `CHANGELOG.md` files are written, and
the consumed changeset files are deleted.

1. Review the resulting versions and changelog entries.
2. In the merge box, select **Approve workflows to run**. This needs write access.
3. Wait for the required checks to pass, then merge. That merge triggers the publish run.

> [!NOTE]
> The approval is needed because the PR is created with `GITHUB_TOKEN`. GitHub
> [creates its CI runs in an approval-required state](https://docs.github.com/en/actions/concepts/security/github_token),
> both when the PR is opened and when the workflow updates it. If the PR changes after you
> approved, check whether the new runs are waiting for approval too.

## 3. Verify the publish

The publish run executes `pnpm changeset publish`, which for each newly versioned package
runs `prepack` (`tsc -p tsconfig.build.json`) to build `dist/`, publishes the tarball,
pushes a `<package>@<version>` git tag, and creates a GitHub Release.

```sh
npm view @kazukit/oxlint-config dist-tags
gh release list --limit 3
```

## npm authentication

Publishing uses [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/) over
OIDC. There is no npm token anywhere in this repository, and there should not be one.

The workflow grants `id-token: write`, and each package is registered on npmjs.com under
Settings → Trusted Publisher with:

| Field                | Value         |
| -------------------- | ------------- |
| Organization or user | `kazukit-dev` |
| Repository           | `code-style`  |
| Workflow filename    | `release.yml` |
| Environment name     | _(empty)_     |
| Allowed actions      | `npm publish` |

Because the repository and the packages are public, npm attaches SLSA provenance
automatically — no `--provenance` flag needed.

> [!IMPORTANT]
> Do not reintroduce an npm token, through an `.npmrc` or `actions/setup-node`'s
> `registry-url` with `NODE_AUTH_TOKEN`. npm uses a configured token before OIDC, so a
> token silently disables trusted publishing and provenance. (`changesets/action` v2 no
> longer writes an `.npmrc` from `NPM_TOKEN`, but the variable has no use here either.)
>
> Renaming `release.yml` also breaks publishing, because the trusted publisher is bound to
> that exact filename. Update every package on npmjs.com in the same change.

## Adding a new package

A trusted publisher can only be added to a package that
[already exists on npm](https://docs.npmjs.com/cli/v11/commands/npm-trust), so the Release
workflow cannot publish a package's first version. Publish `0.0.0` by hand, add the trusted
publisher, and let the workflow publish the version that carries the changelog.

In the PR that adds the package:

- Set `version` to `0.0.0` and add a changeset, so the first CI release is a higher version.
- Set `publishConfig.access` to `"public"`. The shared `.changeset/config.json` defaults to
  `restricted`.
- Set `repository.url` to this repository. Trusted publishing checks that it matches.

After that PR is merged, and **before merging the Version Packages PR**, do the following
from an up-to-date `main`. You need npm 11.15.0 or later and an npm account with 2FA
enabled and write access to the `@kazukit` scope.

1. Log in, and check that the package is still at `0.0.0`.

   ```sh
   npm login
   pnpm install --frozen-lockfile
   node -p "require('./packages/<name>/package.json').version"
   ```

2. Publish `0.0.0`. Use pnpm, because npm does not replace `workspace:` ranges with real
   versions. If one new package depends on another, publish the dependency first.

   ```sh
   pnpm -C packages/<name> publish
   ```

   Do not publish the version in the Version Packages PR by hand. npm never accepts the same
   version twice, so the workflow could no longer publish it with provenance.

3. Add the trusted publisher. `--allow-publish` is required, because the workflow publishes
   directly instead of using staged publishing.

   ```sh
   npm trust github @kazukit/<name> --repo kazukit-dev/code-style --file release.yml --allow-publish
   npm trust list @kazukit/<name>
   ```

4. Merge the Version Packages PR **within 2 days**. A new trusted publisher
   [expires](https://docs.npmjs.com/trusted-publishers/) unless it completes a publish in
   that time. If it expired, delete it with `npm trust revoke --id <id> @kazukit/<name>`
   and repeat step 3.

## Troubleshooting

**`E404 undefined` while publishing.** The registry returns 404 rather than 403 when a
publish is unauthenticated, so this is almost always an authentication problem: an
npm token shadowing OIDC, a missing or expired trusted publisher entry, or a workflow
filename that no longer matches the one registered on npmjs.com.

**The publish run failed after Version Packages was merged.** A package that failed to
publish gets no git tag and no GitHub Release, so the repository stays consistent with the
registry. The version bumps are already on `main`, so once the cause is fixed just re-run
the Release workflow; no new commit or changeset is required.

```sh
gh run rerun <run-id> --failed
```

**A published package is missing a change that is on `main`.** Its PR landed without a
changeset. Add one in a follow-up PR describing the change, and it ships with the next
release.
