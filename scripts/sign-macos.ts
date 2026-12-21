import { sign as signApplication, type SignOptions } from "@electron/osx-sign";

export default async function sign(options: SignOptions): Promise<void> {
  // Natron: an ad hoc request ("-") signs with N5's self-signed identity when the release
  // workflow imported it, so the next build satisfies this one's designated requirement.
  const selfSigned =
    options.identity === "-" ? process.env.N5_MAC_SIGN_IDENTITY?.trim() : undefined;
  const keychain = process.env.N5_MAC_SIGN_KEYCHAIN?.trim();
  await signApplication({
    ...options,
    ...(selfSigned ? { identity: selfSigned, ...(keychain ? { keychain } : {}) } : {}),
    batchCodesignCalls: true,
  });
}
