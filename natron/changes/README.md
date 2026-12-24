# Changelog entries

Every pull request that changes the app adds one file here, named after its
topic: `ask-a-colleague.md`. The next release publishes the new files as its
notes, and the desktop app shows them with the update. The full history is on
the [releases page](https://github.com/natrontech/n5code/releases).

```md
- **Ask a colleague to look.** A thread's details can ask someone on the box for a second opinion. They find it in their inbox.
```

- One line per change: a bold title that ends with a period, then what people can do now or what stopped going wrong. Write for someone who uses N5 and never saw the code.
- The notes list new things first, then the fixes. An entry counts as a fix when the commit that adds it starts with `fix`.
- This repository is public: no customer, host or person names.
- No entry is needed when nobody notices the change. Title that pull request `chore:`, `refactor:`, `test:`, `docs:`, `ci:` or `build:`.
- Don't edit an entry after its release. If the feature changes, add a new one. If it goes away, delete the file and say so in a new one.

## When T3 Code releases

The pull request that merges `vX.Y.Z` adds `upstream-vX.Y.Z.md`:

```md
### From T3 Code X.Y.Z

- **Voice notes.** Record audio in the composer for supported models to hear directly.
```

- Take the highlights from T3 Code's own release notes, and leave out what N5 switches off.
- The other files here are the list of what N5 adds. Each of them must still work after the merge. If T3 Code now covers one, remove N5's version, delete its file and say so in this one.

`natron/changelog check origin/main` runs the check that CI runs.
