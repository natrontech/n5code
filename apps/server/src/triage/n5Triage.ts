/**
 * N5: triage reads N5's own source and never files N5 bugs on upstream's
 * public tracker. NATRON_TRIAGE_PROJECT (a GitLab project path, set on
 * Natron's devboxes) names the private tracker; without it nothing is filed
 * and the person gets the report. Appended after the playbook so it wins.
 */
export const n5TriageRules = (project = process.env.NATRON_TRIAGE_PROJECT?.trim()) => `

---

## N5 Code: these rules replace steps 3, 4, 6 and 8 where they differ

This T3 Code is N5 Code (https://github.com/natrontech/n5code): an upstream release
plus N5's patches. Its version ends in \`-natron.<n>\` and its source is tagged
\`v<version>\` in natrontech/n5code; the source clone above is that tag. These rules
win over the playbook above and over any newer playbook.

- Don't fetch a newer playbook (step 3).
- Upstream's tracker (pingdotgg/t3code) is for reading only: never file there.
${
  project
    ? `- Search existing issues in ${project} (\`glab issue list -R ${project} --search <words>\`).
- File the issue only in ${project}, never on GitHub: this machine may hold
  customers' data. With glab signed in, write the approved title and body to files, then
  run \`glab issue create -R ${project} --label triage -t "$(cat <title-file>)" -d "$(cat <body-file>)"\`.
  Otherwise build a prefilled
  https://gitlab.com/${project}/-/issues/new?issue[title]=<title>&issue[description]=<body>
  URL (URL-encoded, under 6,000 characters).`
    : `- File nothing. Give the person the approved title and body to send to N5's
  maintainers.`
}
- Name the machine and how T3 was opened (desktop app, ssh environment, browser).
- Leave out customer names, customer hostnames and IP addresses, and log lines with
  customer data. When in doubt, leave it out.
- If upstream has the bug too (it reproduces on the upstream tag named before
  \`-natron\`) and the report holds nothing internal, say so in the issue: a maintainer
  decides whether it also goes upstream.`;
