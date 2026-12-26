import { type EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { parseThreadLinkHref } from "@t3tools/shared/threadLinks";
import type { ReactNode } from "react";

import type { CommandPaletteActionItem } from "./CommandPalette.logic";

// Parts of an ID are divided by colons, and the last part is a UUID.
const THREAD_ID = /^(?:[\w%-]+:)*[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;

/**
 * Natron: the threads a pasted link or ID can mean, so a colleague's link opens from the search.
 * An ID alone, such as the `N5-Thread:` line of an agent's commit, names no machine: it can be on
 * each one this app knows.
 */
export function pastedThreadRefs(
  query: string,
  environmentIds: ReadonlyArray<EnvironmentId>,
  appOrigins: ReadonlyArray<string> = [],
): ReadonlyArray<ScopedThreadRef> {
  const pasted = query.trim().replace(/^N5-Thread:\s*/i, "");
  const link = parseThreadLinkHref(pasted, appOrigins);
  const threadId = link?.threadId ?? (THREAD_ID.test(pasted) ? ThreadId.make(pasted) : null);
  if (threadId === null) return [];
  return (link?.environmentId ? [link.environmentId] : environmentIds).map((environmentId) => ({
    environmentId,
    threadId,
  }));
}

/** The row of each thread already listed, or else one that opens it: it can be older or archived. */
export function pastedThreadItems(input: {
  readonly refs: ReadonlyArray<ScopedThreadRef>;
  readonly threadItems: ReadonlyArray<CommandPaletteActionItem>;
  readonly title: string;
  readonly icon: ReactNode;
  readonly environmentLabel: (environmentId: EnvironmentId) => string | undefined;
  readonly open: (ref: ScopedThreadRef) => Promise<void>;
}): ReadonlyArray<CommandPaletteActionItem> {
  const listed = input.threadItems.filter((item) =>
    input.refs.some(
      (ref) =>
        ref.threadId === item.threadRef?.threadId &&
        ref.environmentId === item.threadRef.environmentId,
    ),
  );
  if (listed.length > 0) return listed;
  return input.refs.map((ref) => ({
    kind: "action",
    value: `pasted-thread:${ref.environmentId}:${ref.threadId}`,
    searchTerms: [],
    title: input.title,
    description: input.environmentLabel(ref.environmentId),
    icon: input.icon,
    run: () => input.open(ref),
  }));
}
