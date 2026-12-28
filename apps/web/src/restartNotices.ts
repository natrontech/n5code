import type { OrchestrationV2ProjectedTurnItem } from "@t3tools/contracts/orchestrationV2";

type Rows = ReadonlyArray<OrchestrationV2ProjectedTurnItem>;

const RUN = "turn-item:run:";
const NOTICE = ":signal:server-recovery";
const RESUMED = "turn-item:message:message%3Arestart-continuation%3A";

// One result per snapshot, so the timeline still recognises rows it has already drawn.
const shownRows = new WeakMap<Rows, Rows>();

/**
 * Leaves out a restart notice with nothing left to say: the work went on by itself, which has its
 * own line, or the agent's question still waits for its answer or got one.
 */
export function withoutAnsweredRestarts(rows: Rows): Rows {
  const cached = shownRows.get(rows);
  if (cached !== undefined) return cached;
  // The server names the notice and the resumed work after the run that was cut off.
  const notices = rows.filter(
    ({ item }) => item.type === "system_notice" && item.id.endsWith(NOTICE),
  );
  let shown = rows;
  if (notices.length > 0) {
    const ids = new Set<string>();
    const answers = new Map<string, (typeof rows)[number]["item"]["runId"]>();
    for (const { item } of rows) {
      ids.add(item.id);
      if (item.type === "user_message") answers.set(item.messageId, item.runId);
    }
    // An answer in the same run came before the restart, and the work went on until then.
    const askingRunIds = new Set(
      rows.flatMap(({ item }) => {
        if (item.type !== "user_input_request") return [];
        const answeredIn = answers.get(`async-answer:${item.requestId}`) ?? item.runId;
        return item.status === "waiting" || answeredIn !== item.runId ? [item.runId] : [];
      }),
    );
    const answered = new Set(
      notices.filter(
        ({ item }) =>
          askingRunIds.has(item.runId) ||
          ids.has(`${RESUMED}${item.id.slice(RUN.length, -NOTICE.length)}`),
      ),
    );
    if (answered.size > 0) shown = rows.filter((row) => !answered.has(row));
  }
  shownRows.set(rows, shown);
  return shown;
}
