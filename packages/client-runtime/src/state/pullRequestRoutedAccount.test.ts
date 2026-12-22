import { expect, it } from "vite-plus/test";

import { pullRequestRoutedAccount } from "./pullRequestRoutedAccount.ts";

const box = { provider: "github", host: "github.com", accountId: "agent" };
const own = { ...box, host: "GitHub.com", accountId: "person" };
const route = (input: Partial<Parameters<typeof pullRequestRoutedAccount>[0]>) =>
  pullRequestRoutedAccount({ source: box, alternate: own, ownDevice: true, seen: true, ...input });

it("reviews a shared box's pull request as the person on their own device", () => {
  expect(route({})).toBe("person");
});

it("keeps to the box's account elsewhere", () => {
  expect(route({ ownDevice: false })).toBeNull();
  expect(route({ ownDevice: false, alternate: box })).toBe("agent");
  // This login never showed the pull request, so it may not see the repository.
  expect(route({ seen: false })).toBeNull();
  expect(route({ alternate: null })).toBeNull();
  expect(route({ alternate: { ...own, host: "github.example.com" } })).toBeNull();
  expect(route({ alternate: { ...own, provider: "gitlab" } })).toBeNull();
});
