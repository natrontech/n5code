<p align="center">
  <img src="../assets/prod/logo.svg" width="80" height="80" alt="N5 Code logo" />
</p>

<h1 align="center">N5 Code</h1>

<p align="center">
  <a href="https://github.com/natrontech/n5code/releases/latest"><strong>Download</strong></a> ·
  <a href="https://github.com/pingdotgg/t3code">Upstream: T3 Code</a>
</p>

N5 Code is [Natron](https://natron.io)'s fork of
[T3 Code](https://github.com/pingdotgg/t3code) (MIT) for teams that share
devboxes. It adds a small patch stack on top of upstream releases:

- every thread and message shows which person's client started or sent it;
- scheduled tasks and the team get pages of their own;
- the sidebar filters threads by person.

Upstream's `TRADEMARK.md` asks forks to use their own name and icons, so the
app is **N5 Code** (app id `io.natron.n5`, laptop data in `~/.n5`). The name
follows T3: a letter and a count, and Natron is N plus five letters. The
rename is deliberately small, so upstream releases still merge: the `t3` CLI,
`T3CODE_*` variables, the `t3code://` scheme, translated strings and the
server's folder on a remote host (`~/.t3`) stay as upstream has them. Don't
connect an upstream T3 Code to the same remote host: both would use its
`~/.t3`.

## Install

Every push to `main` publishes unsigned desktop apps for macOS (Apple
silicon), Windows and Linux, and the `t3` server archives, as
`v<upstream tag>-natron.<n>` under
[Releases](https://github.com/natrontech/n5code/releases). Unsigned on
purpose: on macOS, if the app won't open, run
`xattr -dr com.apple.quarantine "/Applications/N5 Code.app"`; on Windows,
SmartScreen, More info, Run anyway. To update, install the newer release (the
app's own updater needs a signed build).

The app's sidebar holds the laptop itself and every devbox as an ssh
environment, as in upstream T3. Over ssh the app starts the server of its own
version on the box and downloads it from this repository's releases when the
box doesn't have it yet.

## Branches and checks

`main` is the latest upstream release merged with the N5 patches. Upstream
releases come in as merges (tag `vX.Y.Z` into `main`), never as a rebase, so
nobody force-pushes. `git log --no-merges <upstream tag>..main` lists the
patches.

Upstream's workflows are disabled here. `n5-ci.yml` runs T3's own checks
(format, knip, i18n, lint, types, tests) on every pull request for what N5
changes; `n5-release.yml` builds and publishes every push to `main`.

## Rules for patches

Every line we change in an upstream file can conflict on the next merge.
Keep the stack small:

- New code in new files over edits in upstream files. Where an upstream file
  must change, change as few lines as possible.
- No renaming, reformatting or moving of upstream code.
- No new database tables or migrations: upstream's migration ids would
  collide. Use what T3 stores already.
- One feature per commit, with a message that says what it changes for
  people. A fix that upstream would take also goes upstream as a PR, so the
  stack shrinks.
- Every pull request that changes the app adds an entry to
  [`natron/changes/`](../natron/changes/README.md), the changelog. CI checks it.
  Those entries are also the list of what must still work after an upstream
  merge.
- UI strings through T3's i18n (`useGT`, `<T>`); `natron/dev check`
  regenerates the catalogs. A changed source string loses its existing
  translations: carry them over by hand.

## Develop on a devbox

Nothing from this repository runs on your laptop: you edit there, a devbox
(any macOS or Linux host you reach over ssh, with git, node and pnpm)
installs, runs and checks.

```bash
export NATRON_BOX=<ssh host alias of the box>
natron/dev init      # once: your own checkout on the box, installed
natron/dev up        # your dev server on the box, tunnelled here; pair once with the printed link
natron/dev sync      # after an edit; the box reloads in about a second
natron/dev check     # format, i18n, lint, types, tests; generated files come back
```

Each person gets their own checkout (`~/work/<name>/t3`), data folder
(`~/.t3-dev/<name>`) and ports on the box; never the box's `~/.t3`.
`natron/dev down` stops your server. Then push a branch and open a pull
request against `main`.

Agents on a box work the same way in their own worktree: `pnpm dev` with
`T3CODE_HOME` and `T3CODE_PORT_OFFSET` of their own.
