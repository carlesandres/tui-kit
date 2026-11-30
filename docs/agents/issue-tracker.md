# Issue tracker: Linear

Issues, specs and tickets for this repo live in Linear: team `Tui-kit` (`TUI`), with identifiers like `TUI-12`. Each piece of work sits in a project of that team, such as `First version`. Use the Linear MCP tools for all operations. Never use `gh issue`, and never write spec or ticket files in the repo.

The `linear` skill holds the rules for writing and working issues. Load it before any operation below; where this file and that skill disagree, the skill wins.

## Conventions

- **Create an issue**: `save_issue` with `team`, `project`, `title` and `description`. Search first with `list_issues` (`query`) to avoid a duplicate.
- **Read an issue**: `get_issue`, then `list_comments` for the discussion (`get_issue` does not return comments).
- **List issues**: `list_issues` filtered by `team`, `project`, `state` and `label`.
- **Make an issue a sub-issue of a parent**: `save_issue` with `parentId`.
- **Blocking**: Linear's native relations. Pass `blockedBy` (or `blocks`) on `save_issue`; do not write a "Blocked by" section in the body. A ticket is unblocked when every blocker is Done or Canceled.
- **Comment on an issue**: `save_comment` with `issueId`. On a synced issue this stays private to Linear unless posted as a reply in the synced thread (see the `linear` skill).
- **Apply / remove labels**: `save_issue` with `addLabels` / `removeLabels`. Never `labels`, which replaces the whole set.
- **Close**: finished work closes itself when its PR merges (`Fixes <ID>` in the PR description). To close without a PR, post the reason with `save_comment`, then `save_issue` with `state` `Done`, or `Canceled` for work that will not be done. Never delete issues.

## Issue shapes

- **Spec**: one issue titled `Spec: <feature>`, with the spec template as its body.
- **Ticket**: a sub-issue of the spec. Title is imperative and specific. Body uses the `linear` skill's format: "What to build" goes under `## Context`, acceptance criteria under `## Done when`, anything else under `## Notes`. Omit the "Parent" and "Blocked by" sections; `parentId` and `blockedBy` carry them.
- A milestone, when the project has one for this work, is set on the spec and every ticket.

## Triage roles

The five state roles are workspace labels in the `Triage` group, with the same names: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. An issue carries at most one. `wontfix` also moves the issue to `Canceled` with a comment giving the reason.

The category roles map to the existing type labels: `bug` is `Bug`; `enhancement` is `Feature` (new behaviour) or `Improvement` (better existing behaviour).

**PRs as a request surface: no.**

## Authority

Publishing a spec or tickets the user asked for needs no further approval. Work an agent found by itself is suggested first and created only once the user approves.

## When a skill says "publish to the issue tracker"

Create a Linear issue as above.

## When a skill says "fetch the relevant ticket"

Read it as in **Read an issue** above. The user will normally pass an identifier such as `TUI-12` or a Linear URL.

## Wayfinding operations

Used by `/wayfinder`. The **map** is a single issue with **child** issues as tickets.

- **Map**: one issue titled `Map: <effort>`, holding the Notes / Decisions-so-far / Fog body.
- **Child ticket**: a sub-issue of the map (`parentId`). The ticket type (`research` / `prototype` / `grilling` / `task`) is the first line of its body, as `Type: <type>`.
- **Blocking**: see **Blocking** under Conventions.
- **Frontier query**: `list_issues` with `parentId` set to the map, open states only; drop any with an open blocker or an assignee; first in map order wins.
- **Claim**: `save_issue` with `assignee: "me"` and `state: "In Progress"`, the session's first write.
- **Resolve**: `save_comment` with the answer, then `save_issue` with `state: "Done"`, then append a context pointer to the map's Decisions-so-far with `patch`.
