import { Atom } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";

const machines = vi.hoisted(() => ({ list: [] as ReadonlyArray<unknown> }));

vi.mock(import("~/state/environments"), async (original) => ({
  ...(await original()),
  useEnvironments: (() => ({ environments: machines.list })) as never,
}));
vi.mock(import("~/state/server"), async (original) => {
  const actual = await original();
  const noConfig = Atom.make(null);
  return {
    ...actual,
    serverEnvironment: {
      ...actual.serverEnvironment,
      configValueAtom: (() => noConfig) as never,
    },
    // The machine's id says whether its agent is signed in.
    environmentProvidersIgnoringCheckedAtAtom: Atom.family((id: string) =>
      Atom.make([
        {
          instanceId: "claudeAgent",
          driver: "claudeAgent",
          enabled: true,
          installed: true,
          status: "ready",
          auth: { status: id.endsWith("ready") ? "authenticated" : "unauthenticated" },
        },
      ]),
    ) as never,
  };
});

import { useReadyBox } from "./WelcomeBoxSection";

const machine = (id: string, tag: string, phase = "connected") => ({
  environmentId: id,
  label: id,
  entry: { target: { _tag: tag } },
  connection: { phase },
});

function ReadyBox() {
  return <p>{useReadyBox() ?? "none"}</p>;
}

it("counts a connected box with a signed-in agent, never this computer", async () => {
  machines.list = [
    machine("laptop-ready", "PrimaryConnectionTarget"),
    machine("offline-ready", "SshConnectionTarget", "offline"),
    machine("signed-out", "SshConnectionTarget"),
  ];
  await using screen = await render(<ReadyBox />);
  await expect.element(screen.getByText("none")).toBeInTheDocument();

  machines.list = [...machines.list, machine("box-ready", "SshConnectionTarget")];
  await screen.rerender(<ReadyBox key="again" />);
  await expect.element(screen.getByText("box-ready")).toBeInTheDocument();
});
