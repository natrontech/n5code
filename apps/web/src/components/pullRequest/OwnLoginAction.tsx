import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { PullRequestDetail } from "@t3tools/contracts/pullRequest";
import { useGT } from "gt-react";
import { ExternalLinkIcon } from "lucide-react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { ensureLocalApi } from "~/localApi";
import { useIsShared } from "~/state/n5";
import { ownLoginStep } from "./ownLoginStep";

/** What a person has to do themselves on the host, on a box whose shared account may not. */
export function useOwnLoginStep(environmentId: EnvironmentId, detail: PullRequestDetail | null) {
  const shared = useIsShared(environmentId);
  return shared && detail ? ownLoginStep(detail) : null;
}

/** Natron: the way on when a box's shared account may not approve or merge a pull request. */
export function OwnLoginAction({
  step,
  url,
  host,
}: {
  readonly step: NonNullable<ReturnType<typeof ownLoginStep>>;
  readonly url: string;
  readonly host: string;
}) {
  const gt = useGT();
  const label = step === "approve" ? gt`Approve on ${{ host }}` : gt`Merge on ${{ host }}`;
  return (
    <SharedTooltipTrigger
      side="bottom"
      label={gt`This box's account can't do this. On ${{ host }} you do it under your own name.`}
      render={
        <Button
          size="xs"
          // Never the box's browser, where nobody is signed in as themselves.
          onClick={() => void ensureLocalApi().shell.openExternal(url)}
        />
      }
    >
      <ExternalLinkIcon aria-hidden className="size-3.5" />
      {label}
    </SharedTooltipTrigger>
  );
}
