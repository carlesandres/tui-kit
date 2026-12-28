# Philosophy

The decisions behind tui-kit and the reason for each. This document replaces ADRs (separate decision records) in this repo. The vocabulary is in [GLOSSARY.md](../GLOSSARY.md).

## Two apps need it, and both switch to it

**Choice:** a component joins only when house and folio both need it, and both switch to it.

**Why:** the kit holds proven shared code, not guesses about what an app might want.

Tools for developing and documenting components don't need two apps, because no app installs them.

## One component at a time

**Choice:** both apps use a component before work on the next one starts. The order is a dialog with a helper that shortens text by screen width, then shortcut hints, then a one-line text input.

**Why:** what the two apps teach us about one component can shape the next, and nothing sits in the kit half adopted.

## Colours straight from opencode

**Choice:** components take colours straight from the opencode V2 theme, using its token names. The kit has no tokens of its own.

**Why:** that format is already thorough, so a second one would only add a translation layer.

## Glue code follows the same rule

**Choice:** glue code joins the kit only when both apps need it. The exception is a workaround for the opencode package, which lives in the kit from the start.

**Why:** glue code can be a guess like any other code. A workaround answers a known problem in a package both apps will use, so it should be written, and later removed, in one place.

The theme code is the first glue code in the kit: both apps load and switch opencode V2 themes the same way. Its workaround is `resolve.js`, opencode's resolver without the package's import of effect; that import costs about 47 ms and 44 MB at start-up.

## Exact versions

**Choice:** each app installs an exact version of the kit, and pins OpenTUI exactly too.

**Why:** the theme package the kit depends on is released very often and promises no stability, and components depend on how OpenTUI behaves, so an app should change either only on purpose.

## Dependency rules

**Choice:** OpenTUI (`@opentui/core`) is a peer dependency that accepts 0.9.17 and later 0.9 releases, and the kit's own development dependency on it is exact. So are OpenTUI's React renderer (`@opentui/react`), at the same 0.9 range, and React, from 19.2 and before 20. `@opencode/theme` is a regular dependency at an exact version, the release `resolve.js` was copied from, and the kit re-exports the types apps need from it (`ResolvedTheme`, `ThemeDocument`). Apps override the OpenTUI version that `@opencode/theme` pins for itself with their own.

**Why:** an app and the kit must share one OpenTUI, so the app chooses it, and the kit's tests run on one exact version. Both apps draw with React, so the dialog is a React component, and it must use the app's own React and renderer: a second copy of either would not see the app's components or keys. A 0.x release can break things, so the range stops before 0.10. `@opencode/theme` is the other way round: `resolve.js` gives what one release of it gives, so the kit, not each app, chooses that release, and an app can't pick one that disagrees with it. The kit loads it only for its types, so it costs an app nothing at run time. This replaces the rule that each app pins `@opencode/theme` itself. Without the override, an app would install a second OpenTUI, for `@opencode/theme`'s types only.

## A component joins with its stories

**Choice:** a component's first pull request adds its stories, one for each situation it handles, and their pictures, which the README shows. The kit's tests fail while a picture is out of date, or when two stories give the same picture.

**Why:** a reviewer, and an app's author choosing a component, see what it looks like without running anything, and a change to its look shows in the pull request as a changed picture. A story that gives the same picture as another shows nothing new, so its situation is already covered.

## Default behaviours with overrides

**Choice:** components ship with sensible default behaviours (a dialog closes on Esc) that the app can switch off or decide per key press. Looks are never overridden.

**Why:** if components only drew themselves, each app would repeat the same key handling and get it subtly different. If the behaviour were fixed, it would break cases such as a form with unsaved text.

## A dialog keeps keys from the screen behind

**Choice:** while a dialog is open, no key except ctrl+c reaches the app's own key handlers or anything focused behind the dialog. The dialog adds its key listener ahead of every other one, stops each key there, and hands it on itself: to the app's `onKey`, then to Esc, then to the element focused inside the dialog, calling that element's `onKeyDown` and `handleKeyPress` as OpenTUI would. ctrl+c goes on untouched, so an app's own handler and OpenTUI's `exitOnCtrlC` work as if no dialog were open.

**Why:** in OpenTUI, a key goes first to every listener on `renderer.keyInput` (where `useKeyboard` adds the app's), in the order they were added, and then to the focused element. A listener can stop it, but that stops it for the focused element too, so a dialog that stopped keys for the screen behind would also stop them reaching its own text input. Each option in TUI-8 was tested on OpenTUI 0.9.17, with a screen that handles keys itself and an input or textarea focused inside the dialog:

| Option | Result |
|---|---|
| Nothing (each app ignores keys itself) | Works, but every key reaches the screen's handler too, and each app must check whether a dialog is open |
| A listener ahead of the others that stops each key | The screen gets nothing, but neither does the input inside the dialog |
| The same, handing the key on to the element focused inside the dialog | The screen gets nothing; inputs and textareas type, with their own key bindings; ctrl+c still reaches the app and still ends one with `exitOnCtrlC` |
| `@opentui/keymap`: a `key` or `key:after` intercept that consumes the key | Stopping it stops the input too; only preventing its default lets the screen's `useKeyboard` handler see it. Same limit as plain OpenTUI, since the keymap uses the same listener list |
| `@opentui/keymap`: a top-priority layer | A layer only catches the keys bound in it; there is no binding for any key, so every other key goes on to the screen |
| A "dialog open" signal that apps read | Works, but it is the first option with help: each app must still ignore the keys |
| A modal layer in OpenTUI | Doesn't exist in 0.9.17; would need an upstream change |

The third is reliable on 0.9.17: it uses only OpenTUI's public interface (`keyInput.prependListener`, `currentFocusedRenderable`, `onKeyDown`, `handleKeyPress`), and `test/dialog-keys.test.tsx` fails if it stops working, for example after an OpenTUI update. It needs no new dependency. The keymap would have added one to both apps and still not solved it.

**What it guarantees:** while a dialog is open, the app's `useKeyboard` handlers, including ones added after it opened, and any element focused behind it get no key except ctrl+c. Esc closes only the top dialog, once. A dialog opened over another takes the keys until it closes, and then the one below does. Keys reach the screen again once the last dialog closes.

**What it doesn't:** pasted text is not a key, so the app's `usePaste` handlers still get it, as does the focused element; key releases (`keyrelease`) are not stopped; mouse clicks and scrolling are not part of it; OpenTUI's debug console, when focused, gets no keys either. Each app moves its dialog keys from its own handler into the dialog's `onKey`. A listener added with `prependListener` after the dialog opened would run before it. The focused element's `onKeyDown` and `handleKeyPress` are called by the dialog rather than by OpenTUI, so if a later OpenTUI does more than those two for a focused element, the dialog's tests are where it shows.

## A dialog stays clear of the header and footer

**Choice:** a dialog is never taller than the terminal less 2 rows above and 2 below, whether its height comes from the app or from its content, and it follows a resize. An app can change the 2 with `marginY`. Content that doesn't fit is cut inside the frame; the title and hints stay. On a terminal too short for the margin, the margin gives way before the title, the hints or one row of content. Scrolling and the rest of the small-terminal behaviour come in TUI-28.

**Why:** house's command palette grew until its top and bottom borders sat on the rows of the line under the header and the line above the footer, which looks like one broken box. Counting from the terminal's edges, not from each app's header, keeps the dialog independent of the app's layout: 2 rows clear a one-row header or footer and the line beside it.

## Layout options on the dialog

**Choice:** an app chooses where a dialog's title sits (`titlePosition`: inside the frame, the default, or in the top border, as house's command palette has it) and which side its hints sit on (`hintsAlignment`: left, the default, or right). Colours, the border, the dim layer and everything else stay the kit's.

**Why:** both are layout, not colour: house's palette has its title in the border, and other dialogs read better with it inside. The names follow OpenTUI's own `titleAlignment` and `marginY` on a box. A variant is still the way to change a dialog's colours.

## Text widths as OpenTUI draws them

**Choice:** `truncateText` measures text with Bun's `Bun.stringWidth`, not the `string-width` package.

**Why:** the kit is Bun only, so it costs no dependency. It agrees with the cells OpenTUI 0.9.17 draws for every character tested, including emoji made of several code points, flags and keycaps, and a test in `test/truncate-text.test.tsx` checks that agreement against OpenTUI's own drawing.

## Public, on npm

**Choice:** the kit is a public package on npm, `@carlesandres/tui-kit`, and apps install it at an exact version. A version is released through Changesets and published from GitHub Actions with npm's Trusted Publishing and provenance (`docs/releasing.md`). tuibook is released by the same workflow, with its own version, changelog and `tuibook@<version>` tags, while the kit keeps `v<version>`; each package's first version is published by hand.

**Why:** house is public, so anything it depends on must be installable by anyone. A published version replaces the copy script, the pinned commit and the check in each app, and provenance shows the commit and workflow each version was built from. This replaces keeping the kit private, with copies in each app. One workflow for both packages keeps one set of release rules and one npm environment, and a version pull request that changes only one package releases only that one. The kit's tags stay as they were, so apps and links to them don't change. npm accepts a Trusted Publisher only for a package that already exists, which is why a first version needs a person.

## Docs-only pull requests skip the checks

**Choice:** when a pull request changes only Markdown at the root or in `docs/` (not `docs/stories/`), the CI job "Checks" still runs and passes, but skips installing, the type check, the tests and `pack:check`. It decides by comparing GitHub's test merge of the pull request with its base, and anything it can't be sure of runs everything: a push to `main`, a run started by hand, the version pull request, any other file, or a failure of the check itself. `.github/workflows/ci.yml` holds the list and its reasons.

**Why:** docs pull requests can be merged as soon as they are read, without waiting for checks that can't fail on them. Skipping steps rather than the job keeps the "Checks" that `main` requires. The test merge lists exactly what merging would change, whatever the branch's history, and a change of base starts a new run, so a stacked docs pull request can't carry untested code to `main`. `LICENSE` and `docs/stories/` are not docs here, because tests read them.

## TypeScript source and type files, Bun only

**Choice:** the package ships the kit's source as it is: TypeScript, plus JavaScript where the code is copied from opencode or is an oxlint plugin. Bun runs it; Node can't. The only generated part is the type files (`.d.ts`) in `dist/types/`, written from the source each time the package is packed, and never committed.

**Why:** there is no build to maintain, and what apps run is what is in the repo. The type files exist so that apps don't type-check the kit's source under their own settings: they would have to allow `.ts` import paths (`allowImportingTsExtensions`), and every new strict setting in an app would become the kit's problem. Written at each pack, they can't drift from the source, and `pack:check` makes sure the tarball holds them.

## Stories as named exports, next to a shared config

**Choice:** tuibook's story format is a cut-down version of Storybook's CSF 4: a story file imports the project's config, makes one meta, and exports one story per situation. Nothing else from Storybook comes along: no plug-ins, parameters or tags.

**Why:** it reads like what people know from Storybook. A story that imports the config already knows its themes, `setup` and decorators, so a test that imports one story draws it exactly as the tools will.

## A story only mounts

**Choice:** each story has one `mount(renderer, options)` function, and every tool calls only that. Only `tuibook/react` and `tuibook/testing` import React.

**Why:** a tool needs nothing else to draw any story, so another renderer can be added later without changing the stories or the tools.

## Names come from the file that holds the story

**Choice:** a story gets its file and export name from the tool that loads its file, which passes both to `mount`. A test that imports a story has neither, so its title is "Untitled" and its name "Unnamed" unless the meta sets `title` and the story `name`.

**Why:** a JavaScript value never knows the name it is exported under. Reading it from a stack trace would guess, and writing it onto the exported story would change the object the test imported. The names matter to the pictures and the browser, which load the files; a test that needs them sets them.

## A broken story fails its test

**Choice:** tuibook catches errors while a story is drawn and rejects `renderStory` with the same error, as it does for an error in `setup` or `play`. An error while drawing that the story hits after that, such as when a timer changes its state, is thrown by the next `press` or `type`, or else by `dispose`, after the renderer is destroyed. No error is thrown twice, and the capture command counts such a story as failed.

**Why:** OpenTUI's React renderer catches drawing errors itself and draws them as red text, so a test would pass on a broken story, or on a blank screen. `dispose` is the last moment a test still holds the story. With `await using`, a test that fails on its own keeps its error: JavaScript throws a `SuppressedError` that holds both.

**What it doesn't:** OpenTUI also catches an error thrown inside a key handler and only logs it, outside React, so `press` resolves as if nothing broke. An error from a timer that fires after `dispose` is never seen. An error thrown outside React, such as inside a timer's callback, can't be traced to the story that threw it, so `renderStory` leaves it to `bun test`, which fails the test with it; the capture command reports it with the story that was running, says it may come from an earlier one, and exits with 1.

## Pictures drawn in memory

**Choice:** `tuibook capture` draws each story with OpenTUI's test renderer, through the same code as `renderStory`, reads the screen with `captureSpans`, and saves an SVG picture and a text copy. The renderer is told nothing about the machine: no remote-session guess, no environment variables, the story's own size and a fixed background.

**Why:** it needs no terminal, font or browser, so it works the same on any machine and in CI, and two runs of the same code give the same bytes, so a changed picture in a pull request is a changed screen. SVG is text, so the change can be read in the diff, and the text copy shows it plainly.

## A story is done when OpenTUI has nothing left to draw

**Choice:** after `play`, capture waits until OpenTUI's renderer has no frame scheduled and isn't running, and React has finished what that drawing started, then reads the screen. A story still changing after 10 seconds, or whose `setup` or `play` hasn't ended by then, fails, and its renderer is destroyed at once, so it can't draw over the next story.

**Why:** a fixed wait would be too short on a slow machine and slow on a fast one. OpenTUI knows when it has a frame to draw, and an animation keeps it running, so it never settles and fails with a clear message instead of making a different picture each run. A timer that hasn't fired yet can't be seen, so it isn't waited for.

## tuibook writes the SVG itself

**Choice:** tuibook turns the screen into SVG with its own code and no dependency. Each run of text is stretched to the exact width of its cells, and a wide character or emoji gets a run of its own. Box-drawing lines and blocks are drawn as rectangles, and rounded corners as arcs. Every character of the story's text is escaped, and characters XML can't hold become U+FFFD. Where a story leaves a colour to the terminal, the picture uses a black background, white text and the standard 16 colours, the same as OpenTUI's test renderer draws with.

**Why:** a viewer's monospace font is never exactly as wide as a terminal cell, so text without a set width drifts off its column, and line characters drawn as text leave gaps between rows. A library would be a dependency for a few hundred lines. Escaping keeps a story's text, such as a title, from adding markup to a file that GitHub and the docs show. A terminal's own palette differs from machine to machine, so it can't be in the picture.

**What it doesn't:** dashed and diagonal line characters stay text. Dim text is drawn halfway between its colour and the background, which terminals do differently.

## A docs page per component, in Markdown

**Choice:** capture writes a Markdown page for each story title next to the pictures, with each story's name, description and picture. A story's text is escaped character by character: a backslash before each ASCII punctuation character, an empty element, `<span></span>`, before each `.`, `:`, `@` and `$` that follows other text, and a zero-width space before text that starts with `$`. Two titles that give the same page name stop the run.

**Why:** GitHub shows a Markdown file with its pictures, so anyone can look through the stories with no website to run or keep up. Unescaped, a story's text could add markup or a link to a page that GitHub shows. A backslash is Markdown's own escape, but GitHub still finds URLs, `www.` addresses, email addresses, `:emoji:` names and `$maths$` in escaped text. With GitHub's Markdown renderer, tested in December 2026, it finds none across an HTML element, which shows nothing when it is empty, and it doesn't draw a paragraph that starts with an invisible zero-width space as maths. An HTML comment stopped links but not emoji or maths. A page per title, not per file, is how Storybook groups stories. Refusing a second title for a page name keeps one component from overwriting another's page.

**What it doesn't:** the page's source is hard to read, since nearly every punctuation mark has a backslash. A description keeps its paragraphs, but not its other line breaks or its indentation.

## A page keeps the order of the file

**Choice:** a docs page lists a file's stories in the order the file defines them. Each story counts the stories made before it, as `order`, and capture sorts a file's exports by that number. Stories from two files that share a title come file by file, the files sorted by path.

**Why:** JavaScript lists a module's exports by name, so a page in export order put "Content Too Long" before "Title Inside", and an author couldn't put the default look first. A file makes its stories from top to bottom, so the count follows the file, whatever was loaded before it and on any machine; only the order within a file is used, never the number itself. Reading the order from the file's source would need a parser.

## Capture deletes only what it recorded

**Choice:** each run writes `stories.json` in the output folder, the list of files it saved there, and the next run deletes the listed files it no longer makes. A name on the list counts only if capture could have made it, and only a plain file with exactly that name directly in the folder is deleted. A run in which any story fails deletes nothing and writes no docs page, and keeps the old names on the list. A file that a run fails to delete stays on the list too.

**Why:** the pictures of a removed story would otherwise stay in the docs, looking current. Deleting every file in the folder that a run didn't make would also take a person's own files there. Anyone can edit the list, so it isn't trusted: a name with a folder in it, another kind of file, a link, a folder, or a name that matches a file only by its case can't make capture delete or read anything outside the folder, or anything it didn't write. A failing story's files can't be told from a removed story's, so they must not be deleted. Deleting nothing in such a run is simpler than recording which story made each file, and the next run with none failing catches up. A file dropped from the list before it is gone would stay in the folder with nothing to delete it. A failed story's section can't be written, and a page without it would look as if the story had been removed.

**What it doesn't:** a run writes over a person's own file that has a name it makes, such as `notes.md` for the title "Notes", as it always did for pictures. The output folder is tuibook's.

## `--check` is a run that writes nothing

**Choice:** `tuibook capture --check` works out what a run would write and delete, compares that with the folder, lists each difference and exits with 1 if there is one. `--theme` is not special: a run with it records and deletes like any other, and `--check` needs the same `--theme` as the run that made the files.

**Why:** a check that shares every step of a run can't disagree with it. The same code makes the same bytes on any machine, so any difference is real, and CI can fail a pull request whose pictures don't match its code. A run with `--theme` writes the same file names as one without, so treating it as a preview that records nothing would leave files that no record knows about. tuibook's own tests check a set of committed files made on another machine, so a change that makes the bytes depend on the machine fails in CI.

## A key press waits for the key

**Choice:** `press` waits until OpenTUI has delivered the key to the story, then lets React finish and draws the screen. A key that never arrives fails after a second.

**Why:** OpenTUI reads a key a moment after it is sent, and a lone Esc only after its parser's timeout, which tells it apart from the start of a longer key. A fixed wait would be too short on a slow machine and slow on a fast one, and a key pressed too soon after Esc reads as alt and that key.

## Postponed

**Choice:** no theme standard, theme checker, theme grades or theme collection for now.

**Why:** sharing components between two apps needs none of them. The 33 themes the kit holds are not such a collection: they are opencode's own themes, unchanged, which both apps already shipped.

