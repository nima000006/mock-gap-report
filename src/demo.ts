import { http, HttpResponse } from "msw";
import { setupWorker } from "msw/browser";
import { createRecorder, type Report } from "./recorder.ts";

const directory = new URL("./", location.href);
const api = new URL("./__mock-gap-api__/", directory);
const absolute = (part: string) => new URL(part, api).href;
const urls = {
  overview: absolute("overview"),
  students: absolute("students"),
  filters: absolute("student-filters"),
  request: absolute("requests"),
};
const routes = Object.entries(urls).map(([, value]) => {
  const path = new URL(value).pathname;
  return { matches: (pathname: string) => pathname === path, template: "/api/" + path.split("/").at(-1) };
});

const common = [
  http.get(urls.overview, () => HttpResponse.json({ openRequests: 7 })),
  http.get(urls.students, () => HttpResponse.json([{ name: "Sample Student" }])),
  http.post(urls.request, () => HttpResponse.json({ status: "accepted" }, { status: 201 })),
];
const optional = http.get(urls.filters, () => HttpResponse.json({ departments: ["Example Department"] }));
const worker = setupWorker(...common, optional);
const recorder = createRecorder({ origin: api.origin, prefix: api.pathname, routes });
worker.events.on("request:start", event => recorder.observe(event));
worker.events.on("request:unhandled", ({ requestId }) => recorder.mark(requestId, "gap"));
worker.events.on("response:mocked", ({ requestId }) => recorder.mark(requestId, "mocked"));
worker.events.on("response:bypass", ({ requestId }) => recorder.mark(requestId, "bypassed"));

/** Start on localhost or HTTPS. This SW is scoped to the demo directory. */
export async function initialize() {
  await worker.start({
    serviceWorker: { url: new URL("mockServiceWorker.js", directory).href, options: { scope: directory.pathname } },
    // This demonstration passes an unhandled request only to its own synthetic URL,
    // never to an external API.
    onUnhandledRequest: "bypass",
    quiet: true,
  });
}
const scenarios = [
  { title: "Dashboard overview", run: () => fetch(urls.overview) },
  { title: "Student directory", run: () => Promise.all([
      fetch(urls.students + "?q=DEMO_VALUE"),
      fetch(urls.filters),
    ]) },
  { title: "Submit service request", run: () => fetch(urls.request, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: "Synthetic request" }),
    }) },
];

export async function runScenarios(omitFilterMock: boolean): Promise<Report[]> {
  if (omitFilterMock) worker.resetHandlers(...common);
  else worker.resetHandlers(...common, optional);
  const reports: Report[] = [];
  for (const scenario of scenarios) {
    recorder.begin(scenario.title);
    try {
      await scenario.run();
    } finally {
      reports.push(await recorder.finish());
    }
  }
  return reports;
}
