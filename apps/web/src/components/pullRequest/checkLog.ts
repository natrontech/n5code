import { normalizeTerminalOutput } from "@t3tools/shared/terminalOutput";

const TIMESTAMP = /^\uFEFF?\d{4}-\d\d-\d\dT[\d:.]+Z (?:\d\d[OE][ +])?/gm;

/** A CI log as a person reads it: without the host's timestamps and fold markers, errors in red. */
export function readableCheckLog(log: string): string {
  return normalizeTerminalOutput(
    log
      .replace(TIMESTAMP, "")
      .replace(/^##\[(?:endgroup|(?:start|end)-action [^\]]*)\]\r?\n?/gm, "")
      .replace(/^##\[error\](.*)$/gm, "\u001b[31m$1\u001b[0m")
      .replace(/^##\[warning\](.*)$/gm, "\u001b[33m$1\u001b[0m")
      .replace(/^(?:##\[(?:group|command|section|debug|notice)\]|\[command\])/gm, ""),
  ).text;
}
