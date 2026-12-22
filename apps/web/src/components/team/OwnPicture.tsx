import { T, useGT } from "gt-react";
import { type ChangeEvent, useRef } from "react";

import { Button } from "~/components/ui/button";
import { toastManager } from "~/components/ui/toast";
import { useOwnNames, usePersonPicture } from "~/state/n5";
import { serverEnvironment } from "~/state/server";
import { useAtomCommand } from "~/state/use-atom-command";

const PICTURE_SIZE = 96;

/** The middle square of an image, small enough to travel with a box's settings. */
export async function squarePicture(file: Blob): Promise<string> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = PICTURE_SIZE;
    canvas.height = PICTURE_SIZE;
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("Canvas is unavailable.");
    context.imageSmoothingQuality = "high";
    context.drawImage(
      bitmap,
      (bitmap.width - side) / 2,
      (bitmap.height - side) / 2,
      side,
      side,
      0,
      0,
      PICTURE_SIZE,
      PICTURE_SIZE,
    );
    return canvas.toDataURL("image/webp", 0.85);
  } finally {
    bitmap.close();
  }
}

/** Natron: lets a person choose the picture others see on every box that knows them by `name`. */
export function OwnPicture({ name }: { readonly name: string }) {
  const gt = useGT();
  const input = useRef<HTMLInputElement>(null);
  const boxes = useOwnNames().filter((own) => own.name === name);
  const picture = usePersonPicture(name);
  const save = useAtomCommand(serverEnvironment.updateSettings, { reportFailure: false });
  if (boxes.length === 0) return null;

  // ponytail: written to the boxes connected right now; one added later needs the picture again.
  const saveEverywhere = async (next: string | null) => {
    const results = await Promise.all(
      boxes.map(({ environmentId }) =>
        save({ environmentId, input: { patch: { peoplePictures: { [name]: next } } } }),
      ),
    );
    if (results.some((result) => result._tag === "Failure")) {
      toastManager.add({ type: "error", title: gt`Couldn't save the picture on every box` });
    }
  };
  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file === undefined) return;
    const next = await squarePicture(file).catch(() => null);
    if (next === null) {
      toastManager.add({
        type: "error",
        title: gt`Can't read this picture`,
        description: gt`Choose a PNG, JPEG or WebP image.`,
      });
      return;
    }
    await saveEverywhere(next);
  };

  return (
    <span className="flex shrink-0 items-center gap-1">
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label={gt`Your picture`}
        className="hidden"
        onChange={(event) => void choose(event)}
      />
      <Button size="xs" variant="ghost-muted" onClick={() => input.current?.click()}>
        {picture === undefined ? <T>Add picture</T> : <T>Change picture</T>}
      </Button>
      {picture === undefined ? null : (
        <Button size="xs" variant="ghost-muted" onClick={() => void saveEverywhere(null)}>
          <T>Remove</T>
        </Button>
      )}
    </span>
  );
}
