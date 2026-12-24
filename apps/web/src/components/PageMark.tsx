import {
  CalendarClockIcon,
  FolderIcon,
  HistoryIcon,
  LightbulbIcon,
  PlugIcon,
  ServerIcon,
  UsersIcon,
} from "lucide-react";

import { IssueGlyph } from "./issue/issuePresentation";
import { PullRequestGlyph } from "./pullRequest/pullRequestIcons";

const PAGE_ICONS = {
  team: UsersIcon,
  projects: FolderIcon,
  "pull-requests": PullRequestGlyph.pullRequest,
  issues: IssueGlyph.issue,
  runs: HistoryIcon,
  schedules: CalendarClockIcon,
  boxes: ServerIcon,
  connectors: PlugIcon,
  improve: LightbulbIcon,
};

export type MarkedPage = keyof typeof PAGE_ICONS;

/** Natron: a page's icon, the same in the sidebar and in the page's title. */
export function PageMark({ page }: { readonly page: MarkedPage }) {
  const Icon = PAGE_ICONS[page];
  return <Icon aria-hidden className="size-4 shrink-0" />;
}
