import { ArrowLeftIcon, ArrowRightIcon, ChartNoAxesColumnIcon, SettingsIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useGT } from "gt-react";
import { memo } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";

import { useAtomValue } from "@effect/atom-react";
import { useEnvironmentIdentificationMode } from "../../hooks/useSettings";
import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { shortcutLabelForCommand } from "../../keybindings";
import {
  navigateHistory,
  useCanNavigateHistory,
  type HistoryDirection,
} from "../../navigationHistory";
import { hasMcpFailuresAtom } from "../../state/presentation";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { cn } from "../../lib/utils";
import { useIssuesSupported, usePullRequestsSupported } from "../../state/environments";
import { T3Wordmark } from "../T3Wordmark";
import {
  resolveEnvironmentIdentificationPillLabel,
  resolveSidebarStageBackdropVariant,
  SidebarStageBackdrop,
  useEnvironmentStageLabel,
} from "../SidebarStageBackdrop";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import {
  SidebarFooter,
  SidebarGroup,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
  useSidebarMobile,
} from "../ui/sidebar";
import { readPullRequestListPreferences } from "../pullRequest/pullRequestListPreferences";
import { readIssueListPreferences } from "../issue/issueListPreferences";
import { SidebarThreadUndoNotice } from "./SidebarThreadUndoNotice";
import { SidebarPageCount, useSidebarPageCounts } from "./SidebarPageCounts";
import { SidebarHostPressureWarning } from "./SidebarHostPressureWarning";
import { SidebarProviderUpdatePill } from "./SidebarProviderUpdatePill";
import { SidebarUpdateArchitectureWarning, SidebarUpdatePill } from "./SidebarUpdatePill";
import { PageMark, type MarkedPage } from "~/components/PageMark";
import { PersonMark } from "~/components/team/PersonMark";
import { useOwnLabel } from "~/state/n5";
import { observeResize } from "~/lib/observeResize";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";

export const SidebarChromeHeader = memo(function SidebarChromeHeader({
  isElectron,
}: {
  isElectron: boolean;
}) {
  const stageLabel = useEnvironmentStageLabel();
  const environmentIdentificationMode = useEnvironmentIdentificationMode();
  const gt = useGT();
  const backdropVariant = resolveSidebarStageBackdropVariant(
    stageLabel,
    environmentIdentificationMode,
  );
  const pillLabel =
    environmentIdentificationMode === "pill"
      ? resolveEnvironmentIdentificationPillLabel(stageLabel)
      : null;

  return (
    <div
      className={cn(
        "relative flex h-[var(--workspace-topbar-height)] shrink-0 flex-row items-center gap-2 pr-3",
        isElectron && "drag-region",
      )}
    >
      {backdropVariant ? <SidebarStageBackdrop variant={backdropVariant} /> : null}
      <div className="relative top-[calc(var(--workspace-controls-top)-env(safe-area-inset-top))] z-10 ml-[calc(var(--workspace-controls-left)-env(safe-area-inset-left))] flex shrink-0 items-center md:hidden">
        <SidebarTrigger
          variant={backdropVariant ? "media-navigation" : "ghost"}
          className="relative top-auto translate-y-0"
          aria-label={gt`Toggle main sidebar`}
        />
      </div>
      <div className="relative z-10 flex h-8 min-w-0 flex-1 flex-wrap content-start items-center gap-x-2 overflow-hidden py-0.5">
        <div className="flex shrink-0 items-center gap-1">
          <SidebarBrand onBackdrop={backdropVariant !== null} />
          {isElectron ? (
            <div className="hidden items-center md:flex">
              <HistoryNavigationButton direction="back" onBackdrop={backdropVariant !== null} />
              <HistoryNavigationButton direction="forward" onBackdrop={backdropVariant !== null} />
            </div>
          ) : null}
        </div>
        {pillLabel ? (
          <div className="ml-1 flex h-7 items-center">
            <Badge data-environment-identification="pill" size="sm" variant="secondary">
              {pillLabel}
            </Badge>
          </div>
        ) : null}
      </div>
    </div>
  );
});

export function SidebarBrandWidthProbe({
  isElectron,
  onWidthChange,
}: {
  isElectron: boolean;
  onWidthChange: (width: number) => void;
}) {
  const observeWidth = (probe: HTMLDivElement) => {
    return observeResize(probe, ([entry]) => {
      if (entry) onWidthChange(entry.borderBoxSize[0]?.inlineSize ?? probe.offsetWidth);
    });
  };

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none invisible fixed top-0 left-0 flex w-max border-r border-transparent pr-3"
      ref={observeWidth}
    >
      <div className="ml-[var(--workspace-titlebar-content-left)] flex gap-1">
        <SidebarBrandMark onBackdrop={false} />
        {isElectron ? <div className="w-[calc(2*var(--workspace-titlebar-control-size))]" /> : null}
      </div>
    </div>
  );
}

function HistoryNavigationButton({
  direction,
  onBackdrop,
}: {
  direction: HistoryDirection;
  onBackdrop: boolean;
}) {
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const enabled = useCanNavigateHistory(direction);
  const gt = useGT();
  const label = direction === "back" ? gt`Go back` : gt`Go forward`;
  const shortcutLabel = shortcutLabelForCommand(
    keybindings,
    direction === "back" ? "navigation.back" : "navigation.forward",
  );
  const Icon = direction === "back" ? ArrowLeftIcon : ArrowRightIcon;
  return (
    <SharedTooltipTrigger
      render={
        <Button
          aria-label={label}
          className={cn(
            "[-webkit-app-region:no-drag]",
            onBackdrop && "relative top-auto translate-y-0",
          )}
          disabled={!enabled}
          onClick={() => navigateHistory(direction)}
          size="icon-sm"
          variant={onBackdrop ? "media-navigation" : "ghost"}
        />
      }
      label={
        <>
          {label}
          {shortcutLabel ? ` (${shortcutLabel})` : ""}
        </>
      }
      side="bottom"
    >
      <Icon className="size-3.5" />
    </SharedTooltipTrigger>
  );
}

function SidebarBrand({ onBackdrop }: { onBackdrop: boolean }) {
  const gt = useGT();
  return (
    <Link
      aria-label={gt`T3 Code home`}
      className={cn(
        "relative z-10 ml-[var(--workspace-titlebar-content-left)] hidden h-7 w-fit min-w-0 shrink-0 items-center overflow-hidden rounded-md outline-hidden ring-ring focus-visible:ring-2 focus-visible:ring-inset md:flex",
        onBackdrop ? "text-white" : "text-foreground",
      )}
      to="/"
    >
      <SidebarBrandMark onBackdrop={onBackdrop} />
    </Link>
  );
}

function SidebarBrandMark({ onBackdrop }: { onBackdrop: boolean }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 text-sm font-medium tracking-tight">
      <T3Wordmark aria-label="N5" className="h-4 w-auto shrink-0" />
      <span
        className={cn(
          "truncate [text-box:trim-both_cap_alphabetic] supports-[text-box:trim-both_cap_alphabetic]:py-1",
          onBackdrop ? "text-white/70" : "text-muted-foreground",
        )}
      >
        {/* oxlint-disable-next-line t3code/no-untranslated-copy -- product wordmark */}
        {"Code"}
      </span>
    </span>
  );
}

function SidebarUtilityItem({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <SidebarMenuItem className="shrink-0">
      <SharedTooltipTrigger
        render={
          <SidebarMenuButton aria-label={label} onClick={onClick} size="icon">
            {icon}
          </SidebarMenuButton>
        }
        label={label}
      />
    </SidebarMenuItem>
  );
}

function SidebarPageItem({
  page,
  label,
  count,
  active,
  onClick,
}: {
  page: MarkedPage;
  label: string;
  count?: ReactNode;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton size="sm" variant="page" isActive={active} onClick={onClick}>
        <PageMark page={page} />
        <span>{label}</span>
        {count}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** Natron: the pages beside the threads, named and marked while open, at the top of the sidebar. */
export const SidebarPageNav = memo(function SidebarPageNav() {
  const navigate = useNavigate();
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const pathname = useLocation({ select: (location) => location.pathname });
  const pullRequestsSupported = usePullRequestsSupported();
  const issuesSupported = useIssuesSupported();
  const [hiddenEntries] = useHiddenNavigationEntries();
  const counts = useSidebarPageCounts();
  const at = (path: string) => pathname === path || pathname.startsWith(`${path}/`);
  const closeMobileSidebar = () => {
    if (isMobile) setOpenMobile(false);
  };
  return (
    <SidebarGroup className="shrink-0">
      <SidebarMenu>
        {!hiddenEntries.includes("team") ? (
          <SidebarPageItem
            page="team"
            label={gt({ context: "sidebar link: who is connected and working" })`Team`}
            count={
              <SidebarPageCount
                value={counts.online}
                label={gt`${{ count: counts.online }} online`}
                tone="muted"
              />
            }
            active={at("/team")}
            onClick={() => {
              closeMobileSidebar();
              void navigate({ to: "/team" });
            }}
          />
        ) : null}
        <SidebarPageItem
          page="projects"
          label={gt({ context: "sidebar link: every project on every machine" })`Projects`}
          active={at("/projects")}
          onClick={() => {
            closeMobileSidebar();
            void navigate({ to: "/projects" });
          }}
        />
        {pullRequestsSupported && !hiddenEntries.includes("pullRequests") ? (
          <SidebarPageItem
            page="pull-requests"
            label={gt`Pull requests`}
            active={at("/pull-requests")}
            onClick={() => {
              closeMobileSidebar();
              void navigate({ to: "/pull-requests", search: readPullRequestListPreferences() });
            }}
          />
        ) : null}
        {issuesSupported && !hiddenEntries.includes("issues") ? (
          <SidebarPageItem
            page="issues"
            label={gt({ context: "sidebar link to the list of issues" })`Issues`}
            active={at("/issues")}
            onClick={() => {
              closeMobileSidebar();
              void navigate({ to: "/issues", search: readIssueListPreferences() });
            }}
          />
        ) : null}
      </SidebarMenu>
      <SidebarMenu className="mt-2">
        {!hiddenEntries.includes("runs") ? (
          <SidebarPageItem
            page="runs"
            label={gt({ context: "sidebar link: list of agent runs" })`Runs`}
            count={
              // Failed runs alone are red; one that waits for an answer holds up its schedule.
              counts.needsPerson > counts.failed ? (
                <SidebarPageCount
                  value={counts.needsPerson}
                  label={gt`${{ count: counts.needsPerson }} to check`}
                  tone="warning"
                />
              ) : (
                <SidebarPageCount
                  value={counts.failed}
                  label={gt`${{ count: counts.failed }} failed`}
                  tone="destructive"
                />
              )
            }
            active={at("/runs")}
            onClick={() => {
              closeMobileSidebar();
              void navigate({ to: "/runs" });
            }}
          />
        ) : null}
        {!hiddenEntries.includes("scheduledTasks") ? (
          <SidebarPageItem
            page="schedules"
            label={gt({ context: "sidebar link: prompts that run on a schedule" })`Schedules`}
            count={
              <SidebarPageCount
                value={counts.schedules}
                label={gt`${{ count: counts.schedules }} active`}
                tone="muted"
              />
            }
            active={at("/schedules")}
            onClick={() => {
              closeMobileSidebar();
              void navigate({ to: "/schedules" });
            }}
          />
        ) : null}
        <SidebarPageItem
          page="boxes"
          label={gt({ context: "sidebar link: the machines that run agents" })`Boxes`}
          count={
            <SidebarPageCount
              value={counts.boxWarnings}
              label={gt`${{ count: counts.boxWarnings }} to check`}
              tone="warning"
            />
          }
          active={at("/boxes")}
          onClick={() => {
            closeMobileSidebar();
            void navigate({ to: "/boxes" });
          }}
        />
        <SidebarPageItem
          page="connectors"
          label={gt({ context: "sidebar link: MCP servers and tools agents can use" })`Connectors`}
          count={
            <SidebarPageCount
              value={counts.connectorFailures}
              label={gt`${{ count: counts.connectorFailures }} failed`}
              tone="destructive"
            />
          }
          active={at("/connectors")}
          onClick={() => {
            closeMobileSidebar();
            void navigate({ to: "/connectors" });
          }}
        />
      </SidebarMenu>
    </SidebarGroup>
  );
});

const SidebarUtilityMenu = memo(function SidebarUtilityMenu() {
  const navigate = useNavigate();
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const hasMcpFailures = useAtomValue(hasMcpFailuresAtom);
  const [hiddenEntries] = useHiddenNavigationEntries();
  const ownLabel = useOwnLabel();
  const go = (to: "/settings" | "/usage") => {
    if (isMobile) setOpenMobile(false);
    void navigate({ to });
  };

  return (
    // Keep room for undo and updates at the minimum sidebar width.
    // Natron: while updates run, their progress takes the name's room; the mark stays.
    <SidebarMenu className="group/utility flex-row items-center @max-[14.5rem]:has-[[data-host-pressure]]:[&_[data-size=icon]]:max-w-6">
      <SidebarMenuItem className="min-w-0 flex-1 group-has-data-update-run/utility:flex-none">
        {/* Natron: who this client is, as the box recorded it at pairing. */}
        <SidebarMenuButton
          aria-label={ownLabel === null ? undefined : gt`${{ name: ownLabel }}, Settings`}
          onClick={() => go("/settings")}
        >
          {ownLabel === null ? <SettingsIcon /> : <PersonMark label={ownLabel} />}
          <span className="min-w-0 flex-1 truncate group-has-data-update-run/utility:sr-only">
            {ownLabel ?? gt`Settings`}
          </span>
          {hasMcpFailures ? (
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-warning" />
          ) : null}
          {ownLabel === null ? null : <SettingsIcon />}
        </SidebarMenuButton>
      </SidebarMenuItem>
      {!hiddenEntries.includes("usage") ? (
        <SidebarUtilityItem
          icon={<ChartNoAxesColumnIcon />}
          label={gt`Usage`}
          onClick={() => go("/usage")}
        />
      ) : null}
      <SidebarThreadUndoNotice />
      <SidebarUpdatePill />
      <SidebarHostPressureWarning />
    </SidebarMenu>
  );
});

export const SidebarChromeFooter = memo(function SidebarChromeFooter({
  isElectron,
}: {
  isElectron: boolean;
}) {
  return (
    <SidebarFooter className="@container">
      {/* Half the footer's gap: the icon buttons below already have space above their icons. */}
      <div className="-mb-1 flex flex-col gap-2 empty:hidden">
        <SidebarProviderUpdatePill />
        <SidebarUpdateArchitectureWarning />
      </div>
      <div className={cn(isElectron && "drag-region")}>
        <SidebarUtilityMenu />
      </div>
    </SidebarFooter>
  );
});
