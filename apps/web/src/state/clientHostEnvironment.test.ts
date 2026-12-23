import { EnvironmentId } from "@t3tools/contracts";
import { Atom, AtomRegistry } from "effect/reactivity";
import { afterEach, expect, it, vi } from "vite-plus/test";

vi.mock("./n5", () => ({
  sharedAtom: Atom.family((id: string) => Atom.make(id === "box")),
}));
vi.mock("./presentation", () => {
  const onLocalhost = Atom.make({
    entry: { target: { _tag: "PrimaryConnectionTarget", httpBaseUrl: "http://localhost:3773" } },
  });
  return { environmentPresentations: { presentationAtom: () => onLocalhost } };
});
vi.mock("./primaryEnvironment", () => ({ hostEnvironmentIdAtom: Atom.make(null) }));

import { clientHostEnvironmentAtom } from "./clientHostEnvironment";

afterEach(() => vi.unstubAllGlobals());

it("a shared box on localhost is a tunnel, not this computer", () => {
  vi.stubGlobal("window", {});
  const registry = AtomRegistry.make();
  expect(registry.get(clientHostEnvironmentAtom(EnvironmentId.make("laptop")))).toBe(true);
  expect(registry.get(clientHostEnvironmentAtom(EnvironmentId.make("box")))).toBe(false);
  registry.dispose();
});
