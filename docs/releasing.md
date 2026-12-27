# Releasing

How a version of `@carlesandres/tui-kit` gets to npm. `.github/workflows/release.yml` and `.changeset/config.json` are the sources of truth, and their comments explain each step; when this page and the workflow disagree, the workflow is right: fix this page.

`tuibook`, in `packages/tuibook`, is not released yet. Its `package.json` sets `"private": true`, so npm refuses to publish it and Changesets never versions it (`privatePackages` in `.changeset/config.json`), and `release.yml` only ever packs and publishes the kit. Add no changeset for it until TUI-37 adds it to this flow.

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
3. GitHub starts no `pull_request` run for a pull request that the built-in token opened or updated, so after each push that opens or updates the version pull request, `release.yml`'s **Start CI** job starts `ci.yml` on its branch. GitHub doesn't count checks from a run started that way toward the ruleset on `main`, so that run's last job, **Report Checks to the version pull request**, posts the "Checks" job's result as a commit status named "Checks" on the commit it tested, which the ruleset accepts. A failed run posts a failed "Checks", which blocks the merge. If "Checks" stays at "Expected", see "When something fails".
4. Review the version and the changelog, and merge it. That merge is the release decision; nothing after it asks for approval.
5. On the merge commit, `release.yml` runs three jobs, each only once the one before has passed:
   - **Test and pack** finds that the version is not on npm yet and that this commit set it. It runs the type check and the tests, writes the type files, packs the kit with `--ignore-scripts` and checks the tarball from a throwaway app (`pack:check`).
   - **Publish to npm**, in the `npm` environment, is the only job that can get a token npm accepts (`id-token: write`). It checks out no code and installs nothing. It checks the tarball's name, version and type files, and runs `npm publish --ignore-scripts --provenance` on it.
   - **Tag the release** creates the GitHub Release `vX.Y.Z` on the merge commit, with that version's changelog section, which creates the tag.
6. Check it: `npm view @carlesandres/tui-kit@X.Y.Z dist.attestations.provenance.predicateType` prints `https://slsa.dev/provenance/v1`. npm can take some minutes to show a new version.

Every other push to `main` runs the version job, and the pack job stops at "already on npm".

## When something fails

- **The version pull request's "Checks" stays at "Expected"**: no CI run reported on its newest commit, because the Start CI job failed or the CI run was cancelled. Start the checks again with `gh workflow run ci.yml --repo carlesandres/tui-kit --ref changeset-release/main`, or under Actions → CI → Run workflow on the branch `changeset-release/main`. Approving the waiting run from the "Approve workflows to run" button in the merge box also works: it starts a normal `pull_request` run.
- **The version pull request's "Checks" fails**: if the failure was temporary, rerun the failed jobs of that CI run, which posts the status again. The version pull request changes only the changelog and the version, so a real failure comes from `main`: fix it there in a pull request, whose merge updates the version pull request and starts the checks again.
- **Test and pack fails** in a test, or in `pack:check`: nothing was published. If the failure was temporary, rerun the failed jobs. If it is real, fix it in a pull request with a changeset, which makes the next version; the failed version is never published, and its number is lost.
- **"X.Y.Z was set by <commit>, not by this commit"**: the version commit's own run did not publish it, or was cancelled before it started because later pushes queued behind a running release, and a later push came. Rerun the release run of that commit (`gh run list --workflow release.yml`), so that npm gets exactly the code that was versioned.
- **"has no ## X.Y.Z"**: the version was changed without a changelog section, so outside the version pull request. Put it back on `main`, and add a changeset instead. The check catches a mistake, not a determined committer: merging to `main` is the release decision either way.
- **Publish fails**: rerun the failed jobs; the rerun publishes the same tarball. If npm already has the version from an earlier attempt, it says so and goes on. npm refuses a version it once had and was unpublished: release a new one.
- **Tag the release fails** because `vX.Y.Z` "exists, but not as this job makes it": someone made the tag by hand. Look at it before anything else, then delete it, which the tag ruleset lets only you do as its bypass actor, and rerun the job. Never make a tag or a GitHub Release by hand.
- **Rerunning an old run** also reruns its version job, which rebuilds the version pull request from that older `main`. The next push to `main` puts it right; push nothing to its branch.

## Rules for editing the release workflow

- Only the publish job has `id-token: write`, and it runs no code from the repo or its dependencies: keep build and test steps in the pack job.
- Publish with `--ignore-scripts`, so no package script runs next to the npm token. That also skips `prepack`, so the pack job writes the type files itself (`pack:check` does), and the publish job checks that the tarball holds them.
- Pin every action to a commit SHA, use no caches, and keep `persist-credentials: false` on every checkout.
- A commit status named "Checks" satisfies the ruleset on `main`. Only `ci.yml`'s **Report Checks to the version pull request** job has `statuses: write`; it runs only when `ci.yml` was started on `changeset-release/main`, checks out no code, and posts the result of the "Checks" job that ran before it.
- Trusted Publishing on npm names the file `release.yml` and the environment `npm`. Renaming either breaks publishing until the entry on npm is changed too.

## Set up once, and the first release

These need Carles: they are settings on GitHub and npm that the agents' token can't change, and the first version, which npm only accepts from a person. npm's documentation decides the order:

- A Trusted Publisher can only be set up for a package that is already on npm: "Package must exist: The package you're configuring must already exist on the npm registry." ([`npm trust`](https://docs.npmjs.com/cli/v12/commands/npm-trust)). So the first version is published by hand, and has no provenance.
- A new Trusted Publisher entry "must complete its first successful publish within 2 days", or it expires ([Trusted publishing](https://docs.npmjs.com/trusted-publishers), "Trusted publisher configuration expiry"). So it is set up only when the next version is ready.
- An entry made after 3 September 2026 allows only `npm stage publish` unless you also allow `npm publish`, which `release.yml` runs.
- "Provenance generation is not supported for private repositories, even when publishing public packages." So the repo is public before the first automated release.

### Before the first release

1. **Before making the repo public**, check its Actions secrets and variables, webhooks and deploy keys (it needs none), turn off the Wiki, and set GitHub's commit email to the noreply address.
2. **Make the repo public.**
3. **Actions settings** (Settings → Actions → General): set "Workflow permissions" to "Read repository contents and packages permissions", turn on "Allow GitHub Actions to create and approve pull requests", which the version job needs, and keep "Require approval for all external contributors" for workflows from forks. The ruleset on `main` requires no approvals, so the built-in token's approval can't merge anything.
4. **The `npm` environment** (Settings → Environments → New environment, named `npm`):
   - Under "Deployment branches and tags", choose "Selected branches and tags" and add only the branch `main`. npm's entry names the workflow file and the environment but not the branch, so this rule is what stops a workflow on any other branch from publishing.
   - Add yourself under "Required reviewers", for the first release only (step 8 removes it). Add no secrets.
5. **A tag ruleset** (Settings → Rules → New tag ruleset, target `v*`): restrict updates and deletions, so a released tag can't move, and add "Repository admin" to its bypass list, so you can delete a stray tag. Leave creation open: the release job creates tags, and it refuses one made by hand.

### The first version, by hand

6. Merge the first version pull request. The release run's "Test and pack" job checks the tarball, uploads it and prints its SHA-256 in its "Pack" step. The publish job then waits for your approval: don't approve it yet.
7. On your computer, with an npm account that has 2FA and owns the `@carlesandres` scope:

   ```sh
   gh run download <run-id> --repo carlesandres/tui-kit --name tarball --dir tui-kit-0.1.0
   cd tui-kit-0.1.0
   sha256sum carlesandres-tui-kit-0.1.0.tgz   # macOS: shasum -a 256; must match the Pack step's line
   npm publish ./carlesandres-tui-kit-0.1.0.tgz --access public --provenance=false --ignore-scripts
   ```

   `--provenance=false` is needed because the package asks for provenance, which npm can only make in CI.
8. Approve the waiting publish job. It finds 0.1.0 on npm and publishes nothing, and "Tag the release" creates `v0.1.0`. Then remove yourself from the environment's required reviewers, so that later merges publish without an approval nobody remembers to give.
9. On npmjs.com, in the package's Settings → Publishing access, choose "Require two-factor authentication and disallow tokens".

### Trusted Publishing, with the second version

10. When the next version pull request is ready to merge, set up the Trusted Publisher in the package's Settings on npmjs.com: GitHub Actions, user `carlesandres`, repository `tui-kit`, workflow filename `release.yml`, environment `npm`, and under "Allowed actions" allow `npm publish`. Or from a terminal: `npm trust github @carlesandres/tui-kit --file release.yml --repository carlesandres/tui-kit --environment npm --allow-publish`.
11. Within 2 days, merge the version pull request. Its run publishes with provenance; check it as in step 6 of "The flow". If the entry expired first, delete it and make it again.
