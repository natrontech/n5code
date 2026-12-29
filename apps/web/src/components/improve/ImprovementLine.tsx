import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";

import { runStatusPresentation } from "~/components/runs/runStatus";
import { RelativeTimeLabel } from "~/components/sidebar/SidebarThreadRow";
import { PersonMark } from "~/components/team/PersonMark";
import { pullRequestPage, ScheduleMark } from "~/components/team/ThreadLine";
import { Button } from "~/components/ui/button";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { cn } from "~/lib/utils";
import { isScheduled, personsTurn } from "~/state/inbox";
import { currentStatus, NEEDS_PERSON, threadKey, useStarterName } from "~/state/n5";
import { pullRequestEnvironment } from "~/state/pullRequests";
import { useAtomCommand } from "~/state/use-atom-command";
import { type Improvement, plainTitle, shortVersion, STAGES } from "./improvements";

type Gt = ReturnType<typeof useGT>;
type Tone = "quiet" | "good" | "waiting" | "bad";

const TEXT_TONE: Record<Tone, string> = {
  quiet: "",
  good: "font-medium text-success-foreground",
  waiting: "font-medium text-warning-foreground",
  bad: "font-medium text-destructive-foreground",
};
const TRACK_TONE: Record<Tone, string> = {
  quiet: "bg-foreground/45",
  good: "bg-success",
  waiting: "bg-warning",
  bad: "bg-destructive",
};

function pullRequestState(gt: Gt, { link }: Improvement): [string, Tone] {
  const snapshot = link?.snapshot;
  if (link === null || !snapshot) return [gt`Pull request`, "quiet"];
  if (snapshot.checksState === "failing") return [gt`Checks failing`, "bad"];
  if (snapshot.mergeability === "conflicting") return [gt`Has conflicts`, "bad"];
  if (snapshot.reviewDecision === "changes-requested") return [gt`Changes requested`, "waiting"];
  if (snapshot.isDraft) return [gt`Draft`, "quiet"];
  if (snapshot.checksState === "pending") return [gt`Checks running`, "quiet"];
  const turn = personsTurn(link);
  if (turn === "merge") return [gt`Ready to merge`, "good"];
  if (turn === "review") return [gt`Review required`, "waiting"];
  return [gt`Pull request`, "quiet"];
}

function describe(gt: Gt, improvement: Improvement): [string, Tone] {
  const { stage, thread, release, working, waiting } = improvement;
  if (stage === "released") {
    return [gt`Released in ${{ version: shortVersion(release?.version ?? "") }}`, "good"];
  }
  if (stage === "merged") return [gt`Merged, in the next release`, "quiet"];
  if (stage === "pull-request" && !working) return pullRequestState(gt, improvement);
  const answered =
    !working &&
    !NEEDS_PERSON.has(currentStatus(thread)) &&
    thread.latestRun?.status === "completed";
  const status = answered ? undefined : runStatusPresentation(gt, thread)?.label;
  return [status ?? gt`Has an answer`, waiting ? "waiting" : "quiet"];
}

/** The server stops reading a settled thread's pull request, so the line that shows it open asks. */
function useSettledPullRequest({ thread, link, stage }: Improvement) {
  const invalidate = useAtomCommand(pullRequestEnvironment.invalidate, { reportFailure: false });
  useLiveRefresh(
    () => {
      if (link === null) return false;
      const { host, repository, number } = link;
      void invalidate({
        environmentId: thread.environmentId,
        input: { reference: { projectId: thread.projectId, host, repository, number } },
      });
    },
    {
      enabled: stage === "pull-request" && thread.settledAt !== null,
      key: `improvement:${threadKey(thread.environmentId, thread.id)}`,
      refreshOnShow: true,
    },
  );
}

/** One change to N5 and how far it is, from the thread that makes it to the release that has it. */
export function ImprovementLine({ improvement }: { readonly improvement: Improvement }) {
  const gt = useGT();
  const starterName = useStarterName();
  useSettledPullRequest(improvement);
  const { thread, link, stage, at } = improvement;
  const [label, tone] = describe(gt, improvement);
  const reached = STAGES.indexOf(stage);
  return (
    <div className="flex items-center hover:bg-accent/50">
      <Link
        to="/$environmentId/$threadId"
        params={{ environmentId: thread.environmentId, threadId: thread.id }}
        className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
      >
        {isScheduled(thread) ? <ScheduleMark /> : <PersonMark label={starterName(thread)} />}
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="line-clamp-2 text-sm wrap-anywhere">
            {plainTitle(link?.snapshot?.title ?? thread.title)}
          </span>
          <span className="flex h-4 min-w-0 flex-wrap items-center gap-x-2 overflow-hidden text-xs/4 text-muted-foreground">
            <span aria-hidden className="flex shrink-0 gap-0.5">
              {STAGES.map((name, index) => (
                <span
                  key={name}
                  className={cn(
                    "h-1 w-3.5 rounded-full transition-colors",
                    index <= reached ? TRACK_TONE[tone] : "bg-border",
                  )}
                />
              ))}
            </span>
            <span className={TEXT_TONE[tone]}>{label}</span>
            <span className="tabular-nums">
              <RelativeTimeLabel timestamp={at} />
            </span>
          </span>
        </span>
      </Link>
      {link !== null && stage === "pull-request" && improvement.waiting ? (
        <Button
          size="xs"
          variant="outline"
          className="me-3"
          render={<Link {...pullRequestPage(thread, link)} />}
        >
          <T>Review</T>
        </Button>
      ) : null}
    </div>
  );
}
