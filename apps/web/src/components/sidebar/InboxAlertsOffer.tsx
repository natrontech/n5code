import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import * as Schema from "effect/Schema";
import { T, useGT } from "gt-react";
import { BellIcon, XIcon } from "lucide-react";

import { useLocalStorage } from "~/hooks/useLocalStorage";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { updateClientSettings, useClientSettings } from "~/hooks/useSettings";
import { Button } from "../ui/button";
import { toastManager } from "../ui/toast";

/** Natron: alerts start switched off, so the Inbox offers them once, until answered. */
export function InboxAlertsOffer() {
  const gt = useGT();
  const mode = useClientSettings((settings) => settings.notificationMode);
  const [declined, setDeclined] = useLocalStorage(
    "t3code.inboxAlertsDeclined",
    false,
    Schema.Boolean,
  );
  // Browsers on phones have no way to show them from a page.
  const isPhone = useMediaQuery("max-md");
  if (
    mode !== "off" ||
    declined ||
    isPhone ||
    typeof Notification === "undefined" ||
    !window.isSecureContext
  ) {
    return null;
  }

  const turnOn = async () => {
    const permission = await settlePromise(() => Notification.requestPermission());
    if (permission._tag === "Failure" || permission.value !== "granted") {
      toastManager.add({
        type: "warning",
        title: gt`Notifications are blocked`,
        description: gt`Allow them for T3 Code in your browser or system settings, then try again.`,
      });
      return;
    }
    await updateClientSettings({ notificationMode: "notifications" });
    toastManager.add({
      type: "success",
      title: gt`Notifications are on`,
      description: gt`You can change this in Settings > General.`,
    });
  };

  return (
    <div className="flex shrink-0 items-center gap-2 border-t border-border/60 py-2 ps-3 pe-1.5">
      <BellIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-xs text-muted-foreground">
        <T>Get a notification when an agent needs you or is done.</T>
      </p>
      <Button size="xs" variant="outline" onClick={() => void turnOn()}>
        <T>Turn on</T>
      </Button>
      <Button
        size="icon-xs"
        variant="ghost-muted"
        aria-label={gt`Dismiss`}
        onClick={() => setDeclined(true)}
      >
        <XIcon />
      </Button>
    </div>
  );
}
