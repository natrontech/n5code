import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type {
  PullRequestCheck,
  PullRequestCheckLogs,
  PullRequestDetail,
  PullRequestRef,
} from "@t3tools/contracts/pullRequest";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { formatDuration } from "@t3tools/shared/orchestrationTimingCopy";
import {
  TERMINAL_PALETTES,
  terminalOutputPlainText,
  terminalOutputSpans,
} from "@t3tools/shared/terminalOutput";
import { T, useGT, useMessages } from "gt-react";
import {
  CheckIcon,
  ChevronRightIcon,
  CircleDotIcon,
  CopyIcon,
  ExternalLinkIcon,
  HammerIcon,
  RotateCwIcon,
  SearchIcon,
} from "lucide-react";
import { useImperativeHandle, useRef, useState, type ReactNode, type Ref } from "react";

import { useOpenLink } from "~/browser/useOpenLink";
import { RenderedMarkdownFind } from "~/components/files/RenderedMarkdownFind";
import { showAnchoredCopyErrorToast } from "~/components/ui/anchoredCopyToast";
import { Button } from "~/components/ui/button";
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle } from "~/components/ui/empty";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { Tooltip, TooltipPopup, TooltipTrigger } from "~/components/ui/tooltip";
import { useCopyToClipboard } from "~/hooks/useCopyToClipboard";
import { useTheme } from "~/hooks/useTheme";
import { cn } from "~/lib/utils";
import { pullRequestEnvironment } from "~/state/pullRequests";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";
import { readableCheckLog } from "./checkLog";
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

/** Opens a log at its last error, with room to read what led to it. Cleanup steps can follow it. */
function scrollToFailure(element: HTMLElement | null) {
  if (!element) return;
  const failure = [...element.querySelectorAll<HTMLElement>("[data-error-line]")].at(-1);
  element.scrollTop = failure
    ? failure.offsetTop - element.clientHeight * 0.75
    : element.scrollHeight;
}

function CheckLog({
  check,
  entry,
  error,
  text,
  openFindRef,
}: {
  check: PullRequestCheck;
  entry: PullRequestCheckLogs[number] | undefined;
  error: string | null;
  text: string;
  openFindRef: Ref<() => void>;
}) {
  const gt = useGT();
  const { resolvedTheme } = useTheme();

  if (entry === undefined) {
    return error ? (
      <p className="px-4 pb-3 text-xs text-destructive">{error}</p>
    ) : (
      <div className="px-4 pb-3">
        <Spinner tone="muted" size="sm" />
      </div>
    );
  }
  if (text === "") {
    return (
      <p className="px-4 pb-3 whitespace-pre-wrap text-xs text-muted-foreground wrap-anywhere">
        {check.status === "pending"
          ? gt`There is no log yet. It appears when the check is done.`
          : (entry.detail ?? gt`This check has no log.`)}
      </p>
    );
  }
  const { 1: red, 3: yellow } = TERMINAL_PALETTES[resolvedTheme];
  const spans = terminalOutputSpans(text, TERMINAL_PALETTES[resolvedTheme]);
  return (
    <div className="border-t border-border/60 bg-muted/40">
      <RenderedMarkdownFind
        fileKey={check.name}
        content={text}
        rowCount={1}
        label={gt`Search log`}
        openRef={openFindRef}
      >
        <div
          key={text.length}
          ref={scrollToFailure}
          tabIndex={0}
          role="region"
          aria-label={gt`Log of ${{ check: check.name }}`}
          className="relative mt-2 max-h-[50dvh] overflow-y-auto px-4 pt-1 pb-3 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
          {entry.truncated ? (
            <p className="pb-3 text-muted-foreground">
              {entry.detail ?? gt`Only the end of the log is shown.`}
            </p>
          ) : null}
          <pre
            data-markdown-find-row={0}
            className="font-mono leading-relaxed whitespace-pre-wrap wrap-anywhere"
          >
            {spans.map((span, index) => {
              if (span.style === null) return span.text;
              const wholeLine =
                (spans[index - 1]?.text.endsWith("\n") ?? true) &&
                (spans[index + 1]?.text.startsWith("\n") ?? true);
              const errorLine = wholeLine && span.style.color === red;
              const warningLine = wholeLine && span.style.color === yellow;
              return (
                <span
                  // oxlint-disable-next-line react/no-array-index-key -- spans never reorder and are rebuilt with the text
                  key={index}
                  data-error-line={errorLine || undefined}
                  className={cn(
                    (errorLine || warningLine) && "-mx-4 inline-block w-[calc(100%+2rem)] px-4",
                    errorLine && "bg-destructive/8",
                    warningLine && "bg-warning/8",
                  )}
                  style={span.style}
                >
                  {span.text}
                </span>
              );
            })}
          </pre>
        </div>
      </RenderedMarkdownFind>
    </div>
  );
}

/** An open check: what can be done with it, then its log. */
function CheckDetails({
  environmentId,
  reference,
  check,
  hasLog,
  refreshRef,
  hostLink,
  children,
}: {
  environmentId: EnvironmentId;
  reference: PullRequestRef;
  check: PullRequestCheck;
  hasLog: boolean;
  refreshRef: Ref<() => void>;
  hostLink: ReactNode;
  children: ReactNode;
}) {
  const gt = useGT();
  const resolve = useMessages();
  const { data, error, refresh } = useEnvironmentQuery(
    hasLog
      ? pullRequestEnvironment.checkLogs({
          environmentId,
          input: { ...reference, check: check.name, cacheStatus: check.status },
        })
      : null,
  );
  useImperativeHandle(refreshRef, () => refresh, [refresh]);
  const openFindRef = useRef<() => void>(null);
  const copyRef = useRef<HTMLButtonElement>(null);
  const { copyToClipboard, isCopied } = useCopyToClipboard({
    onError: (copyError) => showAnchoredCopyErrorToast(copyRef, copyError, resolve),
  });
  const entry = data?.find((log) => log.url === check.url) ?? data?.[0];
  const text = entry?.log ? readableCheckLog(entry.log) : "";
  const copyLabel = isCopied ? gt`Copied` : gt`Copy log`;

  return (
    <>
      <div className="flex flex-wrap items-center gap-1 px-4 pb-3">
        {children}
        <div className="ml-auto flex items-center gap-1">
          {hostLink}
          {text === "" ? null : (
            <>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      size="icon-xs"
                      variant="ghost"
                      aria-label={gt`Search log`}
                      onClick={() => openFindRef.current?.()}
                    />
                  }
                >
                  <SearchIcon />
                </TooltipTrigger>
                <TooltipPopup>{gt`Search log`}</TooltipPopup>
              </Tooltip>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      ref={copyRef}
                      size="icon-xs"
                      variant="ghost"
                      aria-label={copyLabel}
                      onClick={() => copyToClipboard(terminalOutputPlainText(text), undefined)}
                    />
                  }
                >
                  {isCopied ? <CheckIcon className="text-success" /> : <CopyIcon />}
                </TooltipTrigger>
                <TooltipPopup>{copyLabel}</TooltipPopup>
              </Tooltip>
            </>
          )}
        </div>
      </div>
      {check.description ? (
        <p className="px-4 pb-3 text-xs text-muted-foreground wrap-anywhere">{check.description}</p>
      ) : null}
      {hasLog ? (
        <CheckLog check={check} entry={entry} error={error} text={text} openFindRef={openFindRef} />
      ) : null}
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
      className="min-h-0 overflow-y-auto pb-20 outline-none"
    >
      {mayRerun && failing.length > 1 ? (
        <div className="flex justify-end border-b border-border/60 px-4 py-2">
          <Button size="xs" variant="outline" disabled={rerunning} onClick={() => void rerun()}>
            {rerunning ? <Spinner size="sm" /> : <RotateCwIcon />}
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
          <section key={`${index}:${check.name}`} className="border-b border-border/60">
            <button
              type="button"
              aria-expanded={open}
              onClick={() => setChosen(open ? null : check.name)}
              className="group flex w-full items-center gap-2 border-l-2 border-transparent py-2.5 pr-4 pl-3.5 text-left text-xs outline-none hover:bg-accent/50 focus-visible:border-ring focus-visible:bg-accent/50"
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
              <CheckDetails
                key={check.url}
                environmentId={environmentId}
                reference={reference}
                check={check}
                hasLog={capabilities.checkLogs === true && check.placeholder !== true}
                refreshRef={refreshRef}
                hostLink={
                  check.url === null ? null : (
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
                  )
                }
              >
                {mayRerun && finished ? (
                  <Button
                    size="xs"
                    variant="outline"
                    disabled={rerunning}
                    onClick={() => void rerun(check.name)}
                  >
                    {rerunning ? <Spinner size="sm" /> : <RotateCwIcon />}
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
              </CheckDetails>
            ) : null}
          </section>
        );
      })}
    </div>
  );
}
