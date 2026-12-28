import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { UpkeepJob } from "@t3tools/contracts/upkeep";
import { T, useGT } from "gt-react";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDashedIcon,
  CircleUserRoundIcon,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import { RelativeTime } from "~/components/RelativeTime";
import { SettingsGroup } from "~/components/settings/SettingsGroup";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import type { EnvironmentPresentation } from "~/state/environments";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import { useActOnUpkeep, useFixWithAgent } from "./useUpkeepActions";

const STATE_ICON = {
  ok: <CircleCheckIcon className="text-success" />,
  failed: <CircleAlertIcon className="text-destructive" />,
  waiting: <CircleUserRoundIcon className="text-warning-foreground" />,
  never: <CircleDashedIcon className="text-muted-foreground" />,
} satisfies Record<UpkeepJob["state"], ReactNode>;

/** Natron: what a box does by itself, how it went, and a way to step in. */
export function BoxUpkeep(props: {
  readonly environment: EnvironmentPresentation;
  /** Whether the heading has to say which box it is. */
  readonly named: boolean;
}) {
  const gt = useGT();
  const { environmentId, label } = props.environment;
  const query = useEnvironmentQuery(serverEnvironment.liveUpkeep({ environmentId, input: {} }));
  const { act, pending } = useActOnUpkeep(environmentId, query.refresh);
  const mayAct = useAtomValue(serverEnvironment.actOnUpkeep.permissionAtom(environmentId));
  const fixWithAgent = useFixWithAgent();
  const [openId, setOpenId] = useState<string | null>(null);
  if (query.data === null && query.error === null) return null;
  const jobs = query.data?.jobs ?? [];
  const folder = query.data?.folder;
  const opened = jobs.find((job) => job.id === openId);
  const title = props.named ? gt`Upkeep on ${{ box: label }}` : gt`Upkeep`;
  const actionFor = (job: UpkeepJob, size: "xs" | "sm") =>
    !mayAct ? null : job.state === "failed" && !job.running && job.fixPrompt ? (
      <Button
        size={size}
        variant={size === "sm" ? "default" : "outline"}
        onClick={() => void fixWithAgent(environmentId, folder, job)}
      >
        {gt`Fix with an agent`}
      </Button>
    ) : null;
  return (
    <section aria-label={title} className="mt-4 flex flex-col gap-2.5">
      <h2 className="px-3 text-xs font-medium text-muted-foreground">{title}</h2>
      <SettingsGroup className="@container overflow-hidden">
        {query.data === null ? (
          <p className="px-3 py-2.5 text-sm text-muted-foreground">{query.error}</p>
        ) : null}
        {jobs.map((job) => (
          <div key={job.id} className="flex items-center gap-2 pe-3 hover:bg-accent/50">
            <button
              type="button"
              onClick={() => setOpenId(job.id)}
              className="flex min-w-0 flex-1 items-center gap-3 px-3 py-2.5 text-start outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
            >
              <JobMark job={job} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">{job.name}</span>
                <span
                  className={cn(
                    "line-clamp-2 text-xs text-muted-foreground wrap-anywhere",
                    job.state === "failed" && !job.running && "text-destructive-foreground",
                  )}
                >
                  {job.running ? gt`Runs now` : job.summary}
                </span>
              </span>
              {job.lastRunAt === null || job.running ? null : (
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  <RelativeTime timestamp={job.lastRunAt} />
                </span>
              )}
            </button>
            {/* A narrow list has these in the job itself: here they would leave no room for its name. */}
            <div className="shrink-0 @max-md:hidden">
              {actionFor(job, "xs") ??
                (job.canRun && mayAct ? (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={job.running || pending}
                    onClick={() => void act({ type: "run", job: job.id })}
                  >
                    {gt`Run now`}
                  </Button>
                ) : null)}
            </div>
          </div>
        ))}
      </SettingsGroup>
      <p className="px-3 text-xs text-muted-foreground">
        <T>The box does this by itself, without an agent. Select a job to see its last run.</T>
      </p>
      {opened === undefined ? null : (
        <JobDialog
          environmentId={environmentId}
          job={opened}
          onClose={() => setOpenId(null)}
          footer={
            <>
              {opened.canRun && mayAct ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={opened.running || pending}
                  onClick={() => void act({ type: "run", job: opened.id })}
                >
                  {gt`Run now`}
                </Button>
              ) : null}
              {actionFor(opened, "sm")}
            </>
          }
        />
      )}
    </section>
  );
}

function JobMark({ job }: { readonly job: UpkeepJob }) {
  const gt = useGT();
  const words = {
    ok: gt`Went well`,
    failed: gt`Failed`,
    waiting: gt`Waits for a person`,
    never: gt`Has not run yet`,
  };
  return (
    <span className="flex size-4 shrink-0 items-center justify-center [&>svg]:size-4">
      {job.running ? <Spinner /> : STATE_ICON[job.state]}
      <span className="sr-only">{job.running ? gt`Runs now` : words[job.state]}</span>
    </span>
  );
}

function JobDialog(props: {
  readonly environmentId: EnvironmentId;
  readonly job: UpkeepJob;
  readonly footer: ReactNode;
  readonly onClose: () => void;
}) {
  const gt = useGT();
  const { environmentId, job } = props;
  const log = useEnvironmentQuery(
    job.hasLog ? serverEnvironment.upkeepLog({ environmentId, input: { job: job.id } }) : null,
  );
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <DialogPopup className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{job.name}</DialogTitle>
          <DialogDescription>{job.detail}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-3">
            <p className="flex items-start gap-2 text-sm">
              <span className="flex h-5 items-center">
                <JobMark job={job} />
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere">
                {job.running ? gt`Runs now` : job.summary}
              </span>
              {job.lastRunAt === null || job.running ? null : (
                <span className="shrink-0 text-muted-foreground">
                  <RelativeTime timestamp={job.lastRunAt} />
                </span>
              )}
            </p>
            {!job.hasLog ? null : log.data === null && log.error === null ? (
              <Spinner className="mx-auto my-6 size-5" />
            ) : (
              // Reversed, so it opens at the end, where a failure says what broke.
              <div
                role="region"
                aria-label={gt`Output of the last run`}
                tabIndex={0}
                className="flex max-h-96 flex-col-reverse overflow-auto rounded-md border bg-muted/40 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <pre className="font-mono text-xs whitespace-pre-wrap wrap-anywhere">
                  {log.data?.text || log.error || gt`It printed nothing.`}
                </pre>
              </div>
            )}
          </div>
        </DialogPanel>
        <DialogFooter>{props.footer}</DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
