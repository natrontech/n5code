import type { ScopedProjectRef } from "@t3tools/contracts/environment";
import { T, useGT } from "gt-react";
import { TriangleAlertIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { useQuietThreadShells } from "~/state/entities";
import { useIsShared, useOwnership } from "~/state/n5";
import { otherInCheckout } from "./sharedCheckout";

/** Natron: before a thread starts in a folder where a colleague's agent is changing files. */
export function SharedCheckoutNote(props: {
  readonly projectRef: ScopedProjectRef;
  readonly onUseWorktree: () => void;
}) {
  const gt = useGT();
  const threads = useQuietThreadShells();
  const { ownsThread } = useOwnership();
  const shared = useIsShared(props.projectRef.environmentId);
  const name = shared ? otherInCheckout(threads, props.projectRef, ownsThread) : null;
  if (name === null) return null;
  return (
    <div
      role="status"
      className="mt-2 flex flex-wrap items-center justify-center gap-x-2 gap-y-1.5 text-xs text-muted-foreground"
    >
      <span className="inline-flex items-center gap-1.5">
        <TriangleAlertIcon aria-hidden className="size-3.5 shrink-0 text-warning" />
        {gt`${{ name }} has an agent at work in this checkout`}
      </span>
      <Button type="button" size="xs" variant="outline" onClick={props.onUseWorktree}>
        <T>Use a new worktree</T>
      </Button>
    </div>
  );
}
