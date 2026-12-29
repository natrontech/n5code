import { useAtom, useAtomValue } from "@effect/atom-react";
import {
  applyIssueContinuations,
  groupIssues,
  holdIssuePages,
  issueCursorsForHost,
  issueMoreFailureForHost,
  issueOrder,
  issueFilterScopes,
  issueTrackerKey,
  createIssuePageRereader,
  type HeldIssuePage,
} from "@t3tools/client-runtime/issue-list";
import { issueTrackerDetailText } from "@t3tools/client-runtime/state/issue-trackers";
import { issueEntryKey } from "@t3tools/client-runtime/state/issues";
import { leftOutEnvironmentIds } from "@t3tools/client-runtime/state/workspace";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type {
  IssueInvolvement,
  IssueListCursors,
  IssueListInput,
  IssueListSort,
  IssueListState,
  IssueTrackerKind,
  IssueTrackerSummary,
} from "@t3tools/contracts/issue";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import {
  ArrowDownUpIcon,
  AtSignIcon,
  CalendarArrowDownIcon,
  CircleCheckIcon,
  ClockIcon,
  LayersIcon,
  PenLineIcon,
  Plug2Icon,
  UserCheckIcon,
  UsersIcon,
} from "lucide-react";
import * as Atom from "effect/reactivity/Atom";
import { msg, T, useGT, useMessages, Var } from "gt-react";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { RefreshIcon } from "~/components/ui/refresh-icon";
import { IssueDetailPanel } from "~/components/issue/IssueDetailPanel";
import { IssueRow, type IssueRowTarget } from "~/components/issue/IssueRow";
import {
  issuePanelReference,
  useIssueIntentPrefetch,
} from "~/components/issue/useIssueIntentPrefetch";
import {
  issueListPreferences,
  writeIssueListPreferences,
  type IssueListPreferences,
} from "~/components/issue/issueListPreferences";
import { IssueGlyph, issueTrackerPresentation } from "~/components/issue/issuePresentation";
import { PullRequestDetailPanel } from "~/components/pullRequest/PullRequestDetailPanel";
import { PullRequestMarkdownPanelContext } from "~/components/pullRequest/PullRequestMarkdown";
import { PullRequestListGhost } from "~/components/pullRequest/PullRequestGhosts";
import {
  PullRequestFilterOptionIcon,
  pullRequestProjectKey,
  PullRequestSearchInput,
  type PullRequestFilterOption,
} from "~/components/pullRequest/PullRequestListFilters";
import { type MessageResolver, type Unresolved } from "~/i18n/messages";
import { resolveFilterOptions } from "../pullRequest/pullRequestListOptions";
import { IssueFiltersMenu } from "./IssueListFilterPickers";
import { issueFilterProjects, issueListTargets, issueProjectKeys } from "./issuesSearch.logic";
import { ISSUE_SAVED_VIEWS } from "./issueSavedViews";
import { SavedViewsMenu } from "~/components/SavedViewsMenu";
import { PullRequestCompactFilterMenu } from "../pullRequest/PullRequestCompactFilterMenu";
import { PullRequestsUnavailableState } from "~/components/pullRequest/PullRequestsUnavailableState";
import { RightPanelTabs, type RightPanelTabsHandle } from "~/components/RightPanelTabs";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { PageMark } from "~/components/PageMark";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { PanelLayoutControls } from "~/components/chat/PanelLayoutControls";
import { Button, InlineButton } from "~/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "~/components/ui/empty";
import { Menu, MenuPopup, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "~/components/ui/menu";
import { SidebarInset, usePanelNeedsWholePage } from "~/components/ui/sidebar";
import { isCommandPaletteOpen } from "~/commandPaletteBus";
import { isElectron } from "~/env";
import { useActiveCopyReferenceReader } from "~/hooks/useActiveCopyReferenceTarget";
import { useLiveRefresh } from "~/hooks/useLiveRefresh";
import { copyActiveReference } from "~/lib/copyThreadReference";
import { cn } from "~/lib/utils";
import { resolveShortcutCommand, shortcutLabelForCommand } from "~/keybindings";
import { isRightPanelShortcutBlockedByContextMenu } from "~/shortcuts/rightPanelShortcuts";
import { isTerminalFocused } from "~/lib/terminalFocus";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { usePanelAnimationSettings, usePanelPresence } from "~/panelAnimations";
import {
  ISSUES_PANEL_REF,
  isRightPanelOpen,
  selectActiveRightPanelSurface,
  selectSelectedRightPanelSurface,
  selectThreadRightPanelState,
  useRightPanelStore,
  type PullRequestSurface,
  type RightPanelSurface,
} from "~/rightPanelStore";
import { useAtomCommand } from "~/state/use-atom-command";
import { squashAtomCommandFailure } from "@t3tools/client-runtime/state/runtime";
import { useProjects } from "~/state/entities";
import { useEnvironments, useIssuesSupported } from "~/state/environments";
import { useBoxName, useOwnLogins, useWorkOwners } from "~/state/n5";
import { CodeHostSignInButton, codeHostToSignIn } from "../connectors/CodeHostSignIn";
import { ProjectSection } from "../team/ProjectSection";
import { useProjectSections } from "../team/useProjectSections";
import { concernsLogins, issueOwner } from "../team/workOwners";
import { issueEnvironment, useIssueList } from "~/state/issues";
import { readPagePanelRef } from "~/state/pagePanel";
import { environmentSummaries } from "~/state/presentation";
import { useDebouncedValue } from "~/state/queries";
import { primaryServerKeybindingsAtom } from "~/state/server";
import { TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR } from "~/components/chat/composerFocusRedirect";

export interface IssuesSearch extends IssueListPreferences {
  readonly selectedEnvironmentId?: EnvironmentId | undefined;
  readonly selectedProjectId?: ProjectId | undefined;
  /** Part of the panel tab's identity, so a link reopens the tab a row press opened. */
  readonly selectedHost?: string | undefined;
  readonly tracker?: string | undefined;
  readonly scope?: string | undefined;
  readonly key?: string | undefined;
}

const STATE_TABS = [
  { value: "open", label: msg({ context: "issue state" })`Open`, Icon: IssueGlyph.issue },
  { value: "closed", label: msg({ context: "issue state" })`Closed`, Icon: CircleCheckIcon },
  { value: "all", label: msg({ context: "issue filter" })`All`, Icon: LayersIcon },
] as const satisfies ReadonlyArray<Unresolved<PullRequestFilterOption<IssueListState>>>;

const INVOLVEMENT_TABS = [
  { value: "all", label: msg({ context: "issue filter" })`Everyone`, Icon: UsersIcon },
  { value: "assigned", label: msg("Assigned to me"), Icon: UserCheckIcon },
  { value: "authored", label: msg("Opened by me"), Icon: PenLineIcon },
  { value: "mentioned", label: msg("Mentioning me"), Icon: AtSignIcon },
] as const satisfies ReadonlyArray<Unresolved<PullRequestFilterOption<IssueInvolvement>>>;

const SORT_OPTIONS = [
  { value: "updated", label: msg("Recently updated"), Icon: ClockIcon },
  {
    value: "created",
    label: msg({ context: "sort order" })`Newest`,
    Icon: CalendarArrowDownIcon,
  },
] as const satisfies ReadonlyArray<Unresolved<PullRequestFilterOption<IssueListSort>>>;

const PAGE_SIZE = 50;
const EMPTY_SET: ReadonlySet<string> = new Set();
const EMPTY_RECORD = {} as const;
const EMPTY_MAP = new Map<string, string>();

function getShortcutContext() {
  return {
    terminalFocus: isTerminalFocused(),
    terminalOpen: false,
    previewFocus: false,
    previewOpen: false,
    rightPanelOpen: isRightPanelOpen(readPagePanelRef("/issues")),
    modelPickerOpen: false,
    isWeb: !isElectron,
    isDesktop: isElectron,
  };
}

function hostOptionsFor(
  trackers: ReadonlyArray<IssueTrackerSummary>,
  chosen: string | undefined,
  resolve: MessageResolver,
) {
  const hosts = new Map<string, IssueTrackerSummary>();
  const ordered = [...trackers].sort((a, b) =>
    issueTrackerKey(a).localeCompare(issueTrackerKey(b)),
  );
  for (const tracker of ordered) {
    const existing = hosts.get(tracker.host);
    if (existing === undefined || (!existing.configured && tracker.configured))
      hosts.set(tracker.host, tracker);
  }
  return [
    { value: "", label: resolve(msg({ context: "issue filter" })`All`), Icon: Plug2Icon },
    // A remembered host no project is on any more stays listed, so the filter can be taken off.
    ...(chosen !== undefined && !hosts.has(chosen)
      ? [{ value: chosen, label: chosen, Icon: Plug2Icon }]
      : []),
    ...[...hosts.values()].map((tracker) => ({
      value: tracker.host,
      label:
        hosts.size > 1 && issueTrackerPresentation(tracker.tracker).providerName === tracker.host
          ? tracker.host
          : `${issueTrackerPresentation(tracker.tracker).providerName} (${tracker.host})`,
      Icon: issueTrackerPresentation(tracker.tracker).Icon,
      ...(tracker.configured
        ? {}
        : {
            unavailable:
              tracker.detail === null
                ? resolve(msg("Unavailable"))
                : issueTrackerDetailText(tracker.detail, resolve),
          }),
    })),
  ];
}

export function IssuesPage() {
  const gt = useGT();
  const resolve = useMessages();
  const navigate = useNavigate({ from: "/issues" });
  const search = useSearch({ from: "/_chat/issues" });
  const { environments } = useEnvironments();
  const projects = useProjects();
  const issuesSupported = useIssuesSupported();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);

  const capableEnvironments = environments.filter(
    (environment) => environment.serverConfig?.environment.capabilities.issues === true,
  );
  const environmentLabels = new Map(environments.map((e) => [e.environmentId, e.label] as const));
  const filterProjects = issueFilterProjects(
    projects.filter((project) =>
      capableEnvironments.some((e) => e.environmentId === project.environmentId),
    ),
    environmentLabels,
  );
  const hiddenProjects = issueProjectKeys(search.hideProjects);

  const workOwners = useWorkOwners();
  // Natron: on a box "me" is the shared account, so a person's issues are found by their name.
  const boxName = useBoxName();
  const assignedToPerson = search.who === "assigned" && boxName !== null && !search.assignee;

  const debouncedQuery = useDebouncedValue(search.q ?? "", 300);
  const listInput: IssueListInput = {
    state: search.status,
    involvement: assignedToPerson ? "all" : search.who,
    limit: PAGE_SIZE,
    ...(search.host ? { host: search.host } : {}),
    ...(debouncedQuery ? { query: debouncedQuery } : {}),
    ...(search.label?.length ? { labels: search.label } : {}),
    ...(search.assignee ? { assignee: search.assignee } : {}),
    ...(assignedToPerson ? { assignee: boxName } : {}),
    ...(search.order ? { sort: search.order } : {}),
  };
  const everyProjectHidden =
    filterProjects.length > 0 &&
    filterProjects.every((project) => hiddenProjects.has(pullRequestProjectKey(project)));
  const eligibleTargets = everyProjectHidden
    ? []
    : issueListTargets(
        capableEnvironments.map((e) => e.environmentId),
        filterProjects,
        search.hideProjects,
        listInput,
      );
  const connections = useAtomValue(environmentSummaries.environmentsAtom);
  const targetIds = new Set(eligibleTargets.map((target) => target.environmentId));
  const leftOut = leftOutEnvironmentIds(
    connections.filter((connection) => targetIds.has(connection.environmentId)),
  );
  const targets = eligibleTargets.filter((target) => !leftOut.has(target.environmentId));
  const read = useIssueList(targets);
  // A saved list settles while its machine connects. It counts as loading then, as without one, but
  // not once connecting has failed before the first answer: a machine that is down holds up no other.
  const list = {
    ...read,
    isPending:
      read.isPending ||
      read.answers.some(([environmentId, answer]) =>
        connections.some(
          (each) =>
            each.environmentId === environmentId &&
            (each.connectionState === "connecting" || each.connectionState === "reconnecting") &&
            (each.connectionError === null || !("saved" in answer)),
        ),
      ),
  };
  // Refreshing a list still loading would cancel it and start over, losing the scopes already read.
  useLiveRefresh(
    () => {
      if (!list.isPending) list.reload();
    },
    { key: JSON.stringify(targets) },
  );

  const [pagesAtom] = useState(() =>
    Atom.make<ReadonlyMap<EnvironmentId, HeldIssuePage>>(new Map()),
  );
  const [pages, setPages] = useAtom(pagesAtom);
  // A peer joining or leaving does not change the pages loaded for this machine.
  const keys = new Map(
    targets.map(({ environmentId, input }) => [environmentId, JSON.stringify(input)] as const),
  );
  const held = holdIssuePages(list.answers, pages, keys);
  const activeList = useRef<{ keys: typeof keys; readAnswers: typeof list.readAnswers } | null>(
    null,
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Read the mounted targets and their latest answers when a continuation settles.
  useLayoutEffect(() => {
    activeList.current = { keys, readAnswers: list.readAnswers };
    return () => {
      activeList.current = null;
    };
  });
  const loadPage = useAtomCommand(issueEnvironment.listPage, { reportFailure: false });
  const readPage = async (environmentId: EnvironmentId, cursors: IssueListCursors) => {
    const input = targets.find((target) => target.environmentId === environmentId)?.input;
    if (!input) return { failure: resolve(msg("The next page failed.")) };
    const result = await loadPage({ environmentId, input: { ...input, cursors } });
    if (result._tag !== "Failure") return result.value;
    const failure = squashAtomCommandFailure(result);
    return {
      failure: failure instanceof Error ? failure.message : resolve(msg("The next page failed.")),
    };
  };
  const [rereadPages] = useState(createIssuePageRereader);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- A refreshed first page reads the pages "Load more" had reached again from the server, so they show what changed.
  useEffect(() => {
    rereadPages(held, readPage, (environmentId, next) =>
      setPages((current) => new Map(current).set(environmentId, next)),
    );
  });
  const [loadingMore, setLoadingMore] = useState<string | null>(null);
  // One tracker group's button carries on that tracker's scopes only.
  const loadMore = async (environmentId: EnvironmentId, host: string) => {
    const page = held.get(environmentId);
    const cursors = page ? issueCursorsForHost(page.nextCursors, host) : {};
    if (!page || page.rereading || Object.keys(cursors).length === 0 || loadingMore !== null)
      return;
    setLoadingMore(`${environmentId} ${host}`);
    const result = await readPage(environmentId, cursors);
    setLoadingMore(null);
    const active = activeList.current;
    if (active?.keys.get(environmentId) !== page.list) return;
    setPages((current) =>
      applyIssueContinuations(current, active.readAnswers(), active.keys, [
        { environmentId, page, result, cursors },
      ]),
    );
  };

  // Rows grouped per tracker account, so a tracker that cannot be read says so where its rows
  // would be, and each tracker's rows carry on from their own cursors.
  // The server names every tracker so the menu can switch hosts, but reads only the chosen one.
  const chosenHost = search.host?.toLowerCase();
  // A server older than `excludeProjectIds` still answers for hidden projects.
  const shown =
    chosenHost || hiddenProjects.size > 0
      ? new Map(
          [...held].map(([environmentId, page]) => [
            environmentId,
            {
              ...page,
              entries: page.entries.filter(
                (entry) =>
                  !hiddenProjects.has(
                    pullRequestProjectKey({ environmentId, id: entry.projectId }),
                  ),
              ),
              errors: page.errors.filter(
                (error) =>
                  !hiddenProjects.has(
                    pullRequestProjectKey({ environmentId, id: error.projectId }),
                  ),
              ),
              answer: {
                ...page.answer,
                scopes: page.answer.scopes?.filter(
                  (scope) =>
                    !hiddenProjects.has(
                      pullRequestProjectKey({ environmentId, id: scope.projectId }),
                    ),
                ),
                trackers: chosenHost
                  ? page.answer.trackers.filter(
                      (tracker) => tracker.host.toLowerCase() === chosenHost,
                    )
                  : page.answer.trackers,
              },
            },
          ]),
        )
      : held;
  const groups = groupIssues(shown, debouncedQuery, projects, search.order ?? "updated");
  // Natron: until this person's logins are known, nothing can be called someone else's.
  const ownLogins = useOwnLogins();
  const narrowed =
    search.who !== "all" || Boolean(debouncedQuery || search.assignee || search.label?.length);
  const rows = groups
    .flatMap((group) => group.rows)
    .toSorted(issueOrder(search.order ?? "updated"));
  const isOthers = (row: (typeof rows)[number]) =>
    ownLogins.size > 0 && issueOwner(workOwners, row) === null && !concernsLogins(row, ownLogins);
  // Each repository is read on its own, and its cursor ends with its name.
  const hasMore = (row: (typeof rows)[number]) =>
    Object.keys(held.get(row.environmentId)?.nextCursors ?? {}).some(
      (cursor) => cursor.startsWith(`${row.host} `) && cursor.endsWith(row.scope.toLowerCase()),
    );
  const { sections, folds } = useProjectSections({
    page: "issues",
    narrowed,
    parts: [
      { key: "own", entries: rows.filter((row) => !isOthers(row)) },
      { key: "others", entries: rows.filter(isOthers) },
    ],
    repositoryOf: (row) => row.scope,
    hasMore,
  });
  const filterScopes = issueFilterScopes(
    shown,
    projects.filter((project) => !hiddenProjects.has(pullRequestProjectKey(project))),
  );

  const hostOptions = hostOptionsFor(
    [...held.values()].flatMap((page) => page.answer.trackers),
    search.host,
    resolve,
  );

  const updateSearch = (
    patch: { [Key in keyof IssuesSearch]?: IssuesSearch[Key] | undefined },
    options?: { readonly replace: boolean },
  ) => {
    const merged = { ...search, ...patch };
    const next: IssuesSearch = {
      who: merged.who ?? search.who,
      status: merged.status ?? search.status,
      ...(merged.hideProjects?.length ? { hideProjects: merged.hideProjects } : {}),
      ...(merged.host ? { host: merged.host } : {}),
      q: merged.q || undefined,
      ...(merged.label?.length ? { label: merged.label } : {}),
      ...(merged.assignee ? { assignee: merged.assignee } : {}),
      ...(merged.order ? { order: merged.order } : {}),
      ...(merged.selectedEnvironmentId
        ? { selectedEnvironmentId: merged.selectedEnvironmentId }
        : {}),
      ...(merged.selectedProjectId ? { selectedProjectId: merged.selectedProjectId } : {}),
      ...(merged.selectedHost ? { selectedHost: merged.selectedHost } : {}),
      ...(merged.tracker ? { tracker: merged.tracker } : {}),
      ...(merged.scope ? { scope: merged.scope } : {}),
      ...(merged.key ? { key: merged.key } : {}),
    };
    writeIssueListPreferences(issueListPreferences(next));
    void navigate({ search: next, ...options });
  };
  // Typing must not add a history entry per character.
  const updateQuery = (q: string) => updateSearch({ q: q || undefined }, { replace: true });
  const clearedSelection = {
    selectedEnvironmentId: undefined,
    selectedProjectId: undefined,
    selectedHost: undefined,
    tracker: undefined,
    scope: undefined,
    key: undefined,
  } as const;

  // One shared panel for the page, with a fixed sentinel ref, as the pull-request page does.
  const rightPanelRef = capableEnvironments.length === 0 ? null : ISSUES_PANEL_REF;
  const rightPanelState = useRightPanelStore((state) =>
    selectThreadRightPanelState(state.byThreadKey, rightPanelRef),
  );
  const selectedSurface = useRightPanelStore((state) =>
    selectSelectedRightPanelSurface(state.byThreadKey, rightPanelRef),
  );
  const panelSurface =
    selectedSurface?.kind === "issue" || selectedSurface?.kind === "pull-request"
      ? selectedSurface
      : null;
  const { active: panelAnimationsActive, durationMs } = usePanelAnimationSettings();
  const presenceValue = { activeSurface: panelSurface, surfaces: rightPanelState.surfaces };
  const presence = usePanelPresence(
    rightPanelState.isOpen && panelSurface !== null,
    presenceValue,
    panelAnimationsActive,
    rightPanelRef?.threadId ?? null,
    durationMs,
  );
  const renderedSurface = presence.value?.activeSurface ?? null;
  const panelFillsPage = usePanelNeedsWholePage() && rightPanelState.isOpen && presence.present;
  const panelEnvironmentId =
    (renderedSurface?.environmentId as EnvironmentId | undefined) ??
    capableEnvironments[0]?.environmentId ??
    null;

  const panelListEntry =
    renderedSurface?.kind === "issue"
      ? (groups
          .flatMap((group) => group.rows)
          .find(
            (row) =>
              row.environmentId === panelEnvironmentId &&
              issueEntryKey(row) ===
                issueEntryKey({
                  ...renderedSurface,
                  host: renderedSurface.host ?? row.host,
                  projectId: renderedSurface.projectId as ProjectId,
                }),
          ) ?? null)
      : null;

  const selectSurfaceInUrl = (surface: RightPanelSurface | null) =>
    updateSearch(
      surface?.kind === "issue"
        ? {
            selectedEnvironmentId: surface.environmentId as EnvironmentId | undefined,
            selectedProjectId: surface.projectId as ProjectId,
            selectedHost: surface.host,
            tracker: surface.tracker,
            scope: surface.scope,
            key: surface.key,
          }
        : clearedSelection,
    );

  const prefetchEntry = useIssueIntentPrefetch((target) =>
    groups.some((group) =>
      group.rows.some(
        (row) =>
          row.environmentId === target.environmentId &&
          issueEntryKey(row) === issueEntryKey(target) &&
          // The issue of a saved row can be closed since, so the row loads nothing ahead.
          !("saved" in (held.get(row.environmentId)?.answer ?? {})),
      ),
    ),
  );
  const selectEntry = (entry: Omit<IssueRowTarget, "host"> & { readonly host?: string }) => {
    if (rightPanelRef === null) return;
    useRightPanelStore.getState().openIssue(rightPanelRef, entry);
    updateSearch({
      selectedEnvironmentId: entry.environmentId,
      selectedProjectId: entry.projectId,
      selectedHost: entry.host,
      tracker: entry.tracker,
      scope: entry.scope,
      key: entry.key,
    });
  };

  // A link into the page names an issue before any row was pressed.
  const urlNamedIssueRef = useRef(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- mirrors the URL-linked issue into the right panel store, hiding it when history clears the selection
  useEffect(() => {
    const wasNamed = urlNamedIssueRef.current;
    urlNamedIssueRef.current = false;
    if (rightPanelRef === null) return;
    if (!search.tracker || !search.scope || !search.key || !search.selectedProjectId) {
      // Back past the first selection: hide the issue, keeping its tab and any open pull request.
      const store = useRightPanelStore.getState();
      const active = selectActiveRightPanelSurface(store.byThreadKey, rightPanelRef);
      if (wasNamed && active?.kind === "issue") store.close(rightPanelRef);
      return;
    }
    urlNamedIssueRef.current = true;
    useRightPanelStore.getState().openIssue(rightPanelRef, {
      ...(search.selectedEnvironmentId === undefined
        ? {}
        : { environmentId: search.selectedEnvironmentId }),
      projectId: search.selectedProjectId,
      ...(search.selectedHost === undefined ? {} : { host: search.selectedHost }),
      tracker: search.tracker,
      scope: search.scope,
      key: search.key,
    });
  }, [
    rightPanelRef,
    search.tracker,
    search.scope,
    search.key,
    search.selectedProjectId,
    search.selectedHost,
    search.selectedEnvironmentId,
  ]);

  const closeSurfaces = (surfaces: readonly RightPanelSurface[]) => {
    if (rightPanelRef === null) return;
    useRightPanelStore.getState().closeSurfaces(
      rightPanelRef,
      surfaces.map((surface) => surface.id),
    );
    selectSurfaceInUrl(
      selectActiveRightPanelSurface(useRightPanelStore.getState().byThreadKey, rightPanelRef),
    );
  };
  const toggleRightPanel = () => {
    if (rightPanelRef === null) return;
    if (rightPanelState.isOpen) {
      useRightPanelStore.getState().close(rightPanelRef);
      updateSearch(clearedSelection);
      return;
    }
    if (panelSurface === null) return;
    useRightPanelStore.getState().show(rightPanelRef);
    selectSurfaceInUrl(panelSurface);
  };

  const readActiveCopyTarget = useActiveCopyReferenceReader({
    panelRef: rightPanelRef,
    fallbackEnvironmentId: panelEnvironmentId,
    fallbackIssueUrl: panelListEntry?.url ?? null,
    thread: null,
  });

  const rightPanelTabsRef = useRef<RightPanelTabsHandle>(null);
  const onRightPanelKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || isCommandPaletteOpen() || panelSurface === null) return;
    const command = resolveShortcutCommand(event, keybindings, {
      context: getShortcutContext(),
    });
    if (command === "thread.copyReference") {
      const target = readActiveCopyTarget();
      if (target === null) return;
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) void copyActiveReference(target, { notifySuccess: true });
      return;
    }
    if (command === "rightPanel.close" && !rightPanelState.isOpen) return;
    if (command !== "rightPanel.toggle" && command !== "rightPanel.close") return;
    if (isRightPanelShortcutBlockedByContextMenu(command)) return;
    if (document.querySelector(TYPE_TO_FOCUS_FLOATING_LAYER_SELECTOR) !== null) return;
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) return;
    if (command === "rightPanel.close") {
      if (!rightPanelTabsRef.current?.closeSelectedTabs()) closeSurfaces([panelSurface]);
    } else toggleRightPanel();
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- subscribes to the document right panel shortcut
  useEffect(() => {
    document.addEventListener("keydown", onRightPanelKeyDown);
    return () => document.removeEventListener("keydown", onRightPanelKeyDown);
  }, []);

  // Every writable scope the workspace has, for the composer.

  const boxLabels: Partial<Record<IssueInvolvement, string>> =
    boxName === null
      ? {}
      : {
          assigned: gt`Assigned to ${{ person: boxName }}`,
          authored: gt`Opened by agents`,
          mentioned: gt`Mentioning agents`,
        };
  const involvementOptions = resolveFilterOptions(INVOLVEMENT_TABS, resolve).map((option) => ({
    ...option,
    label: boxLabels[option.value] ?? option.label,
  }));

  // Natron: an empty list under filters offers to take them away.
  const filtered =
    search.who !== "all" ||
    search.status !== "open" ||
    hiddenProjects.size > 0 ||
    Boolean(search.host || search.assignee || search.label?.length);
  const clearFilters = () =>
    updateSearch({
      who: "all",
      status: "open",
      hideProjects: undefined,
      host: undefined,
      label: undefined,
      assignee: undefined,
    });
  const noneAnswered = list.answers.length === 0;
  /** Natron: the environment that has no account on this tracker's host, when a code signs it in. */
  const signInFor = (tracker: IssueTrackerSummary) => {
    const kind = tracker.configured ? null : codeHostToSignIn(tracker.tracker);
    if (kind === null) return null;
    const environmentId = [...held].find(([, page]) =>
      page.answer.trackers.some(
        (it) => !it.configured && issueTrackerKey(it) === issueTrackerKey(tracker),
      ),
    )?.[0];
    return environmentId === undefined ? null : { kind, environmentId };
  };
  const onlyGroup = groups.length === 1 ? groups[0] : undefined;
  const onlySignIn = onlyGroup === undefined ? null : signInFor(onlyGroup.tracker);

  const listBody: ReactNode = !issuesSupported ? (
    <PullRequestsUnavailableState
      icon={<IssueGlyph.issue />}
      title={gt`Issues unavailable`}
      error={gt`Update this environment's T3 Code server to browse issues.`}
    />
  ) : noneAnswered && list.awaitingFirstAnswer ? (
    <PullRequestListGhost ariaLabel={gt`Loading issues`} />
  ) : noneAnswered && list.error ? (
    <PullRequestsUnavailableState
      icon={<IssueGlyph.issue />}
      title={gt`Could not load issues`}
      error={list.error}
      onRetry={list.retry}
      refreshing={list.isPending}
    />
  ) : everyProjectHidden ? (
    <Empty>
      <EmptyMedia variant="icon">
        <IssueGlyph.issue />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>
          <T>Every project is hidden</T>
        </EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button variant="outline" onClick={() => updateSearch({ hideProjects: undefined })}>
          <T>Show all projects</T>
        </Button>
      </EmptyContent>
    </Empty>
  ) : groups.length === 0 ? (
    <Empty>
      <EmptyMedia variant="icon">
        <IssueGlyph.issue />
      </EmptyMedia>
      <EmptyHeader>
        <EmptyTitle>
          <T>No trackers to read</T>
        </EmptyTitle>
        <EmptyDescription>
          <T>Add a project whose remote is on a supported tracker.</T>
        </EmptyDescription>
      </EmptyHeader>
    </Empty>
  ) : onlySignIn ? (
    <PullRequestsUnavailableState
      error=""
      settingsEnvironmentId={onlySignIn.environmentId}
      signIn={onlySignIn.kind}
      onRetry={list.retry}
      refreshing={list.isPending}
    />
  ) : (
    <div className="flex flex-col gap-6">
      {list.error ? (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-warning/30 bg-warning-surface px-3 py-2 text-xs">
          <span>
            <T>
              <Var>{list.error}</Var> Showing the issues that loaded.
            </T>
          </span>
          <Button size="xs" variant="outline" onClick={list.retry}>
            <T>Retry</T>
          </Button>
        </div>
      ) : null}
      {/* Only what stands in the way of a tracker's issues; its rows are with their projects. */}
      {groups.map((group) => {
        const signIn = signInFor(group.tracker);
        if (group.tracker.configured && group.errors.length === 0) return null;
        const presentation = issueTrackerPresentation(group.tracker.tracker);
        return (
          <section key={issueTrackerKey(group.tracker)} className="flex flex-col gap-1">
            <h2 className="flex min-w-0 items-center gap-1.5 whitespace-nowrap px-3 text-xs font-medium text-muted-foreground">
              <presentation.Icon aria-hidden className="size-3.5 shrink-0" />
              <span className="shrink-0">{presentation.providerName}</span>
              {presentation.providerName.toLowerCase() !== group.tracker.host ? (
                <span className="min-w-0 truncate font-normal">· {group.tracker.host}</span>
              ) : null}
            </h2>
            {signIn ? (
              <div className="px-3 py-1">
                <CodeHostSignInButton
                  environmentId={signIn.environmentId}
                  kind={signIn.kind}
                  onSignedIn={list.retry}
                />
              </div>
            ) : !group.tracker.configured ? (
              <p className="px-3 text-sm text-muted-foreground">
                {group.tracker.detail === null
                  ? gt`This tracker cannot be read right now.`
                  : issueTrackerDetailText(group.tracker.detail, resolve)}{" "}
                <InlineButton
                  render={<Link to="/connectors" />}
                >{gt`Open connectors`}</InlineButton>
              </p>
            ) : null}
            {/* An unconfigured tracker already said why; its projects would only repeat it. */}
            {(group.tracker.configured ? group.errors : []).map((error) => (
              <p
                key={`${error.environmentId}:${error.projectTitle}`}
                className="px-3 text-xs text-destructive"
              >
                {error.projectTitle}: {error.message}
              </p>
            ))}
          </section>
        );
      })}
      {rows.length === 0 &&
      groups.some((group) => group.tracker.configured && group.errors.length === 0) ? (
        <p className="px-3 text-sm text-muted-foreground">
          {debouncedQuery ? (
            <T>Nothing matches that.</T>
          ) : filtered ? (
            <T>No issues under these filters.</T>
          ) : (
            <T>No open issues.</T>
          )}
        </p>
      ) : null}
      {folds !== null && rows.length > 0 && !sections.some((section) => section.concerns) ? (
        <p className="px-3 text-sm text-muted-foreground">
          <T>None of these is yours, and no agent works on one.</T>
        </p>
      ) : null}
      <div className="space-y-3">
        {sections.map((section) => (
          <ProjectSection
            key={section.key}
            section={section}
            folds={folds}
            hostIcon={
              groups.length > 1 && section.repository ? (
                <IssueTrackerIcon tracker={section.repository.sample.tracker} />
              ) : null
            }
            rowKeyOf={(row) => `${row.environmentId}:${issueEntryKey(row)}`}
          >
            {(row) => (
              <IssueRow
                entry={row}
                owner={issueOwner(workOwners, row)}
                selected={row === panelListEntry}
                showScope={section.repository === null}
                showTracker={groups.length > 1 && section.repository === null}
                {...(capableEnvironments.length > 1 && environmentLabels.has(row.environmentId)
                  ? { environmentLabel: environmentLabels.get(row.environmentId) }
                  : {})}
                onSelect={selectEntry}
                onIntent={prefetchEntry}
              />
            )}
          </ProjectSection>
        ))}
      </div>
      {/* ponytail: rows come in pages, so an own issue further back shows after "Load more". */}
      {groups.flatMap((group) =>
        group.more.map((environmentId) => {
          const { providerName } = issueTrackerPresentation(group.tracker.tracker);
          const page = held.get(environmentId);
          const moreFailure = page ? issueMoreFailureForHost(page, group.tracker.host) : null;
          return (
            <div key={`${environmentId} ${issueTrackerKey(group.tracker)}`}>
              {moreFailure === null ? null : (
                <p className="px-3 text-xs text-destructive">{moreFailure}</p>
              )}
              <Button
                size="sm"
                variant="ghost-muted"
                disabled={loadingMore !== null}
                onClick={() => void loadMore(environmentId, group.tracker.host)}
              >
                {loadingMore === `${environmentId} ${group.tracker.host}` ? (
                  <T>Loading…</T>
                ) : moreFailure !== null ? (
                  <T>Retry</T>
                ) : groups.filter(({ more }) => more.length > 0).length > 1 ? (
                  gt`Load more from ${{ host: providerName }}`
                ) : (
                  <T>Load more</T>
                )}
              </Button>
            </div>
          );
        }),
      )}
      {filtered && !list.isPending && rows.length === 0 ? (
        <Button size="sm" variant="outline" className="mx-3 self-start" onClick={clearFilters}>
          <T>Clear filters</T>
        </Button>
      ) : null}
    </div>
  );

  const panelControls = (
    <PanelLayoutControls
      showTerminalControl={false}
      showThreadPanelControl={false}
      terminalAvailable={false}
      terminalOpen={false}
      terminalShortcutLabel={null}
      threadPanelOpen={false}
      threadPanelPresentation="inline"
      threadPanelShortcutLabel={null}
      onToggleThreadPanel={() => undefined}
      rightPanelAvailable={panelSurface !== null}
      rightPanelOpen={rightPanelState.isOpen}
      rightPanelShortcutLabel={shortcutLabelForCommand(keybindings, "rightPanel.toggle")}
      rightPanelUnavailableLabel={gt`Select an issue first`}
      onToggleTerminal={() => undefined}
      onToggleRightPanel={toggleRightPanel}
    />
  );

  return (
    <SidebarInset
      {...workspaceAreaProps("issues", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="relative flex min-h-0 flex-1">
        <div
          inert={panelFillsPage}
          className={cn(
            "@container/issue-list flex min-h-0 min-w-0 flex-col overflow-x-hidden bg-background",
            panelFillsPage ? "w-0 flex-none" : "flex-1",
          )}
        >
          <WorkspacePageHeader
            electron={isElectron}
            reserveNativeControls={!rightPanelState.isOpen}
            className="relative bg-background"
          >
            <WorkspaceBreadcrumb ariaLabel={gt`Issues breadcrumb`}>
              <WorkspaceBreadcrumbItem current className="gap-2">
                <PageMark page="issues" />
                <h1 className="truncate">
                  <T context="page title, list of issues">Issues</T>
                </h1>
              </WorkspaceBreadcrumbItem>
            </WorkspaceBreadcrumb>
            <div className="min-w-0 flex-1" />
            <div
              className="flex items-center gap-1 [-webkit-app-region:no-drag]"
              data-workspace-titlebar-controls
            >
              {/* Natron: in reach while the list scrolls, and the filters fit on one line. */}
              {onlySignIn ? null : (
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={gt`Refresh issues`}
                  onClick={list.refresh}
                  disabled={list.isPending}
                >
                  <RefreshIcon size="md" refreshing={list.isPending} />
                </Button>
              )}
              {panelFillsPage ? null : panelControls}
            </div>
          </WorkspacePageHeader>

          <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
            <WorkspacePageContainer width="expanded" className="min-h-full gap-4">
              {/* Natron: nothing to filter before the first sign-in. "All" is the first host option. */}
              <div
                className={
                  onlySignIn && hostOptions.length <= 2
                    ? "hidden"
                    : "flex flex-wrap items-center gap-2"
                }
              >
                <div className="min-w-0 basis-full @3xl/issue-list:basis-0 @3xl/issue-list:flex-1">
                  <PullRequestSearchInput
                    value={search.q ?? ""}
                    label={gt`Search issues`}
                    placeholder={gt`Search issues`}
                    busy={
                      (search.q ?? "") !== debouncedQuery ||
                      (debouncedQuery.length > 0 && list.isPending)
                    }
                    onChange={updateQuery}
                    onSubmit={updateQuery}
                  />
                </div>
                <PullRequestCompactFilterMenu
                  label={gt`Sort issues`}
                  triggerIcon={<ArrowDownUpIcon aria-hidden className="size-4" />}
                  triggerLabel={gt({ context: "verb, button that sorts a list" })`Sort`}
                  outlined
                  value={search.order ?? "updated"}
                  options={resolveFilterOptions(SORT_OPTIONS, resolve)}
                  onChange={(order) =>
                    updateSearch({ order: order === "created" ? "created" : undefined })
                  }
                />
                <IssueFiltersMenu
                  state={search.status}
                  stateOptions={resolveFilterOptions(STATE_TABS, resolve)}
                  onState={(status) => updateSearch({ status })}
                  involvement={search.who}
                  involvementOptions={involvementOptions}
                  onInvolvement={(who) => updateSearch({ who })}
                  scopes={filterScopes}
                  labels={search.label ?? []}
                  onLabels={(label) => updateSearch({ label })}
                  assignee={search.assignee}
                  onAssignee={(assignee) => updateSearch({ assignee })}
                  projects={filterProjects}
                  hiddenProjects={hiddenProjects}
                  onHiddenProjects={(hideProjects) => updateSearch({ hideProjects })}
                />
                <SavedViewsMenu
                  kind={ISSUE_SAVED_VIEWS}
                  preferences={search}
                  onApply={(view) =>
                    // Explicit clears replace the old list scope; the selected issue stays open.
                    updateSearch({
                      who: view.who,
                      status: view.status,
                      hideProjects: view.hideProjects,
                      host: view.host,
                      q: view.q,
                      label: view.label,
                      assignee: view.assignee,
                      order: view.order,
                    })
                  }
                />
                {/* Natron: "All" is the first option, so one tracker leaves nothing to choose. */}
                {hostOptions.length > 2 || search.host ? (
                  <FilterMenu
                    label={gt`Filter by tracker`}
                    value={search.host ?? ""}
                    options={hostOptions}
                    onChange={(host) => updateSearch({ host: host || undefined })}
                  />
                ) : null}
              </div>
              {listBody}
            </WorkspacePageContainer>
          </div>
        </div>

        {presence.present &&
        renderedSurface &&
        panelEnvironmentId !== null &&
        rightPanelRef !== null ? (
          <RightPanelTabs
            ref={rightPanelTabsRef}
            mode="inline"
            open={rightPanelState.isOpen}
            maximized={panelFillsPage}
            layoutControls={panelFillsPage ? panelControls : undefined}
            keybindings={keybindings}
            getShortcutContext={getShortcutContext}
            widthStorageKey="t3code:issue-panel-width"
            defaultWidth={typeof window === "undefined" ? 640 : Math.floor(window.innerWidth / 2)}
            surfaces={presence.value?.surfaces ?? []}
            environmentId={panelEnvironmentId}
            activeSurfaceId={renderedSurface.id}
            pendingSurfaceIds={EMPTY_SET}
            previewSessions={EMPTY_RECORD}
            desktopByTabId={EMPTY_RECORD}
            terminalLabelsById={EMPTY_MAP}
            onActivate={(surface) => {
              useRightPanelStore.getState().activateSurface(rightPanelRef, surface.id);
              selectSurfaceInUrl(surface);
            }}
            onCloseSurface={(surface) => closeSurfaces([surface])}
            onCloseSelectedSurfaces={closeSurfaces}
            onCloseOtherSurfaces={(surface) => {
              useRightPanelStore.getState().closeOtherSurfaces(rightPanelRef, surface.id);
              selectSurfaceInUrl(surface);
            }}
            onCloseSurfacesToRight={(surface) => {
              useRightPanelStore.getState().closeSurfacesToRight(rightPanelRef, surface.id);
              selectSurfaceInUrl(
                selectActiveRightPanelSurface(
                  useRightPanelStore.getState().byThreadKey,
                  rightPanelRef,
                ),
              );
            }}
            onCloseAllSurfaces={() => {
              useRightPanelStore.getState().closeAllSurfaces(rightPanelRef);
              selectSurfaceInUrl(null);
            }}
            onMoveSurfaces={(surfaceIds, targetId) =>
              useRightPanelStore.getState().moveSurfaces(rightPanelRef, surfaceIds, targetId)
            }
            onCopyFilePath={() => undefined}
            onAddBrowser={() => undefined}
            onAddBrowserInProfile={() => undefined}
            onAddTerminal={() => undefined}
            onAddDiff={() => undefined}
            onAddFiles={() => undefined}
            onAddPullRequest={() => undefined}
            onAddPullRequests={() => undefined}
            onAddDevice={() => undefined}
            browserAvailable={false}
            terminalAvailable={false}
            diffAvailable={false}
            filesAvailable={false}
            pullRequestAvailable={false}
            pullRequestsAvailable={false}
            deviceAvailable={false}
          >
            <PullRequestMarkdownPanelContext value={rightPanelRef}>
              {renderedSurface.kind === "issue" ? (
                <IssueDetailPanel
                  key={`${panelEnvironmentId}:${renderedSurface.id}`}
                  environmentId={panelEnvironmentId}
                  listEntry={panelListEntry}
                  reference={issuePanelReference({
                    projectId: renderedSurface.projectId as ProjectId,
                    tracker: renderedSurface.tracker as IssueTrackerKind,
                    host: renderedSurface.host,
                    scope: renderedSurface.scope,
                    key: renderedSurface.key,
                  })}
                  url={renderedSurface.url}
                  onSelectPullRequest={(reference) => {
                    useRightPanelStore.getState().openPullRequest(rightPanelRef, {
                      projectId: reference.projectId,
                      repository: reference.repository,
                      number: reference.number,
                      ...(reference.host === undefined ? {} : { host: reference.host }),
                      environmentId: panelEnvironmentId,
                    });
                  }}
                  onSelectIssue={({ host, ...reference }) =>
                    selectEntry({
                      ...reference,
                      ...(host === undefined ? {} : { host }),
                      environmentId: panelEnvironmentId,
                    })
                  }
                />
              ) : (
                <PullRequestDetailPanel
                  key={renderedSurface.id}
                  getShortcutContext={getShortcutContext}
                  shortcutsEnabled={panelSurface?.id === renderedSurface.id}
                  environmentId={panelEnvironmentId}
                  reference={{
                    projectId: (renderedSurface as PullRequestSurface).projectId as ProjectId,
                    repository: (renderedSurface as PullRequestSurface).repository,
                    number: (renderedSurface as PullRequestSurface).number,
                    ...((renderedSurface as PullRequestSurface).host
                      ? { host: (renderedSurface as PullRequestSurface).host }
                      : {}),
                  }}
                />
              )}
            </PullRequestMarkdownPanelContext>
          </RightPanelTabs>
        ) : null}
      </div>
    </SidebarInset>
  );
}

function IssueTrackerIcon(props: { readonly tracker: IssueTrackerKind }) {
  const { Icon, providerName } = issueTrackerPresentation(props.tracker);
  return <Icon aria-label={providerName} className="size-3 shrink-0 text-muted-foreground" />;
}

function FilterMenu<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: ReadonlyArray<PullRequestFilterOption<Value>>;
  onChange: (value: Value) => void;
}) {
  const current = options.find((option) => option.value === value) ?? options[0];
  if (!current) return null;
  return (
    <Menu>
      <MenuTrigger aria-label={`${label}: ${current.label}`} render={<Button variant="outline" />}>
        <PullRequestFilterOptionIcon option={current} />
        <span className="truncate">{current.label}</span>
      </MenuTrigger>
      <MenuPopup align="start">
        <MenuRadioGroup value={value} onValueChange={(next) => onChange(next as Value)}>
          {options.map((option) => (
            <MenuRadioItem
              key={option.value}
              value={option.value}
              disabled={option.unavailable !== undefined}
            >
              <span className="flex min-w-0 items-center gap-2">
                <PullRequestFilterOptionIcon option={option} />
                <span className="min-w-0 flex-1 truncate">{option.label}</span>
              </span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuPopup>
    </Menu>
  );
}
