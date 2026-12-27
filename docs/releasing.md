# Releasing

How a version of a package in this repo gets to npm. There are two packages, each with its own version number, changelog and tags:

| Package | Folder | Tags and GitHub Releases |
| --- | --- | --- |
| `@carlesandres/tui-kit` | `packages/tui-kit` | `v0.3.0`, titled "@carlesandres/tui-kit 0.3.0", marked as the repo's latest release |
| `tuibook` | `packages/tuibook` | `tuibook@0.1.0`, titled "tuibook 0.1.0" |

`.github/workflows/release.yml`, `dev/release.ts` (the choices the release makes for each package, tested in `test/release.test.ts`) and `.changeset/config.json` are the sources of truth, and their comments explain each step; when this page and they disagree, they are right: fix this page.

Both packages are public. A package whose `package.json` sets `"private": true` is never released: npm refuses to publish it, Changesets never versions it (`privatePackages` in `.changeset/config.json`) and `release.yml` skips it. Give such a package no changeset: `changeset version` leaves a changeset that names only it where it is and changes nothing, and it fails on one that names it and another package together ("Mixed changesets that contain both ignored and not ignored packages are not allowed"), which stops the version pull request for the other package too. tuibook was private until the pull request that set up its first version (TUI-38); its first version goes out as "A package's first version" says.

## The flow

1. A pull request that changes what apps or projects install adds a changeset: `bun run changeset`, or a file in `.changeset/` by hand, naming each package it changes:

   ```markdown
   ---
   "@carlesandres/tui-kit": patch
   "tuibook": minor
   ---

   <What apps notice> now <outcome>, so <why it matters>.
   ```

   Use `minor` for anything new, or anything that breaks an app while the package is below 1.0, and `patch` otherwise. CI, workflow, docs, test-only and refactoring changes need none. A dependency update that apps would notice does. A package that no changeset names keeps its version and is not released.
2. Each push to `main` with changesets waiting makes `release.yml`'s version job open or update the "chore: version packages" pull request. It deletes the changesets, writes them into each named package's `CHANGELOG.md`, and sets the version in its `package.json`. Never push to its branch, `changeset-release/main`: the job rebuilds it on every push. To change a line of a changelog, edit its changeset on `main`.
3. GitHub starts no `pull_request` run for a pull request that the built-in token opened or updated, so after each push that opens or updates the version pull request, `release.yml`'s **Start CI** job starts `ci.yml` on its branch. GitHub doesn't count checks from a run started that way toward the ruleset on `main`, so that run's last job, **Report Checks to the version pull request**, posts the "Checks" job's result as a commit status named "Checks" on the commit it tested, which the ruleset accepts. A failed run posts a failed "Checks", which blocks the merge. If "Checks" stays at "Expected", see "When something fails".
4. Review the versions and the changelogs, and merge it. That merge is the release decision; nothing after it asks for approval.
5. On the merge commit, `release.yml` runs three jobs, each after the one before; the tag jobs run even when a publish job failed:
   - **Test and pack** runs `bun dev/release.ts plan`, which looks at each package and picks the versions to release: one that is not on npm yet, that this commit set, and that has its section in the package's `CHANGELOG.md`. A private package, or one at the placeholder version 0.0.0, is skipped. Any other problem with either package (a version that an earlier commit set and npm doesn't have, unless the package is not on npm at all, as in "A package's first version"; a missing changelog section; a version that is not stable, a public package that `dev/release.ts` doesn't list, one without the `publishConfig` and `repository` the release needs, or a package on npm whose owners are not exactly the npm account `carlesandres`, because someone else took the name) fails the job, and nothing is released from that commit. When there is something to pack, it runs the type check and all the tests, then for each version writes the type files, packs it with `--ignore-scripts`, records the tarball's SHA-256, and checks the tarball from a throwaway project (that package's `pack:check`). It uploads the tarballs as the artifact `tarballs`.
   - **Publish \<package\> to npm**, one job for each version to publish, in the `npm` environment, is the only job that can get a token npm accepts (`id-token: write`). It checks out no code and installs nothing. It checks the tarball's hash, name, version and type files, and runs `npm publish --ignore-scripts --provenance` on it. The jobs don't stop each other: if one package fails, the other is still published.
   - **Tag \<tag\>**, one job for each version, checks that the version is on npm, waiting up to 5 minutes for npm to show a new one, and that the package's only owner on npm is `carlesandres`, then creates the GitHub Release on the merge commit, with that version's changelog section, which creates the tag. It runs even when a publish job failed, so the package that did reach npm is still tagged.
6. Check it: `npm view <package>@X.Y.Z dist.attestations.provenance.predicateType` prints `https://slsa.dev/provenance/v1`. npm can take some minutes to show a new version.

Every other push to `main` runs the version job, and Test and pack stops at "already on npm" for each package, or skips one that is private, at 0.0.0, or waiting for its first version by hand.

A change to only one package releases only that package: the other's version line doesn't change, so the plan finds it on npm already. That holds when one package depends on the other only as a development dependency (for example `"tuibook": "workspace:*"` in tui-kit's `devDependencies`): Changesets bumps neither the dependent's version nor that line. npm packs development dependencies as they are written, `workspace:` included; apps never install them, and `pack:check` installs such a tarball without trouble.

## When something fails

Rerunning is always safe. A rerun publishes only versions npm doesn't have yet, and still creates a missing tag or GitHub Release for a version npm has, as long as the run is the one for the commit that set the version.

- **The version pull request's "Checks" stays at "Expected"**: no CI run reported on its newest commit, because the Start CI job failed or the CI run was cancelled. Start the checks again with `gh workflow run ci.yml --repo carlesandres/tui-kit --ref changeset-release/main`, or under Actions → CI → Run workflow on the branch `changeset-release/main`. Approving the waiting run from the "Approve workflows to run" button in the merge box also works: it starts a normal `pull_request` run.
- **The version pull request's "Checks" fails**: if the failure was temporary, rerun the failed jobs of that CI run, which posts the status again. The version pull request changes only changelogs and versions, so a real failure comes from `main`: fix it there in a pull request, whose merge updates the version pull request and starts the checks again.
- **Test and pack fails** in a test, or in either package's `pack:check`: nothing was published, for either package. If the failure was temporary, rerun the failed jobs. If it is real, fix it in a pull request with a changeset, which makes the next version; the failed versions are never published, and their numbers are lost.
- **"X.Y.Z was set by \<commit\>, not by this commit"**: the version commit's own run did not publish it, or was cancelled before it started because later pushes queued behind a running release, and a later push came. Rerun the release run of that commit (`gh run list --workflow release.yml`), so that npm gets exactly the code that was versioned. Until then every push to `main` fails the same way, for both packages: then also rerun the release run of each version commit that failed meanwhile, oldest first.
- **"has no ## X.Y.Z"**: the version was changed without a changelog section, so outside the version pull request. Put it back on `main`, and add a changeset instead. The check catches a mistake, not a determined committer: merging to `main` is the release decision either way.
- **A publish job fails**: the other package's publish and tag go on. Rerun the failed jobs; the rerun publishes the same tarball, and the failed package's tag job runs again after it. If npm already has the version from an earlier attempt, it says so and goes on. npm refuses a version it once had and was unpublished: release a new one.
- **A tag job fails with "is not on npm"**: its publish job failed (rerun the failed jobs), or npm took more than 5 minutes to show the version (rerun the tag job). For a package's first version this failure is expected: see "A package's first version".
- **A tag job fails** because the tag "exists, but not as this job makes it": someone made the tag by hand. Look at it before anything else, then delete it, which the tag ruleset lets only you do as its bypass actor, and rerun the job. Never make a tag or a GitHub Release by hand.
- **Rerunning an old kit run** that creates a missing GitHub Release marks it as the repo's latest, even when a newer kit version is out: the tag job always passes `--latest` for the kit. Mark the newest release as latest again on its GitHub Release page.
- **Rerunning an old run** also reruns its version job, which rebuilds the version pull request from that older `main`. The next push to `main` puts it right; push nothing to its branch.

## Rules for editing the release workflow

- Only the publish job has `id-token: write`, and it runs no code from the repo or its dependencies: keep build and test steps, and `dev/release.ts`, in the pack job.
- Publish with `--ignore-scripts`, so no package script runs next to the npm token. That also skips `prepack`, so the pack job writes the type files itself (`pack:check` does), and the publish job checks that the tarball holds every type file its `exports` name.
- The pack job records the hashes in its Pack step, before the step that installs packages no lockfile pins; the publish job trusts only those hashes. Text from a package file or from the plan reaches a `run:` step only through `env:`, and the step checks its format first.
- Pin every action to a commit SHA, use no caches, and keep `persist-credentials: false` on every checkout.
- A commit status named "Checks" satisfies the ruleset on `main`. Only `ci.yml`'s **Report Checks to the version pull request** job has `statuses: write`; it runs only when `ci.yml` was started on `changeset-release/main`, checks out no code, and posts the result of the "Checks" job that ran before it.
- Trusted Publishing on npm names the file `release.yml` and the environment `npm`, for each package. Renaming either breaks publishing until both entries on npm are changed too.
- A new package joins the release in `dev/release.ts`'s list, with its tag prefix, and in the two `case` lists of package names in `release.yml` (publish and tag jobs); a scoped name also needs its own tag and folder rule in the tag step, as the kit has. Until then `test/release.test.ts` fails if the package is not private. Its owner on npm must be `carlesandres` alone.

## Set up once

These need Carles: they are settings on GitHub and npm that the agents' token can't change. They are done for tui-kit; the tag rule for tuibook is new.

1. **The repo is public**, with no Actions secrets or variables, webhooks or deploy keys, the Wiki off, and GitHub's commit email set to the noreply address. "Provenance generation is not supported for private repositories, even when publishing public packages." ([Trusted publishing](https://docs.npmjs.com/trusted-publishers))
2. **Actions settings** (Settings → Actions → General): "Workflow permissions" is "Read repository contents and packages permissions", "Allow GitHub Actions to create and approve pull requests" is on, which the version job needs, and "Require approval for all external contributors" is kept for workflows from forks. The ruleset on `main` requires no approvals, so the built-in token's approval can't merge anything.
3. **The `npm` environment** (Settings → Environments → `npm`): under "Deployment branches and tags", only the branch `main`. npm's entry names the workflow file and the environment but not the branch, so this rule is what stops a workflow on any other branch from publishing. No secrets, and no required reviewers.
4. **The tag ruleset** "Protect release tags" (Settings → Rules → Rulesets) targets `v*` and `tuibook@*`: it restricts updates and deletions, so a released tag can't move, and has "Repository admin" on its bypass list, so you can delete a stray tag. Creation stays open: the tag jobs create tags, and refuse one made by hand. Add `tuibook@*` before tuibook's first version pull request merges.

## A package's first version

npm decides the order:

- A Trusted Publisher can only be set up for a package that is already on npm: "Package must exist: The package you're configuring must already exist on the npm registry." ([`npm trust`](https://docs.npmjs.com/cli/v12/commands/npm-trust)). So the first version is published by hand, and has no provenance.
- A new Trusted Publisher entry "must complete its first successful publish within 2 days", or it expires ([Trusted publishing](https://docs.npmjs.com/trusted-publishers), "Trusted publisher configuration expiry"). So it is set up only when the second version is ready.
- An entry made after 3 September 2026 allows only `npm stage publish` unless you also allow `npm publish`, which `release.yml` runs.

`dev/release.ts` knows a package that is not on npm at all: it packs and checks its version as usual, but gives it no publish job, and its tag job fails until the version is on npm. While it waits, later pushes to `main` only warn about it, so other releases go on.

For tuibook, in this order:

1. **The pull request that releases it (TUI-38)**, done: it checked that `npm view tuibook` still answered E404, so the name was free; if someone takes it later, every push to `main` from the merge that sets tuibook's first version on fails the release, until tuibook is renamed. In `packages/tuibook/package.json`, it removed `"private": true` and added `"publishConfig": { "access": "public", "provenance": true }`, as tui-kit has; `test/release.test.ts` fails on a public package without it. It added the first changeset, `"tuibook": minor`, which takes tuibook from 0.0.0 to 0.1.0, and made its README and `GLOSSARY.md` say how to install it. Merging it publishes nothing, because tuibook is still at 0.0.0: the version pull request that the merge opens sets 0.1.0.
2. **Carles: the tag rule.** If not done yet, add `tuibook@*` to the tag ruleset (step 4 of "Set up once").
3. **Carles: merge the version pull request** that sets tuibook 0.1.0. Its release run's Test and pack job prints each tarball's SHA-256 in its "Pack" step, any other package whose version it set is published, and tuibook is left unpublished: "Tag tuibook@0.1.0" fails with "is its first version". Leave the run as it is, and do steps 4 and 5 within 30 days: GitHub reruns a run only up to 30 days after it started, and a tag must never be made by hand. If that passes, publish anyway, and let 0.1.0 stay untagged: the next tuibook version gets its tag as usual.
4. **Carles: publish 0.1.0 by hand**, on your computer, with an npm account that has 2FA and npm 11.5.1 or later (`npm --version`), as the release uses:

   ```sh
   gh run download <run-id> --repo carlesandres/tui-kit --name tarballs --dir tuibook-0.1.0
   cd tuibook-0.1.0
   sha256sum tuibook-0.1.0.tgz   # macOS: shasum -a 256; must match the Pack step's line
   tar -xOzf tuibook-0.1.0.tgz package/package.json | grep -E '"(name|version)"'   # "tuibook" and "0.1.0"
   npm publish ./tuibook-0.1.0.tgz --access public --provenance=false --ignore-scripts
   ```

   `--provenance=false` is needed because the package asks for provenance, which npm can only make in CI. The publish job's other checks on the tarball (its type files, and the rest of what it holds) ran in that run's `pack:check`. If `npm publish` says the version exists already, or npm emails you that someone added you as an owner of tuibook, stop and don't rerun the tag job: someone else published it, and the name is not ours.
5. **Carles: rerun the failed jobs** of that run. "Tag tuibook@0.1.0" finds 0.1.0 on npm and creates the tag and the GitHub Release.
6. **Carles: on npmjs.com**, in tuibook's Settings → Publishing access, choose "Require two-factor authentication and disallow tokens".
7. **Carles: Trusted Publishing, with the second version.** When the next tuibook version pull request is ready to merge, set up the Trusted Publisher in tuibook's Settings on npmjs.com: GitHub Actions, user `carlesandres`, repository `tui-kit`, workflow filename `release.yml`, environment `npm`, and under "Allowed actions" allow `npm publish`. Or from a terminal: `npm trust github tuibook --file release.yml --repository carlesandres/tui-kit --environment npm --allow-publish`.
8. **Carles: within 2 days, merge that version pull request.** Its run publishes tuibook with provenance; check it as in step 6 of "The flow". If the entry expired first, delete it and make it again.

tui-kit went through the same steps for 0.1.0 and 0.2.0, with a required reviewer on the `npm` environment holding its first publish instead of a failing tag job.
