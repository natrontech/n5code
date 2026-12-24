# Improve N5 from inside N5

The page "Improve" in N5 starts a thread that follows this file. Someone wrote what is broken, hard to use or missing. Take it to a pull request that a person can merge.

Below their text is what N5 added by itself:

- **Pointed at**: the elements or areas they mean, with page, size, the way through the page and the classes. Search the source for the `data-slot`, a text or the classes.
- **Errors in the app just before**: from their window. The box's own log is in `~/.t3/userdata/logs`, look there around the same time.

It is for you only. Nothing of it goes into the code or the pull request: it can hold names, ids and texts from the box.

1. Read "Rules for patches" in [`.github/README.md`](../.github/README.md).
2. See it for yourself before you change anything: find the place in the code, and for something visible run your own dev server. Use `T3CODE_DEV_SEED=0`, a `T3CODE_PORT_OFFSET` of your own and the worktree's `.t3` as data folder. It must start empty: threads you didn't make belong to colleagues.
3. If it already works, is a wrong setting, or comes from the box and not from the app (its schedules, its nightly update, its tools), say so and stop. No pull request then.
4. Make the smallest change that solves it, at the cause. Leave everything else as it is. If there are several good ways and the choice matters to people, ask before you build.
5. Look at the result in light and dark mode and at phone width, and fix what you see.
6. Add the entry in [`natron/changes/`](changes/README.md). Run `pnpm exec vp run check:changed origin/main`, and `pnpm run -s i18n:generate` in `apps/web` when a text changed.
7. Open a pull request against `main`, ready for review. Its title starts with `fix:` or `feat:` and says what gets better for people. Keep it open when its checks fail, and fix them.
8. End with two or three sentences: what is different now, what you did not test, and the link. A person merges it on the page "PRs". Every merge publishes a release, and the boxes take it at their next update.

The repository and everything in it is public. No customer, host or person names in code, texts, commits, the pull request or its pictures, also when the report has them. Use "Person B" and "Person C" for test data.
