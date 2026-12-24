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
devboxes: several people work on one machine, each from the app on their own
laptop, next to agents that run on a schedule. On top of upstream it adds:

- **People.** Every thread, message, answer and approval shows who it came
  from. You can ask a colleague to look at a thread or take one over, and N5
  asks before a click stops a colleague's agent.
- **An inbox.** The questions, approvals and finished runs that are yours.
- **Schedules and History.** Who made a schedule, how each run ended, and
  limits that a box can set for all of them.
- **Pages** for the team, projects, boxes, connectors, and the pull requests
  and issues from GitHub and GitLab.
- **A shared plan.** Claude's limits on a box, and who used them.

Each [release](https://github.com/natrontech/n5code/releases) says what is new.
[`natron/changes/`](../natron/changes) holds the whole list.

Upstream's `TRADEMARK.md` asks forks to use their own name and icons, so the
app is **N5 Code** (app id `io.natron.n5`, laptop data in `~/.n5`). The name
follows T3: a letter and a count, and Natron is N plus five letters. The
rename is deliberately small, so upstream releases still merge: the `t3` CLI,
`T3CODE_*` variables, the `t3code://` scheme, translated strings and the
server's folder on a remote host (`~/.t3`) stay as upstream has them. Don't
connect an upstream T3 Code to the same remote host: both would use its
`~/.t3`.

## Install

Download the app for macOS (Apple silicon), Windows or Linux from
[Releases](https://github.com/natrontech/n5code/releases/latest). It carries no
Apple or Microsoft certificate, so the first start needs a hand:

- macOS: `xattr -dr com.apple.quarantine "/Applications/N5 Code.app"`
- Windows: in SmartScreen, "More info", then "Run anyway"

After that the app offers new releases itself and says what changed. If an
update doesn't install, download the app again.

Your laptop is there from the start. Add a devbox under Boxes, over ssh or with
a link from someone who is on it. Over ssh the app uses the server that already
runs on the box. If none runs, it starts one of its own version, downloaded
from this repository's releases.

## Branches and checks

`main` is the latest upstream release merged with the N5 patches. Upstream
releases come in as merges (tag `vX.Y.Z` into `main`), never as a rebase, so
nobody force-pushes. `git log --no-merges <upstream tag>..main` lists the
patches.

Upstream's workflows are disabled here. `n5-ci.yml` runs T3's own checks
(format, knip, i18n, lint, types, tests) on every pull request for what N5
changes, and looks for the changelog entry. `n5-release.yml` publishes every
push to `main` as `v<upstream tag>-natron.<n>`: the desktop apps, the `t3`
server archives, and the new changelog entries as notes.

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

## Improve N5 from inside N5

Open "Improve" in N5 on a box that has this repository as a project, and say
what should be better. "Point at it" adds the element or area you mean, and the
app's last errors come along unless you take them out. Then:

- "Fix it now" starts an agent, which takes it to a pull request by the rules in
  [`natron/improve.md`](../natron/improve.md).
- "Later" puts it on the list of ideas. A schedule in this project whose name
  starts with `Loop:` can work through them from the top.

The same page shows how far each change is and what the last releases brought.
An idea is stored as a paused one-time schedule named `Idea: …`, so an agent on
the box finds them with `list_scheduled_tasks`.

## Develop on a devbox

Nothing from this repository runs on your laptop: you edit there, a devbox
(any macOS or Linux host you reach over ssh, with git, node and pnpm)
installs, runs and checks.

```bash
export NATRON_BOX=<ssh host alias of the box>
natron/dev init      # once: your own checkout on the box, installed
natron/dev up        # your dev server on the box, open in your browser; every save shows there until Ctrl-C
natron/dev check     # format, i18n, lint, types, tests; generated files come back
```

Each person gets their own checkout (`~/work/<name>/t3`), data folder
(`~/.t3-dev/<name>`) and ports on the box; never the box's `~/.t3`.
`natron/dev down` stops your server. Then push a branch with a
[changelog entry](../natron/changes/README.md) and open a pull request against
`main`.

Agents on a box work the same way in their own worktree: `pnpm dev` with
`T3CODE_HOME` and `T3CODE_PORT_OFFSET` of their own.
