import { expect, it } from "vite-plus/test";

import { squarePicture } from "./OwnPicture";

it("keeps the middle square of a wide picture, small enough for the settings", async () => {
  const canvas = new OffscreenCanvas(400, 100);
  const context = canvas.getContext("2d");
  if (context === null) throw new Error("Canvas is unavailable.");
  context.fillStyle = "red";
  context.fillRect(0, 0, 400, 100);
  context.fillStyle = "blue";
  context.fillRect(150, 0, 100, 100);

  const picture = await squarePicture(await canvas.convertToBlob({ type: "image/png" }));

  expect(picture).toMatch(/^data:image\/(?:webp|png);base64,/);
  expect(picture.length).toBeLessThan(40_000);
  const bitmap = await createImageBitmap(await (await fetch(picture)).blob());
  expect([bitmap.width, bitmap.height]).toEqual([96, 96]);
  const copy = new OffscreenCanvas(96, 96).getContext("2d");
  if (copy === null) throw new Error("Canvas is unavailable.");
  copy.drawImage(bitmap, 0, 0);
  for (const x of [3, 92]) {
    const [red = 255, , blue = 0] = copy.getImageData(x, 48, 1, 1).data;
    expect(blue).toBeGreaterThan(200);
    expect(red).toBeLessThan(60);
  }
});
