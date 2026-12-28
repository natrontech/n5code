// oxlint-disable effecttsgo/node-builtin-import -- Reads the real catalogs the build renames.

import * as NodeFS from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { n5Catalog, n5Name, n5ServerName, n5Texts } from "./n5-name.ts";

const catalog = (app: string, locale: string): Parameters<typeof n5Catalog>[0] =>
  JSON.parse(
    NodeFS.readFileSync(
      new URL(`../../apps/${app}/src/i18n/translations/${locale}.json`, import.meta.url),
      "utf8",
    ),
  );

describe("n5Name", () => {
  it("renames the app, its threads and its tools", () => {
    expect(n5Name("Restart T3 Code. T3\n  Code's log. Started a T3 thread, T3 tools")).toBe(
      "Restart N5 Code. N5\n  Code's log. Started an N5 thread, N5 tools",
    );
    expect(n5Name("Leave empty to use the T3 home folder. Open pages in T3's browser.")).toBe(
      "Leave empty to use the N5 home folder. Open pages in N5's browser.",
    );
    expect(n5Name("T3 system footprint. Not a child of the T3 Server. Restart a T3 server.")).toBe(
      "N5 system footprint. Not a child of the N5 Server. Restart an N5 server.",
    );
  });

  // Whoever follows such a link would get upstream's app.
  it.each([
    "apps/server/src/cli/install.ts",
    "apps/server/src/cloud/servicePreflight.ts",
    "apps/web/src/branding.ts",
    "packages/shared/src/cliRelease.ts",
    "packages/ssh/src/tunnel.ts",
  ])("offers N5's own installer and downloads in %s", (path) => {
    const text = NodeFS.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
    expect(text).toMatch(/t3\.codes\/(?:install|download)/);
    expect(n5Name(text)).toContain("natrontech/n5code");
    expect(n5Name(text)).not.toMatch(/t3\.codes\/(?:install|download)/);
  });

  // npm's `t3` is upstream's program, and new projects carry the link into people's repositories.
  it.each([
    ["apps/server/src/project/ManagedProjectFolders.ts", "[N5 Code](https://github.com/natro"],
    ["apps/server/src/preview/ServerBrowserStream.ts", "sudo $(command -v t3) browser setup"],
    ["packages/client-runtime/src/preview/serverBrowserStream.ts", "sudo $(command -v t3) browser"],
    ["apps/web/src/hooks/useStartTriage.ts", '"t3 triage"'],
    ["apps/web/src/lib/bootError.ts", '"t3 triage"'],
  ])("names N5's own program and page in %s", (path, ours) => {
    const text = n5Name(NodeFS.readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
    expect(text).toContain(ours);
    expect(text).not.toMatch(/npx t3|\]\(https:\/\/t3\.codes/);
  });

  it.each([
    "T3 Connect",
    "link a paid T3 Chat account",
    "add this machine to the T3 account",
    "Send this report to the T3 team?",
    "names a T3 server inside sentences",
    `<T context="verb, adds an agent's MCP server to T3 Code">Add</T>`,
    'gt({ context: "noun, the T3 Code server" })`server`',
    "T3 Code (Alpha)",
    "T3 Code SnapShots",
    "T3 Code app for iPhone and Android",
    "Written by T3 Code: runs the desktop app's bundled t3 CLI.",
    "Description=T3 Code server",
    "T3CODE_HOME",
  ])("keeps %s", (text) => {
    expect(n5Name(text)).toBe(text);
  });
});

describe("n5Texts", () => {
  it("renames every text in a package's settings", () => {
    expect(n5Texts({ camera: "T3 Code uses the camera.", types: ["Web page"], on: true })).toEqual({
      camera: "N5 Code uses the camera.",
      types: ["Web page"],
      on: true,
    });
  });
});

describe("n5ServerName", () => {
  const server = (path: string): string =>
    n5ServerName(
      NodeFS.readFileSync(new URL(`../../apps/server/src/${path}`, import.meta.url), "utf8"),
    );

  it("renames what people and agents read", () => {
    expect(server("orchestration-v2/UserFacingErrors.ts")).not.toContain("T3 Code");
    expect(server("mcp/toolkits/orchestrator/tools.ts")).toContain('"Read an N5 thread"');
    expect(server("orchestration-v2/RestartBackgroundNote.ts")).toContain(
      "the N5 server restarted",
    );
  });

  it("still knows its own note in conversations from before the new name", () => {
    expect(
      server("../../../packages/provider-core/src/server/orchestrationInstructions.ts"),
    ).toContain("you are running in (?:T3|N5) Code/");
  });

  // Other programs know the server by these.
  it.each([
    ["provider/CodexProvider.ts", 'CODEX_CLIENT_NAME = "T3 Code"'],
    ["provider/CodexChatGptAuth.ts", 'agent_name_hint: "T3 Code"'],
    ["vcs/GitVcsDriver.ts", 'GIT_AUTHOR_NAME: "T3 Code"'],
    ["cloud/bootService.ts", "Description=T3 Code server"],
    ["cloud/bootService.ts", "<Description>T3 Code server"],
  ])("keeps the name in %s", (path, name) => {
    expect(server(path)).toContain(name);
  });
});

describe("n5Catalog", () => {
  // A changed key format in GT would silently turn these texts English.
  it.each(["web", "desktop"])("finds the new key of every renamed text (%s)", (app) => {
    const english = catalog(app, "en");
    const changed = Object.values(english).filter(
      (source) => n5Name(JSON.stringify(source)) !== JSON.stringify(source),
    );
    const added = Object.entries(n5Catalog(english, english)).filter(([key]) => !(key in english));
    expect(added.length).toBe(changed.length);
    expect(added.length).toBeGreaterThan(20);
  });

  it("keeps German German", () => {
    const english = catalog("web", "en");
    const german = catalog("web", "de");
    const added = Object.entries(n5Catalog(english, german)).filter(([key]) => !(key in german));
    expect(added.map(([, text]) => text)).toContain("N5-Threads erstellen");
    expect(JSON.stringify(added)).not.toMatch(/\bT3 Code\b/);
  });
});
