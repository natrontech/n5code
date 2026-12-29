import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { fetchReleases } from "./releases";

const signal = new AbortController().signal;
const refused = () => Promise.resolve(new Response("rate limit exceeded", { status: 403 }));
const release = {
  tag_name: "v0.1.18-natron.452",
  created_at: "2026-12-29T11:17:59Z",
  published_at: "2026-12-29T11:27:18Z",
  body: "### Fixed\n- **A title.** A text.",
  author: "left out",
};

afterEach(() => vi.unstubAllGlobals());

describe("fetchReleases", () => {
  it("shows the last answer when GitHub refuses", async () => {
    vi.stubGlobal("fetch", vi.fn(refused));
    await expect(fetchReleases(signal)).rejects.toThrow("no answer is kept");

    vi.stubGlobal(
      "fetch",
      vi.fn(() => Promise.resolve(Response.json([release]))),
    );
    const answer = await fetchReleases(signal);
    expect(answer).toMatchObject([
      { version: "0.1.18-natron.452", groups: [{ heading: "Fixed" }] },
    ]);

    vi.stubGlobal("fetch", vi.fn(refused));
    await expect(fetchReleases(signal)).resolves.toEqual(answer);
  });
});
