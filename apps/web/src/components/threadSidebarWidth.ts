import { RIGHT_PANEL_SHEET_MAX_WIDTH } from "../rightPanelLayout";

export const THREAD_SIDEBAR_WIDTH_STORAGE_KEY = "chat_thread_sidebar_width";
const THREAD_SIDEBAR_DEFAULT_WIDTH = 16 * 16;
const THREAD_SIDEBAR_MIN_WIDTH_REM = 13;
const THREAD_SIDEBAR_MIN_WIDTH = THREAD_SIDEBAR_MIN_WIDTH_REM * 16;
const THREAD_MAIN_CONTENT_MIN_WIDTH = 40 * 16;
/** The chat and the side panel next to each other, 360px each. */
const THREAD_MAIN_CONTENT_WITH_PANEL_MIN_WIDTH = 45 * 16;
/** Natron: `--n5-rail` at the default font size. */
const RAIL_WIDTH = 84;

// The sidebar's rows and footer are sized in rem, so a larger interface font needs a wider minimum.
export function resolveThreadSidebarMinimumWidth(
  brandWidth: number,
  interfaceFontSize: number,
): number {
  return Math.max(
    THREAD_SIDEBAR_MIN_WIDTH,
    THREAD_SIDEBAR_MIN_WIDTH_REM * interfaceFontSize,
    Math.ceil(brandWidth),
  );
}

export function resolveThreadSidebarMaximumWidth(
  viewportWidth: number,
  minimumWidth = THREAD_SIDEBAR_MIN_WIDTH,
): number {
  const contentWidth =
    viewportWidth > RIGHT_PANEL_SHEET_MAX_WIDTH
      ? THREAD_MAIN_CONTENT_WITH_PANEL_MIN_WIDTH
      : THREAD_MAIN_CONTENT_MIN_WIDTH;
  return Math.max(minimumWidth, Math.floor(viewportWidth) - RAIL_WIDTH - contentWidth);
}

export function clampThreadSidebarWidth(
  width: number,
  minimumWidth: number,
  maximumWidth: number,
): number {
  return Math.min(maximumWidth, Math.max(minimumWidth, width));
}

export function resolveInitialThreadSidebarWidth(storedWidth: number | null): number {
  return storedWidth === null
    ? THREAD_SIDEBAR_DEFAULT_WIDTH
    : Math.max(THREAD_SIDEBAR_MIN_WIDTH, storedWidth);
}
