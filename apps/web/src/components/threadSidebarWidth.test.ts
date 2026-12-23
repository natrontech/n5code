import { expect, it } from "vite-plus/test";

import { RIGHT_PANEL_SHEET_MAX_WIDTH } from "../rightPanelLayout";
import { resolveThreadSidebarMaximumWidth } from "./threadSidebarWidth";

const RAIL = 84;

it("leaves room for the chat and the side panel once they sit next to each other", () => {
  for (const viewport of [RIGHT_PANEL_SHEET_MAX_WIDTH + 1, 1280, 1920]) {
    const list = resolveThreadSidebarMaximumWidth(viewport);
    expect(viewport - RAIL - list).toBeGreaterThanOrEqual(720);
  }
  // Below that the panel lies over the chat, so the list may take more.
  const list = resolveThreadSidebarMaximumWidth(RIGHT_PANEL_SHEET_MAX_WIDTH);
  expect(RIGHT_PANEL_SHEET_MAX_WIDTH - RAIL - list).toBe(640);
});
