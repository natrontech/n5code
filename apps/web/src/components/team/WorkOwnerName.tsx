import { T, Var } from "gt-react";
import { CalendarClockIcon } from "lucide-react";
import type { ReactNode } from "react";

import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { PersonMark } from "./PersonMark";
import type { WorkOwner } from "./workOwners";

/** Natron: the person or schedule something belongs to. */
function WorkOwnerName({ label, kind }: WorkOwner) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1 text-foreground">
      {kind === "schedule" ? (
        <CalendarClockIcon aria-hidden className="size-3.5 shrink-0" />
      ) : (
        <PersonMark label={label} small />
      )}
      <span className="truncate">{label}</span>
    </span>
  );
}

/** Who asked for a pull request, before the account that opened it: "ada with natron-agent". */
export function OwnedAuthor(props: {
  readonly owner: WorkOwner | null;
  /** The account the host names as author. */
  readonly login: string | undefined;
  readonly children: ReactNode;
}) {
  const { owner } = props;
  if (owner === null || owner.label === props.login) return props.children;
  return (
    <span className="inline-flex min-w-0 items-center gap-1">
      <T>
        <Var>
          <WorkOwnerName {...owner} />
        </Var>{" "}
        with <Var>{props.children}</Var>
      </T>
    </span>
  );
}

/** Who has an open thread on an issue. */
export function IssueWorker(props: { readonly owner: WorkOwner }) {
  return (
    <SharedTooltipTrigger
      render={
        <span className="inline-flex min-w-0 max-w-60 items-center gap-1 whitespace-nowrap" />
      }
      label={props.owner.label}
    >
      <T>
        <Var>
          <WorkOwnerName {...props.owner} />
        </Var>{" "}
        is on it
      </T>
    </SharedTooltipTrigger>
  );
}
