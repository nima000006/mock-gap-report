export type Outcome = "mocked" | "gap" | "bypassed" | "unobserved";
export interface Route {
  /** App-owned template only, e.g. /api/orders/:id. */
  template: string;
  matches(pathname: string): boolean;
}
interface Entry { method: string; route: string; outcome: Outcome }
export interface Report { scenario: string; entries: readonly Entry[] }

export function createRecorder(config: { origin: string; prefix: string; routes: readonly Route[] }) {
  type Event = { requestId: string; request: Pick<Request, "method" | "url"> };
  let active: { name: string; entries: Map<string, Entry> } | undefined;
  const methods = new Set(["GET", "HEAD", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"]);
  return {
    begin(name: string) {
      if (active) throw new Error("Finish the previous scenario before starting another.");
      active = { name, entries: new Map() };
    },
    observe({ requestId, request }: Event) {
      if (!active) return;
      const url = new URL(request.url);
      if (url.origin !== config.origin || !url.pathname.startsWith(config.prefix)) return;
      const route = config.routes.find((rule) => rule.matches(url.pathname));
      active.entries.set(requestId, {
        method: methods.has(request.method) ? request.method : "OTHER",
        route: route?.template ?? "[unmapped route]",
        outcome: "unobserved",
      });
    },
    mark(requestId: string, outcome: Exclude<Outcome, "unobserved">) {
      const row = active?.entries.get(requestId);
      // An unhandled request can also emit bypass when a response arrives.
      // Keep the stronger signal. The explicit bypass is distinct from a missing handler.
      if (row && (row.outcome === "unobserved" || outcome === "gap")) row.outcome = outcome;
    },
    async finish(timeoutMs = 1000): Promise<Report> {
      if (!active) throw new Error("No active scenario.");
      const session = active;
      const deadline = Date.now() + timeoutMs;
      // Let the worker's final lifecycle message arrive after fetch() completes.
      while ([...session.entries.values()].some(e => e.outcome === "unobserved") && Date.now() < deadline) {
        await new Promise(resolve => setTimeout(resolve, 10));
      }
      active = undefined;
      return { scenario: session.name, entries: [...session.entries.values()].map(row => ({ ...row })) };
    },
  };
}

const labels: Record<Outcome, string> = {
  mocked: "Mocked", gap: "Missing mock", bypassed: "Bypassed", unobserved: "No outcome observed",
};
export const outcomeLabel = (outcome: Outcome) => labels[outcome];
const escape = (value: string) => value.replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/[\x60\\|<>]/g, character => {
  const html: Record<string, string> = {"|":"&#124;","<":"&lt;",">":"&gt;","`":"&#96;","\\":"&#92;"};
  return html[character];
});
export function toMarkdown(reports: readonly Report[]) {
  return [
    "# Mock Gap Report",
    "",
    "Only allowlisted route templates are shown. Headers, query strings, and bodies are not recorded.",
    "",
    ...reports.flatMap(({ scenario, entries }) => [
      `## ${escape(scenario)}`, "",
      "| Method | Route | Outcome |", "| --- | --- | --- |",
      ...(entries.length ? entries.map(row =>
        `| ${row.method} | ${escape(row.route)} | ${labels[row.outcome]} |`) : ["| — | — | No API calls observed |"]),
      "",
    ]),
  ].join("\n");
}
export function hasGaps(reports: readonly Report[]) {
  return reports.length === 0 || reports.some(r => !r.entries.length || r.entries.some(row => row.outcome !== "mocked"));
}
