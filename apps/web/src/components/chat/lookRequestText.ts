import type { ThreadLookRequest } from "@t3tools/contracts/orchestrationV2";
import type { useGT } from "gt-react";

type Request = Pick<ThreadLookRequest, "by" | "note">;

/** Natron: who wants this person to look. A device without a name leaves out who. */
export const askedTitle = (gt: ReturnType<typeof useGT>, { by, note }: Request) =>
  by === ""
    ? gt`You were asked to look`
    : note === undefined
      ? gt`${{ name: by }} asks you to look`
      : gt`${{ name: by }} wrote to you`;

/** The same in one line, with the message. */
export const askedLine = (gt: ReturnType<typeof useGT>, request: Request) =>
  request.note === undefined
    ? askedTitle(gt, request)
    : `${request.by || askedTitle(gt, request)}: ${request.note}`;
