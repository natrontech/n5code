import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useGT } from "gt-react";
import { ChartNoAxesColumnIcon, InboxIcon, MessagesSquareIcon, SettingsIcon } from "lucide-react";
import { type ComponentProps, type ReactNode, useState } from "react";

import { isElectron } from "~/env";
import { useHiddenNavigationEntries } from "~/hooks/useHiddenNavigationEntries";
import { cn } from "~/lib/utils";
import { useIssuesSupported, usePullRequestsSupported } from "~/state/environments";
import { isScheduled, useInbox } from "~/state/inbox";
import { useOwnLabel, useOwnMarkEverywhere, useScheduledTaskLists } from "~/state/n5";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { type MarkedPage, PageMark } from "../PageMark";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { T3Wordmark } from "../T3Wordmark";
import { PersonMark } from "../team/PersonMark";
import { useTeamPeople } from "../team/useTeamPeople";
import { Popover, PopoverPopup, PopoverTrigger } from "../ui/popover";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { useSidebarMobile } from "../ui/sidebar";
import { InboxPanel } from "./InboxPanel";

interface RailItemProps extends ComponentProps<"button"> {
  readonly icon: ReactNode;
  readonly label: string;
  readonly active?: boolean;
  /** How many things wait here. */
  readonly count?: number;
  /** Something new to look at that waits for nobody. */
  readonly news?: boolean;
  /** The count in words, or more than the label has room for. */
  readonly hint?: string | undefined;
  /** For screen readers only, where a tooltip would cover what the click opens. */
  readonly spoken?: string | undefined;
}

function RailItem(props: RailItemProps) {
  const { icon, label, active, count = 0, news, hint, spoken = hint, ...button } = props;
  const content = (
    <>
      <span className="relative flex [&>svg]:size-4.5">
        {icon}
        {count > 0 ? (
          <span
            // A new number pops in.
            key={count}
            aria-hidden
            className="n5-pop-in absolute start-3.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-3xs font-semibold text-black tabular-nums ring-2 ring-(--n5-rail-surface)"
          >
            {count > 99 ? "99+" : count}
          </span>
        ) : news ? (
          <span
            aria-hidden
            className="n5-pop-in absolute start-4 -top-0.5 size-2 rounded-full bg-success ring-2 ring-(--n5-rail-surface)"
          />
        ) : null}
      </span>
      <span className="max-w-full truncate text-2xs/4 font-medium tracking-tight">{label}</span>
    </>
  );
  const attributes = {
    ...button,
    type: "button" as const,
    "aria-label": spoken === undefined ? label : `${label}, ${spoken}`,
    "aria-current": active ? ("page" as const) : undefined,
    className: cn(
      "flex w-full shrink-0 cursor-pointer flex-col items-center gap-0.5 rounded-lg pt-1.5 pb-1 outline-none transition-colors [-webkit-app-region:no-drag] focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      active
        ? "n5-row-active bg-sidebar-row-active text-sidebar-foreground"
        : "text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground data-popup-open:bg-sidebar-row-hover data-popup-open:text-sidebar-foreground",
    ),
  };
  return hint === undefined ? (
    <button {...attributes}>{content}</button>
  ) : (
    <SharedTooltipTrigger side="right" label={hint} render={<button {...attributes} />}>
      {content}
    </SharedTooltipTrigger>
  );
}

const Divider = () => <span aria-hidden className="my-1.5 h-px w-8 shrink-0 bg-sidebar-border" />;

/**
 * Natron: every place in N5, in a column of its own, so the list beside it holds only threads.
 * It stays when that list is collapsed, and marks each place where something waits. On a phone
 * it opens with the list, in the same sheet.
 */
export function AppRail({ inSheet }: { readonly inSheet: boolean }) {
  const { isMobile } = useSidebarMobile();
  return isMobile === inSheet ? <Rail className={inSheet ? "absolute" : "fixed"} /> : null;
}

function Rail({ className }: { readonly className: string }) {
  const gt = useGT();
  const navigate = useNavigate();
  const router = useRouter();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const pathname = useLocation({ select: (location) => location.pathname });
  const pullRequestsSupported = usePullRequestsSupported();
  const issuesSupported = useIssuesSupported();
  const [hiddenEntries] = useHiddenNavigationEntries();
  const online = useTeamPeople().filter((person) => person.online && person.name !== "").length;
  const schedules = useScheduledTaskLists().flatMap(({ tasks }) =>
    (tasks ?? []).filter((task) => task.enabled),
  ).length;
  const inbox = useInbox();
  const own = useOwnLabel();
  useOwnMarkEverywhere();
  const [inboxOpen, setInboxOpen] = useState(false);
  const at = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const onThreads = ![
    "/team",
    "/projects",
    "/pull-requests",
    "/issues",
    "/runs",
    "/schedules",
    "/boxes",
    "/connectors",
    "/improve",
    "/usage",
    "/settings",
  ].some(at);
  // Threads leads back to the one that was open last.
  const [lastThread, setLastThread] = useState("/");
  if (onThreads && pathname !== lastThread) setLastThread(pathname);
  const go = (open: () => unknown) => () => {
    if (isMobile) setOpenMobile(false);
    void open();
  };
  const page = (key: MarkedPage) => ({ icon: <PageMark page={key} />, active: at(`/${key}`) });

  const boxesToCheck = inbox.boxes.length + inbox.upkeep.length;
  const scheduledWaiting = inbox.waiting.filter(({ thread }) => isScheduled(thread)).length;

  return (
    <div
      className={cn(
        "n5-rail inset-y-0 start-0 z-20 flex w-(--n5-rail) flex-col items-center pb-2.5",
        className,
      )}
    >
      <div
        className={cn(
          "flex h-(--workspace-topbar-height) w-full shrink-0 items-center justify-center",
          isElectron && "drag-region",
        )}
      >
        {/* On a Mac the window's own buttons take this corner. */}
        <Link
          to="/"
          aria-label={gt`N5 Code home`}
          className="n5-rail-logo rounded-md p-1 outline-none [-webkit-app-region:no-drag] focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <T3Wordmark aria-hidden className="h-4 w-auto" />
        </Link>
      </div>
      <nav
        aria-label={gt`Pages`}
        className="scrollbar-none scrollbar-gutter-both flex min-h-0 w-full flex-1 flex-col items-center gap-0.5 overflow-y-auto px-1.5 pt-1"
      >
        <RailItem
          icon={<MessagesSquareIcon />}
          label={gt`Threads`}
          active={onThreads}
          onClick={go(() => (onThreads ? undefined : router.history.push(lastThread)))}
        />
        <Popover open={inboxOpen} onOpenChange={setInboxOpen}>
          <PopoverTrigger
            render={
              <RailItem
                icon={<InboxIcon />}
                label={gt({ context: "what waits for this person" })`Inbox`}
                count={inbox.urgent}
                news={inbox.finished.length > 0}
                spoken={
                  inbox.urgent > 0
                    ? gt`${{ count: inbox.urgent }} waiting for you`
                    : inbox.finished.length > 0
                      ? gt`${{ count: inbox.finished.length }} finished`
                      : undefined
                }
              />
            }
          />
          <PopoverPopup
            side="right"
            align="start"
            sideOffset={4}
            // Beside the icon also on a phone, where it would otherwise cover the rail.
            collisionAvoidance={{ side: "none", align: "shift", fallbackAxisSide: "none" }}
            width="lg"
            padding="none"
            className="max-w-(--available-width)"
          >
            <InboxPanel
              inbox={inbox}
              onOpenItem={() => {
                setInboxOpen(false);
                if (isMobile) setOpenMobile(false);
              }}
            />
          </PopoverPopup>
        </Popover>
        <Divider />
        {!hiddenEntries.includes("team") ? (
          <RailItem
            {...page("team")}
            label={gt({ context: "sidebar link: who is connected and working" })`Team`}
            hint={online > 0 ? gt`${{ count: online }} online` : undefined}
            onClick={go(() => navigate({ to: "/team" }))}
          />
        ) : null}
        <RailItem
          {...page("projects")}
          label={gt({ context: "sidebar link: every project on every machine" })`Projects`}
          onClick={go(() => navigate({ to: "/projects" }))}
        />
        {pullRequestsSupported && !hiddenEntries.includes("pullRequests") ? (
          <RailItem
            {...page("pull-requests")}
            label={gt({ context: "short for pull requests" })`PRs`}
            hint={gt`Pull requests`}
            onClick={go(() =>
              navigate({ to: "/pull-requests", search: readPullRequestListPreferences() }),
            )}
          />
        ) : null}
        {issuesSupported && !hiddenEntries.includes("issues") ? (
          <RailItem
            {...page("issues")}
            label={gt({ context: "sidebar link to the list of issues" })`Issues`}
            onClick={go(() => navigate({ to: "/issues", search: readIssueListPreferences() }))}
          />
        ) : null}
        <Divider />
        {!hiddenEntries.includes("runs") ? (
          <RailItem
            {...page("runs")}
            label={gt({ context: "sidebar link: list of agent runs" })`History`}
            count={scheduledWaiting}
            hint={scheduledWaiting > 0 ? gt`${{ count: scheduledWaiting }} to check` : undefined}
            onClick={go(() => navigate({ to: "/runs" }))}
          />
        ) : null}
        {!hiddenEntries.includes("scheduledTasks") ? (
          <RailItem
            {...page("schedules")}
            label={gt({ context: "sidebar link: prompts that run on a schedule" })`Schedules`}
            hint={schedules > 0 ? gt`${{ count: schedules }} active` : undefined}
            onClick={go(() => navigate({ to: "/schedules" }))}
          />
        ) : null}
        <RailItem
          {...page("boxes")}
          label={gt({ context: "sidebar link: the machines that run agents" })`Boxes`}
          count={boxesToCheck}
          hint={boxesToCheck > 0 ? gt`${{ count: boxesToCheck }} to check` : undefined}
          onClick={go(() => navigate({ to: "/boxes" }))}
        />
        <RailItem
          {...page("connectors")}
          label={gt({ context: "sidebar link: MCP servers and tools agents can use" })`Connectors`}
          count={inbox.connectors.length}
          hint={
            inbox.connectors.length > 0
              ? gt`${{ count: inbox.connectors.length }} failed`
              : undefined
          }
          onClick={go(() => navigate({ to: "/connectors" }))}
        />
      </nav>
      <div className="flex w-full shrink-0 flex-col items-center gap-0.5 px-1.5 pt-2">
        <RailItem
          {...page("improve")}
          label={gt({ context: "sidebar link: report what should be better in N5" })`Improve`}
          onClick={go(() => navigate({ to: "/improve" }))}
        />
        {!hiddenEntries.includes("usage") ? (
          <RailItem
            icon={<ChartNoAxesColumnIcon />}
            label={gt`Usage`}
            active={at("/usage")}
            count={inbox.limits.length}
            hint={inbox.limits.length > 0 ? gt`Plan almost used up` : undefined}
            onClick={go(() => navigate({ to: "/usage" }))}
          />
        ) : null}
        <RailItem
          icon={<SettingsIcon />}
          label={gt`Settings`}
          active={at("/settings")}
          onClick={go(() => navigate({ to: "/settings" }))}
        />
        {own === null ? null : (
          <SharedTooltipTrigger
            side="right"
            label={own}
            render={
              <button
                type="button"
                aria-label={gt`You: ${{ name: own }}`}
                onClick={go(() => navigate({ to: "/team" }))}
                className="mt-1.5 cursor-pointer rounded-full p-0.5 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              />
            }
          >
            <PersonMark label={own} />
          </SharedTooltipTrigger>
        )}
      </div>
    </div>
  );
}
