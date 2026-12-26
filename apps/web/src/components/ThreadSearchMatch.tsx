import { T, useGT, useMessages } from "gt-react";
import { searchMatchHintLabel } from "@t3tools/shared/paletteSearchCopy";
import {
  findSearchTokenRanges,
  splitSearchText,
  type SearchMatchHint,
  type SearchRange,
} from "@t3tools/shared/paletteSearch";
import { cn } from "~/lib/utils";
import { markdownProseDirection, textDirection } from "~/textDirection";
import type { EnvironmentThreadSearchMatch } from "@t3tools/client-runtime/state/thread-search";
import { scheduledTaskIdOfOrigin } from "@t3tools/shared/scheduleOrigin";
import { useOtherStarter } from "~/state/n5";

/** `text` with each range in semibold foreground. */
function HighlightedSearchText(props: {
  text: string;
  ranges: ReadonlyArray<SearchRange>;
  direction: ReturnType<typeof textDirection>;
}) {
  return (
    <bdi className="min-w-0 truncate" dir={props.direction}>
      {splitSearchText(props.text, props.ranges).map((part) =>
        part.highlighted ? (
          <mark className="bg-transparent font-semibold text-foreground" key={part.start}>
            {part.text}
          </mark>
        ) : (
          part.text
        ),
      )}
    </bdi>
  );
}

/** Why a row matched when its title does not show it: the field and its match. */
export function SearchMatchHintLine(props: { hint: SearchMatchHint }) {
  const gt = useGT();
  const messages = useMessages();
  return (
    <span className="flex min-w-0 gap-1 text-xs text-muted-foreground/85">
      <span className="shrink-0 text-muted-foreground/70">
        {gt`${{ label: searchMatchHintLabel(props.hint.field, messages) }}:`}
      </span>
      <HighlightedSearchText
        text={props.hint.text}
        ranges={props.hint.ranges}
        direction={textDirection(props.hint.text)}
      />
    </span>
  );
}

export type SearchHitSender = Pick<EnvironmentThreadSearchMatch, "environmentId" | "author">;

/** Natron: who sent the message. On a shared box that can be a colleague or a schedule. */
function UserMessageSender({ environmentId, author }: SearchHitSender) {
  const gt = useGT();
  const other = useOtherStarter(environmentId, author ?? null);
  if (other === null) return <T>You:</T>;
  const label = scheduledTaskIdOfOrigin(other) === null ? other.label : gt`Schedule`;
  return gt`${{ label }}:`;
}

export function ThreadSearchMatchExcerpt(props: {
  match: {
    readonly sender: SearchHitSender;
    readonly source: "user" | "assistant";
    readonly snippet: string;
    readonly query: string;
  };
}) {
  const isUser = props.match.source === "user";
  return (
    <span className="flex min-w-0 gap-1 text-xs text-muted-foreground/85">
      <span className={cn("shrink-0", isUser ? "text-info-foreground" : "text-success-foreground")}>
        {isUser ? <UserMessageSender {...props.match.sender} /> : <T>Agent:</T>}
      </span>
      <HighlightedSearchText
        text={props.match.snippet}
        ranges={findSearchTokenRanges(props.match.snippet, props.match.query)}
        direction={markdownProseDirection(props.match.snippet)}
      />
    </span>
  );
}
