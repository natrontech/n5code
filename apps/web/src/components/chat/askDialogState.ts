import { createThreadDialog } from "./threadOverlayRetention";

export const askDialog = createThreadDialog("look-request:dialog-thread");
export const openAskDialog = askDialog.open;
