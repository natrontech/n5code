import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { APP_LINK_ORIGIN } from "@t3tools/shared/connectAuth";
import { buildNewThreadLink, promptLinkAppPath } from "@t3tools/shared/promptLinks";
import { hostedThreadLink, replaceThreadLinks } from "@t3tools/shared/threadLinks";
import { describe, expect, it } from "vite-plus/test";

import { pastedThreadRefs } from "./CommandPalettePastedThread";

const box = EnvironmentId.make("box");
const laptop = EnvironmentId.make("laptop");
const id = ThreadId.make("662c37ee-9cd8-49d8-8238-4984abfac541");
const link = hostedThreadLink({ environmentId: box, threadId: id }, APP_LINK_ORIGIN);

describe("links that open the app", () => {
  it("open the thread, or the prompt, without a website in between", () => {
    expect(link).toBe(`t3code://threads/box/${id}`);
    expect(promptLinkAppPath(link)).toBe(`/box/${id}`);
    const prompt = buildNewThreadLink({ prompt: "fix it", origin: APP_LINK_ORIGIN });
    expect(prompt).toBe("t3code://new?prompt=fix+it");
    expect(promptLinkAppPath(prompt)).toBe("/new?prompt=fix+it");
  });

  it("are found in a message, up to the end of the sentence", () => {
    expect(replaceThreadLinks(`See ${link}.`, (found) => `<${found.threadId}>`)).toBe(
      `See <${id}>.`,
    );
  });
});

describe("pastedThreadRefs", () => {
  it("reads every kind of thread link", () => {
    const expected = [{ environmentId: box, threadId: id }];
    for (const pasted of [link, ` ${link}\n`, `https://app.t3.codes/threads/box/${id}`]) {
      expect(pastedThreadRefs(pasted, [laptop])).toEqual(expected);
    }
    expect(
      pastedThreadRefs(`http://localhost:3773/box/${id}`, [laptop], ["http://localhost:3773"]),
    ).toEqual(expected);
  });

  it("offers an ID on every machine", () => {
    const expected = [box, laptop].map((environmentId) => ({ environmentId, threadId: id }));
    expect(pastedThreadRefs(id, [box, laptop])).toEqual(expected);
    expect(pastedThreadRefs(`N5-Thread: ${id}`, [box, laptop])).toEqual(expected);
    expect(pastedThreadRefs(`thread:project:${id}:${id}`, [box])).toHaveLength(1);
  });

  it("leaves an ordinary search alone", () => {
    for (const query of ["", "login", "thread:", "https://github.com/a/b", "4984abfac541"]) {
      expect(pastedThreadRefs(query, [box])).toEqual([]);
    }
  });
});
