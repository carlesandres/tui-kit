# Releasing

How a version of `@carlesandres/tui-kit` gets to npm. `.github/workflows/release.yml` and `.changeset/config.json` are the sources of truth, and their comments explain each step; when this page and the workflow disagree, the workflow is right: fix this page.

## The flow

1. A pull request that changes what apps install adds a changeset: `bun run changeset`, or a file in `.changeset/` by hand:

   ```markdown
   ---
   "@carlesandres/tui-kit": patch
   ---

   <What apps notice> now <outcome>, so <why it matters>.
   ```

   Use `minor` for anything new, or anything that breaks an app while the kit is below 1.0, and `patch` otherwise. CI, workflow, docs, test-only and refactoring changes need none. A dependency update that apps would notice does.
2. Each push to `main` with changesets waiting makes `release.yml`'s version job open or update the "chore: version packages" pull request. It deletes the changesets, writes them into `packages/tui-kit/CHANGELOG.md`, and sets the version in `packages/tui-kit/package.json`. Never push to its branch, `changeset-release/main`: the job rebuilds it on every push. To change a line of the changelog, edit its changeset on `main`.
3. GitHub starts no workflow for a pull request that the built-in token opened, so the version pull request has no "Checks" at first, and the ruleset on `main` blocks it. Close it and reopen it: that starts CI. Do it again after each push that updates it.
4. Review the version and the changelog, and merge it. That merge is the release decision; nothing after it asks for approval.
5. On the merge commit, `release.yml` runs three jobs, each only once the one before has passed:
   - **Test and pack** finds that the version is not on npm yet and that this commit set it. It runs the type check and the tests, writes the type files, packs the kit with `--ignore-scripts` and checks the tarball from a throwaway app (`pack:check`).
   - **Publish to npm**, in the `npm` environment, is the only job that can get a token npm accepts (`id-token: write`). It checks out no code and installs nothing. It checks the tarball's name, version and type files, and runs `npm publish --ignore-scripts --provenance` on it.
   - **Tag the release** creates the GitHub Release `vX.Y.Z` on the merge commit, with that version's changelog section, which creates the tag.
6. Check it: `npm view @carlesandres/tui-kit@X.Y.Z dist.attestations.provenance.predicateType` prints `https://slsa.dev/provenance/v1`. npm can take some minutes to show a new version.

Every other push to `main` runs the version job, and the pack job stops at "already on npm".

## When something fails

- **Test and pack fails** in a test, or in `pack:check`: nothing was published. If the failure was temporary, rerun the failed jobs. If it is real, fix it in a pull request with a changeset, which makes the next version; the failed version is never published, and its number is lost.
- **"X.Y.Z was set by <commit>, not by this commit"**: the version commit's own run did not publish it, and a later push came. Rerun the release run of that commit (`gh run list --workflow release.yml`), so that npm gets exactly the code that was versioned.
- **"has no ## X.Y.Z"**: the version was changed outside the version pull request. Put it back on `main`, and add a changeset instead.
- **Publish fails**: rerun the failed jobs; the rerun publishes the same tarball. If npm already has the version from an earlier attempt, it says so and goes on. npm refuses a version it once had and was unpublished: release a new one.
- **Tag the release fails** because `vX.Y.Z` "exists, but not as this job makes it": someone made the tag by hand. Look at it before anything else, then delete it and rerun the job. Never make a tag or a GitHub Release by hand.

## Rules for editing the release workflow

- Only the publish job has `id-token: write`, and it runs no code from the repo or its dependencies: keep build and test steps in the pack job.
- Publish with `--ignore-scripts`, so no package script runs next to the npm token. That also skips `prepack`, so the pack job writes the type files itself (`pack:check` does), and the publish job checks that the tarball holds them.
- Pin every action to a commit SHA, use no caches, and keep `persist-credentials: false` on every checkout.
- Trusted Publishing on npm names the file `release.yml` and the environment `npm`. Renaming either breaks publishing until the entry on npm is changed too.

## Set up once, before the first release

These need Carles: they are settings on GitHub and npm that the agents' token can't change.
