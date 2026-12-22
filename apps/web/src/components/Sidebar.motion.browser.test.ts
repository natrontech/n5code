import { describe, expect, it } from "vite-plus/test";
import { render } from "../../test/render";
import { createSidebarListMotion } from "./Sidebar.motion";

describe("sidebar list motion", () => {
  // regression: #52953 a short list absorbed the release padding and kept it, lifting the shelves
  it("drops release padding a short list's free space absorbs", async () => {
    await using screen = await render(null);
    const viewport = document.createElement("div");
    viewport.dataset.slot = "scroll-area-viewport";
    viewport.style.cssText = "display: flex; flex-direction: column; height: 300px; overflow: auto";
    const list = document.createElement("ul");
    list.style.cssText = "position: relative; flex: 1; margin: 0";
    for (let index = 0; index < 3; index++) {
      const row = document.createElement("li");
      row.style.height = "40px";
      list.append(row);
    }
    const dragSpacer = document.createElement("li");
    dragSpacer.style.cssText = "position: absolute; inset-inline: 0; bottom: -120px; height: 1px";
    list.append(dragSpacer);
    viewport.append(list);
    screen.container.append(viewport);
    const motion = createSidebarListMotion(list);
    motion.update(false);

    viewport.scrollTop = 100;
    motion.release(0);
    dragSpacer.remove();
    motion.update(false);

    expect(list.style.paddingBottom).toBe("");
    expect(viewport.scrollTop).toBe(0);
    motion.dispose();
  });

  it("fades a row that overtakes others and slides the ones it passes", async () => {
    await using screen = await render(null);
    const list = document.createElement("ul");
    list.style.cssText = "position: relative; margin: 0";
    const rows = [0, 1, 2, 3].map((index) => {
      const row = document.createElement("li");
      row.style.height = "40px";
      row.textContent = `Row ${index}`;
      list.append(row);
      return row;
    });
    screen.container.append(list);
    const motion = createSidebarListMotion(list);
    motion.update(true);

    list.prepend(rows[3]!);
    motion.update(true);

    const moved = (row: HTMLElement) =>
      row.getAnimations().flatMap((animation) => {
        const effect = animation.effect;
        return effect instanceof KeyframeEffect ? Object.keys(effect.getKeyframes()[0]!) : [];
      });
    expect(moved(rows[3]!)).toContain("opacity");
    expect(moved(rows[0]!)).toContain("transform");
    expect(moved(rows[0]!)).not.toContain("opacity");
    motion.dispose();
  });
});
