import { T, useGT, useMessages } from "gt-react";
import { ChartNoAxesColumnIcon, PlugIcon, ServerIcon, WrenchIcon } from "lucide-react";
import type { ReactNode } from "react";

import { useMarkThreadVisited } from "~/hooks/useThreadActions";
import { type InboxPullRequest, type InboxThread, isScheduled, type useInbox } from "~/state/inbox";
import { threadKey, threadSchedule, useScheduleByThread, useStarterName } from "~/state/n5";
import { boxTroubleText } from "../boxes/boxTrouble";
import { askedLine } from "../chat/lookRequestText";
import { PersonMark } from "../team/PersonMark";
import { AttentionLine, PullRequestLine, ScheduleMark, ThreadLine } from "../team/ThreadLine";
import { usePlaceOf } from "../team/usePlaceOf";
import { useFixWithAgent } from "../upkeep/useUpkeepActions";
import { Button } from "../ui/button";
import { InboxAlertsOffer } from "./InboxAlertsOffer";

/** Natron: everything that waits for this person, then what finished while they were away. */
export function InboxPanel(props: {
  readonly inbox: ReturnType<typeof useInbox>;
  readonly onOpenItem: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const markVisited = useMarkThreadVisited();
  const fixWithAgent = useFixWithAgent();
  const { waiting, finished, pullRequests, boxes, upkeep, connectors, limits, urgent } =
    props.inbox;
  return (
    <div
      // Every row is a link; opening one is done with the list.
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("a")) props.onOpenItem();
      }}
      className="flex max-h-[min(36rem,var(--available-height))] flex-col"
    >
      <h2 className="shrink-0 px-3 pt-3 pb-1 text-sm font-semibold">
        {gt({ context: "what waits for this person" })`Inbox`}
      </h2>
      <div className="min-h-0 overflow-y-auto pb-1.5">
        {urgent + pullRequests.length + finished.length === 0 ? (
          <p className="px-3 pt-1 pb-4 text-sm text-muted-foreground">
            <T>Nothing waits for you. Threads that need an answer or finish show up here.</T>
          </p>
        ) : null}
        {urgent > 0 ? (
          <Section title={gt`Needs you`}>
            <Threads entries={waiting} />
            {boxes.map((trouble) => (
              <AttentionLine
                key={trouble.environment.environmentId}
                to="/boxes"
                icon={<ServerIcon />}
                title={trouble.environment.label}
                detail={boxTroubleText(gt, m, trouble)}
              />
            ))}
            {upkeep.map(({ environmentId, box, folder, job }) => (
              <div key={`${environmentId}\n${job.id}`} className="flex flex-col">
                <AttentionLine
                  to="/boxes"
                  icon={<WrenchIcon />}
                  title={gt`${{ job: job.name }} failed on ${{ box }}`}
                  detail={job.summary}
                />
                {job.fixPrompt ? (
                  <Button
                    size="xs"
                    variant="outline"
                    className="ms-12 mb-2 self-start"
                    onClick={() => {
                      props.onOpenItem();
                      void fixWithAgent(environmentId, folder, job);
                    }}
                  >
                    {gt`Fix with an agent`}
                  </Button>
                ) : null}
              </div>
            ))}
            {connectors.map((failure) => (
              <AttentionLine
                key={`${failure.environmentId}\n${failure.name}`}
                to="/connectors"
                icon={<PlugIcon />}
                title={failure.name}
                detail={gt`Did not start on ${{ box: failure.box }}`}
              />
            ))}
            {limits.map((limit) => (
              <AttentionLine
                key={limit.key}
                to="/usage"
                icon={<ChartNoAxesColumnIcon />}
                title={limit.name}
                detail={gt`${{ used: Math.round(limit.usedPercent) }}% used`}
              />
            ))}
          </Section>
        ) : null}
        {pullRequests.length > 0 ? (
          <Section title={gt`Pull requests`}>
            <PullRequests entries={pullRequests} />
          </Section>
        ) : null}
        {finished.length > 0 ? (
          <Section
            title={gt({ context: "threads whose agent is done" })`Finished`}
            action={
              <Button
                size="xs"
                variant="ghost-muted"
                onClick={() => {
                  const now = new Date().toISOString();
                  for (const { thread } of finished) {
                    markVisited({ environmentId: thread.environmentId, threadId: thread.id }, now);
                  }
                }}
              >
                <T>Mark all read</T>
              </Button>
            }
          >
            <Threads entries={finished} />
          </Section>
        ) : null}
      </div>
      <InboxAlertsOffer />
    </div>
  );
}

function Section(props: {
  readonly title: string;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section>
      <div className="flex h-8 items-center justify-between ps-3 pe-1.5">
        <h3 className="text-xs font-medium text-muted-foreground">{props.title}</h3>
        {props.action}
      </div>
      {props.children}
    </section>
  );
}

function PullRequests({ entries }: { readonly entries: readonly InboxPullRequest[] }) {
  const scheduleByThread = useScheduleByThread();
  const starterName = useStarterName();
  return entries.map((entry) => (
    <PullRequestLine
      key={entry.link.url}
      entry={entry}
      by={threadSchedule(entry.thread, scheduleByThread)}
      mark={
        isScheduled(entry.thread) ? (
          <ScheduleMark />
        ) : (
          <PersonMark label={starterName(entry.thread)} />
        )
      }
    />
  ));
}

function Threads({ entries }: { readonly entries: readonly InboxThread[] }) {
  const gt = useGT();
  const placeOf = usePlaceOf();
  const scheduleByThread = useScheduleByThread();
  const starterName = useStarterName();
  return entries.map(({ thread, asked }) => {
    const schedule = threadSchedule(thread, scheduleByThread);
    // Only its owner still sees a thread that someone else put away.
    const name = thread.createdByClient?.putAwayBy;
    const settled = name && thread.settledAt !== null ? gt`Settled by ${{ name }}` : null;
    const snoozed = name && !settled && thread.snoozedUntil ? gt`Snoozed by ${{ name }}` : null;
    return (
      <ThreadLine
        key={threadKey(thread.environmentId, thread.id)}
        thread={thread}
        narrow
        // A schedule's runs carry its name as their title.
        place={[schedule === thread.title ? null : schedule, placeOf(thread), settled ?? snoozed]
          .filter((part) => part)
          .join(" · ")}
        message={asked === null ? undefined : askedLine(gt, asked)}
        mark={
          asked !== null ? (
            <PersonMark label={asked.by} />
          ) : isScheduled(thread) ? (
            <ScheduleMark />
          ) : (
            <PersonMark label={starterName(thread)} />
          )
        }
      />
    );
  });
}
