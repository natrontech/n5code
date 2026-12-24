/**
 * Natron: how a host writes this number. GitLab counts merge requests and issues apart, so there
 * `!12` is the merge request and `#12` an issue. `where` is the address, or just the host.
 */
export const pullRequestNumber = (number: number, where?: string | null): string =>
  `${/^(?:https?:\/\/)?gitlab\.|\/merge_requests\//iu.test(where ?? "") ? "!" : "#"}${number}`;
