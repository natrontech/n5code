import { describe, expect, it } from "vite-plus/test";

import { firstChanges, groupChanges, readNotes } from "./changes";

describe("groupChanges", () => {
  it("puts several releases under one New and one Fixed, titles without their period", () => {
    const groups = groupChanges([
      {
        items: ["**Cut off no more.** The title fits.", "**Two.** Text."],
        sections: [{ title: "Fixed", start: 0 }],
      },
      {
        items: ["**Ask a colleague.** They find it.", "**Three.** Text."],
        sections: [
          { title: "New", start: 0 },
          { title: "Fixed", start: 1 },
        ],
      },
      { items: ["**Voice notes.** Record."], sections: [{ title: "From T3 Code 1.2", start: 0 }] },
    ]);

    expect(
      groups.map(({ heading, changes }) => [heading, changes.map(({ title }) => title)]),
    ).toEqual([
      ["New", ["Ask a colleague"]],
      ["Fixed", ["Cut off no more", "Two", "Three"]],
      ["From T3 Code 1.2", ["Voice notes"]],
    ]);
    expect(groups[0]?.changes[0]?.text).toBe("They find it.");
  });

  it("shows an entry without a title or heading as it is", () => {
    expect(groupChanges([{ items: ["Plain text."] }])).toEqual([
      { heading: "", changes: [{ title: "Plain text.", text: "" }] },
    ]);
  });
});

it("reads a release's own entries and leaves GitHub's list of pull requests out", () => {
  const body =
    "### Fixed\r\n\r\n- **One.** Text.\r\n\r\n- **Two.** Text.\r\n\r\n<details>\r\n- raw";
  expect(readNotes(body)).toEqual({
    items: ["**One.** Text.", "**Two.** Text."],
    sections: [{ title: "Fixed", start: 0 }],
  });
});

describe("firstChanges", () => {
  it("stops at the limit and leaves out groups that have none left", () => {
    const changes = (...titles: ReadonlyArray<string>) =>
      titles.map((title) => ({ title, text: "" }));
    const groups = [
      { heading: "New", changes: changes("a", "b") },
      { heading: "Fixed", changes: changes("c", "d") },
    ];
    expect(firstChanges(groups, 3)).toEqual([
      { heading: "New", changes: changes("a", "b") },
      { heading: "Fixed", changes: changes("c") },
    ]);
    expect(firstChanges(groups, 2)).toEqual([groups[0]]);
  });
});
