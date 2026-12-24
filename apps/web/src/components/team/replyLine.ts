/**
 * An agent's reply as one plain line for a list.
 * ponytail: strips the marks replies commonly open with, no full Markdown parse.
 */
export function replyLine(markdown: string): string {
  return markdown
    .replace(/```[^\n]*\n?/g, " ")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*(?:#{1,6}|>|[-*+]|\d+\.)\s+/gm, "")
    .replace(/\*\*|__|`/g, "")
    .replace(/(?<![\w*])\*(\S(?:[^*]*\S)?)\*(?![\w*])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
