import type {
  EnvironmentId,
  PullRequestCheck,
  PullRequestDetail,
  PullRequestRef,
  ScopedThreadRef,
} from "@t3tools/contracts";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { formatDuration } from "@t3tools/shared/orchestrationTimingCopy";
import { TERMINAL_PALETTES, terminalOutputSpans } from "@t3tools/shared/terminalOutput";
import { T, useGT, useMessages } from "gt-react";
import {
  ChevronRightIcon,
  CircleDotIcon,
  ExternalLinkIcon,
  HammerIcon,
  RotateCwIcon,
} from "lucide-react";
import { useImperativeHandle, useState, type Ref } from "react";

import { useOpenLink } from "~/browser/useOpenLink";
import { Button } from "~/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { useTheme } from "~/hooks/useTheme";
import { pullRequestEnvironment } from "~/state/pullRequests";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { failurePosition, readableCheckLog } from "./checkLog";
import {
  pullRequestFindingKey,
  readableFailure,
  type PullRequestFinding,
} from "./pullRequestDetail.logic";
import { PullRequestCheckStatusIcon, pullRequestCheckStatusLabel } from "./pullRequestPresentation";

const isFailing = (check: PullRequestCheck) =>
  check.status === "failure" || check.status === "cancelled";

function checkDuration(check: PullRequestCheck): number | null {
  if (check.startedAt === undefined || check.completedAt === undefined) return null;
  const elapsed = Date.parse(check.completedAt) - Date.parse(check.startedAt);
  return elapsed > 0 ? elapsed : null;
}

/** Opens a log at its failure, with room to read what led to it. */
function scrollToFailure(element: HTMLElement | null) {
  if (!element) return;
  const position = Number(element.dataset.failure);
  element.scrollTop = position * element.scrollHeight - element.clientHeight * 0.75;
}

function CheckLog({
  environmentId,
  reference,
  check,
  refreshRef,
}: {
  environmentId: EnvironmentId;
  reference: PullRequestRef;
  check: PullRequestCheck;
  refreshRef: Ref<() => void>;
}) {
  const gt = useGT();
  const { resolvedTheme } = useTheme();
  const { data, error, refresh } = useEnvironmentQuery(
    pullRequestEnvironment.checkLogs({
      environmentId,
      input: { ...reference, check: check.name, cacheStatus: check.status },
    }),
  );
  useImperativeHandle(refreshRef, () => refresh, [refresh]);
  const entry = data?.find((log) => log.url === check.url) ?? data?.[0];
  const text = entry?.log ? readableCheckLog(entry.log) : "";

  if (entry === undefined) {
    return error ? (
      <p className="text-xs text-destructive">{error}</p>
    ) : (
      <Spinner tone="muted" size="sm" />
    );
  }
  if (text === "") {
    return (
      <p className="whitespace-pre-wrap text-xs text-muted-foreground wrap-anywhere">
        {check.status === "pending"
          ? gt`There is no log yet. It appears when the check is done.`
          : (entry.detail ?? gt`This check has no log.`)}
      </p>
    );
  }
  return (
    <>
      {entry.truncated ? (
        <p className="text-xs text-muted-foreground">
          {entry.detail ?? gt`Only the end of the log is shown.`}
        </p>
      ) : null}
      <pre
        key={text.length}
        ref={scrollToFailure}
        data-failure={failurePosition(text)}
        tabIndex={0}
        role="region"
        aria-label={gt`Log of ${{ check: check.name }}`}
        className="max-h-96 overflow-auto rounded-md border bg-muted/30 p-3 font-mono text-xs leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {terminalOutputSpans(text, TERMINAL_PALETTES[resolvedTheme]).map((span, index) =>
          span.style === null ? (
            span.text
          ) : (
            // oxlint-disable-next-line react/no-array-index-key -- spans never reorder and are rebuilt with the text
            <span key={index} style={span.style}>
              {span.text}
            </span>
          ),
        )}
      </pre>
    </>
  );
}

export default function PullRequestChecksTab({
  active,
  refreshRef,
  environmentId,
  reference,
  detail,
  canRerun,
  openLabel,
  threadRef,
  pendingFinding,
  fixCheckLabel,
  onFixFinding,
}: {
  active: boolean;
  refreshRef: Ref<() => void>;
  environmentId: EnvironmentId;
  reference: PullRequestRef;
  detail: Pick<PullRequestDetail, "checks" | "capabilities">;
  canRerun: boolean;
  openLabel: string;
  threadRef: ScopedThreadRef | null;
  pendingFinding: string | null;
  fixCheckLabel: string;
  onFixFinding?: (finding: PullRequestFinding) => void;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const openLink = useOpenLink(threadRef);
  const rerunChecks = useAtomCommand(pullRequestEnvironment.rerunChecks, { reportFailure: false });
  const [rerunning, setRerunning] = useState(false);
  // Undefined until someone opens or closes a check: the first failing one is open by itself.
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  if (!active) return null;

  const { checks, capabilities } = detail;
  const failing = checks.filter(isFailing);
  const expanded = chosen === undefined ? failing[0]?.name : chosen;
  const mayRerun = canRerun && capabilities.checkRerun === true;

  const rerun = async (check?: string) => {
    setRerunning(true);
    const result = await rerunChecks({
      environmentId,
      input: { ...reference, ...(check === undefined ? {} : { check }) },
    });
    setRerunning(false);
    if (result._tag === "Failure") {
      toastManager.add({
        type: "error",
        title: gt`Could not re-run the checks`,
        description: readableFailure(
          squashAtomCommandFailure(result),
          gt`The host refused it. Try again when the other checks are done.`,
        ),
      });
      return;
    }
    const refused = result.value.filter((outcome) => !outcome.rerun);
    if (refused.length > 0) {
      toastManager.add({
        type: "error",
        title: gt`Could not re-run ${{ checks: refused.map((outcome) => outcome.name).join(", ") }}`,
        description: refused[0]?.detail ?? undefined,
      });
    } else if (result.value.length > 0) {
      toastManager.add({ type: "success", title: gt`Checks are running again` });
    }
  };

  if (checks.length === 0) {
    return (
      <Empty size="compact">
        <EmptyMedia variant="icon">
          <CircleDotIcon />
        </EmptyMedia>
        <EmptyHeader>
          <EmptyTitle>
            <T>No checks reported</T>
          </EmptyTitle>
        </EmptyHeader>
      </Empty>
    );
  }
  return (
    <div
      tabIndex={-1}
      data-workspace-focus-default
      className="min-h-0 overflow-y-auto px-4 pb-20 outline-none"
    >
      {mayRerun && failing.length > 1 ? (
        <div className="flex justify-end pt-2">
          <Button size="xs" variant="outline" disabled={rerunning} onClick={() => void rerun()}>
            <RotateCwIcon />
            <T>Re-run failed checks</T>
          </Button>
        </div>
      ) : null}
      {checks.map((check, index) => {
        const open = expanded === check.name;
        const duration = checkDuration(check);
        const finding = { kind: "check", check } as const;
        const finished = isFailing(check) || check.status === "success";
        return (
          // oxlint-disable-next-line react/no-array-index-key -- check names can repeat; these rows have no local state
          <section key={`${index}:${check.name}`} className="border-b border-border/60 py-1">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setChosen(open ? null : check.name)}
              className="group flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-xs outline-none hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              <PullRequestCheckStatusIcon status={check.status} />
              <span className="min-w-0 flex-1 text-sm wrap-anywhere">{check.name}</span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {pullRequestCheckStatusLabel(check, resolve)}
                {duration === null ? null : ` · ${formatDuration(duration, resolve)}`}
              </span>
              <ChevronRightIcon
                aria-hidden
                className="size-4 shrink-0 text-muted-foreground group-aria-expanded:rotate-90"
              />
            </button>
            {open ? (
              <div className="flex flex-col gap-2 px-2 pt-1 pb-2">
                <div className="flex flex-wrap items-center gap-1">
                  {mayRerun && finished ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={rerunning}
                      onClick={() => void rerun(check.name)}
                    >
                      <RotateCwIcon />
                      <T>Re-run</T>
                    </Button>
                  ) : null}
                  {onFixFinding && isFailing(check) ? (
                    <Button
                      size="xs"
                      variant="outline"
                      disabled={pendingFinding !== null}
                      onClick={() => onFixFinding(finding)}
                    >
                      <HammerIcon />
                      {pendingFinding === pullRequestFindingKey(finding)
                        ? gt`Preparing...`
                        : fixCheckLabel}
                    </Button>
                  ) : null}
                  {check.url === null ? null : (
                    <Button
                      size="xs"
                      variant="ghost"
                      onClick={() => {
                        if (check.url) void openLink(check.url).catch(console.error);
                      }}
                    >
                      {openLabel}
                      <ExternalLinkIcon />
                    </Button>
                  )}
                </div>
                {check.description ? (
                  <p className="text-xs text-muted-foreground wrap-anywhere">{check.description}</p>
                ) : null}
                {capabilities.checkLogs === true && check.placeholder !== true ? (
                  <CheckLog
                    key={check.url}
                    environmentId={environmentId}
                    reference={reference}
                    check={check}
                    refreshRef={refreshRef}
                  />
                ) : null}
              </div>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
