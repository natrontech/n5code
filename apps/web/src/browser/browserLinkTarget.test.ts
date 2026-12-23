import { expect, it } from "vite-plus/test";

import { prefersInApp } from "./browserLinkTarget";

it("opens a box's localhost in the box's own browser where nothing forwards it", () => {
  expect(prefersInApp("http://127.0.0.1:8123/", "system", false)).toBe(true);
  expect(prefersInApp("http://localhost:3000", "system", false)).toBe(true);
  // The desktop app forwards the port, so the setting decides.
  expect(prefersInApp("http://localhost:3000", "system", true)).toBe(false);
  expect(prefersInApp("https://example.com", "system", false)).toBe(false);
  expect(prefersInApp("https://example.com", "app", true)).toBe(true);
});
