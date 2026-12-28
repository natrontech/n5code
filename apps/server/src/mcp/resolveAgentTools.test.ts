import { ProjectId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProvider } from "@t3tools/contracts/server";
import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts/settings";
import { isAgentMcpServerOff } from "@t3tools/shared/agentTools";
import { describe, expect, it } from "vite-plus/test";

import { listAgentTools, resolveAgentTools } from "./resolveAgentTools.ts";

const projectId = ProjectId.make("project-a");
const claude = ProviderInstanceId.make("claudeAgent");
const codex = ProviderInstanceId.make("codex");

const skill = (name: string, enabled = true) => ({ name, path: `/skills/${name}`, enabled });
const provider = (
  instanceId: ProviderInstanceId,
  skills: ReturnType<typeof skill>[],
): ServerProvider => ({ instanceId, skills }) as unknown as ServerProvider;

const settings = {
  ...DEFAULT_SERVER_SETTINGS,
  mcpServers: {
    github: {
      enabled: false,
      transport: { type: "http", url: "https://api.example.com/mcp", headers: [] },
    },
    docs: {
      enabled: true,
      transport: { type: "stdio", command: "node", args: ["docs.mjs"], env: [] },
    },
  },
  disabledSkills: ["grill-me"],
  projectSettingsOverrides: {
    [projectId]: {
      mcpServers: {
        tracker: {
          enabled: true,
          transport: { type: "stdio", command: "tracker-mcp", args: [], env: [] },
        },
      },
    },
  },
} satisfies ServerSettings;

describe("listAgentTools", () => {
  it("shows the thread's switches next to what settings give", () => {
    const overrides = { mcpServers: { github: true, docs: false }, skills: { "grill-me": true } };
    const listed = listAgentTools({
      settings,
      projectId,
      overrides,
      providers: [
        provider(claude, [skill("grill-me"), skill("Review"), skill("off-in-provider", false)]),
        provider(codex, [skill("review")]),
      ],
    });

    expect(listed.mcpServers).toEqual([
      {
        name: "docs",
        summary: "node docs.mjs",
        definedBy: "settings",
        settingsEnabled: true,
        enabled: false,
      },
      {
        name: "github",
        summary: "https://api.example.com/mcp",
        definedBy: "settings",
        settingsEnabled: false,
        enabled: true,
      },
      {
        name: "tracker",
        summary: "tracker-mcp",
        definedBy: "project",
        settingsEnabled: true,
        enabled: true,
      },
    ]);
    // Skills are one row per name across providers; one a provider turned off is not offered.
    expect(listed.skills).toEqual([
      { name: "grill-me", providers: [claude], settingsEnabled: false, enabled: true },
      { name: "Review", providers: [claude, codex], settingsEnabled: true, enabled: true },
    ]);
    // Sessions get the same answer the list shows.
    expect(
      resolveAgentTools(settings, projectId, overrides).servers.map((server) => server.name),
    ).toEqual(["github", "tracker"]);
  });
});

describe("resolveAgentTools", () => {
  it("gives a person's own server only to threads they started", () => {
    const owned = {
      ...settings,
      mcpServers: { ...settings.mcpServers, docs: { ...settings.mcpServers.docs, owner: "ada" } },
    };
    const names = (starter?: Parameters<typeof resolveAgentTools>[3], overrides = {}) =>
      resolveAgentTools(owned, projectId, overrides, starter).servers.map(({ name }) => name);
    const listed = (starter?: Parameters<typeof resolveAgentTools>[3]) =>
      listAgentTools({
        settings: owned,
        projectId: null,
        overrides: undefined,
        providers: [],
        starter,
      }).mcpServers.map(({ name }) => name);

    expect(names({ sessionId: "laptop", label: "ada" })).toEqual(["docs", "tracker"]);
    expect(names({ sessionId: "phone", label: "bob" })).toEqual(["tracker"]);
    // Another person's thread can't switch it on, and no starter means nobody's.
    expect(names({ sessionId: "phone", label: "bob" }, { mcpServers: { docs: true } })).toEqual([
      "tracker",
    ]);
    expect(names()).toEqual(["tracker"]);
    // A schedule called like the person still isn't that person.
    expect(names({ sessionId: "schedule:1", label: "ada" })).toEqual(["tracker"]);
    expect(names("anyone")).toEqual(["docs", "tracker"]);
    expect(listed({ sessionId: "laptop", label: "ada" })).toEqual(["docs", "github"]);
    expect(listed({ sessionId: "phone", label: "bob" })).toEqual(["github"]);
  });

  it("gives a server with everyone's own accounts to people, each as themselves", () => {
    const own = {
      ...settings,
      mcpServers: { docs: { ...settings.mcpServers.docs, ownAccounts: true } },
    };
    const people = (starter?: Parameters<typeof resolveAgentTools>[3]) =>
      resolveAgentTools(own, null, undefined, starter).servers.map(({ person }) => person);

    expect(people({ sessionId: "laptop", label: "ada" })).toEqual(["ada"]);
    expect(people({ sessionId: "phone", label: "bob" })).toEqual(["bob"]);
    // Nobody started a schedule's thread, so there is no account to use.
    expect(people({ sessionId: "schedule:1", label: "ada" })).toEqual([]);
    expect(people()).toEqual([]);
    expect(people("anyone")).toEqual([undefined]);
  });

  it("turns off only the agents' own servers, never one T3 gives them", () => {
    const off = { ...settings, disabledAgentMcpServers: ["figma", "docs", "tracker", "figma"] };
    const tools = resolveAgentTools(off, projectId);
    expect(tools.disabledAgentMcpServers).toEqual(["figma"]);
    expect(tools.servers.map((server) => server.name)).toEqual(["docs", "tracker"]);
    // The notice and every project agree: a name T3 defines in a project is never "turned off".
    expect(resolveAgentTools(off, null).disabledAgentMcpServers).toEqual(["figma"]);
    expect(["figma", "docs", "tracker"].filter((name) => isAgentMcpServerOff(off, name))).toEqual([
      "figma",
    ]);
  });
});
