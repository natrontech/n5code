interface HostAccount {
  readonly provider: string;
  readonly host: string;
  readonly accountId: string;
}

/**
 * Natron: which account a routed request must run as on another machine, or null to skip it.
 * Upstream only accepts the source's own account there. A box shares one login between its people,
 * so the person's own device, which they allowed, answers with theirs instead.
 */
export function pullRequestRoutedAccount(input: {
  readonly source: HostAccount;
  readonly alternate: HostAccount | null;
  /** The source is a remote machine and the alternate is the device in the person's hands. */
  readonly ownDevice: boolean;
  /** A read, or a write to what this machine already showed: its login can see the repository. */
  readonly seen: boolean;
}): string | null {
  const { source, alternate } = input;
  if (
    alternate === null ||
    alternate.provider !== source.provider ||
    alternate.host.toLowerCase() !== source.host.toLowerCase()
  ) {
    return null;
  }
  return alternate.accountId === source.accountId || (input.ownDevice && input.seen)
    ? alternate.accountId
    : null;
}
