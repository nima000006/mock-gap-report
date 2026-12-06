import test from "node:test";
import assert from "node:assert/strict";
import { createRecorder, hasGaps, toMarkdown } from "../src/recorder.ts";
const setup = () => createRecorder({
  origin: "https://demo.test", prefix: "/api/",
  routes: [{ matches: p => /^\/api\/students\/[^/]+$/.test(p), template: "/api/students/:id" }],
});
test("records route templates and never retains personal request data", async () => {
  const recorder = setup();
  recorder.begin("Directory");
  recorder.observe({ requestId: "secret-id", request: new Request("https://demo.test/api/students/secret-path?q=secret-query", {
    method: "POST", headers: { authorization: "secret-header" }, body: "secret-body",
  }) });
  recorder.observe({ requestId: "secret-other", request: new Request("https://demo.test/api/secret-unknown") });
  recorder.observe({ requestId: "analytics", request: new Request("https://external.test/api/students/resource") });
  recorder.mark("secret-id", "mocked");
  recorder.mark("secret-other", "gap");
  recorder.mark("secret-other", "bypassed");
  const report = await recorder.finish();
  assert.equal(report.entries.length, 2);
  assert.match(toMarkdown([report]), /POST \| \/api\/students\/:id \| Mocked/);
  assert.match(toMarkdown([report]), /\[unmapped route\] \| Missing mock/);
  assert.doesNotMatch(JSON.stringify(report), /secret|analytics/);
  assert.equal(hasGaps([report]), true);
});
test("flags explicit bypass, empty runs, and absent event outcomes", async () => {
  const recorder = setup();
  recorder.begin("Other scenario");
  recorder.observe({ requestId: "one", request: new Request("https://demo.test/api/students/1") });
  recorder.observe({ requestId: "two", request: new Request("https://demo.test/api/students/2") });
  recorder.mark("one", "bypassed");
  const report = await recorder.finish(0);
  assert.deepEqual(report.entries.map(e => e.outcome), ["bypassed", "unobserved"]);
  assert.equal(hasGaps([report]), true);
  assert.equal(hasGaps([]), true);
  assert.equal(hasGaps([{ scenario: "Missing", entries: [] }]), true);
  assert.equal(hasGaps([{ scenario: "Pass", entries: [{ method: "GET", route: "/api/foo", outcome: "mocked" }] }]), false);
});
test("waits for async outcomes and isolates scenarios", async () => {
  const recorder = setup();
  recorder.begin("First");
  recorder.observe({ requestId: "one", request: new Request("https://demo.test/api/students/1") });
  setTimeout(() => recorder.mark("one", "mocked"), 5);
  assert.equal((await recorder.finish()).entries[0]?.outcome, "mocked");
  recorder.begin("Second");
  recorder.mark("one", "gap");
  assert.deepEqual((await recorder.finish()).entries, []);
});
