import "./style.css";
import { initialize, runScenarios } from "./demo.ts";
import { outcomeLabel, toMarkdown, type Report } from "./recorder.ts";

const element = <T extends HTMLElement>(id: string) => {
  const match = document.getElementById(id);
  if (!match) throw new Error("Missing UI element: " + id);
  return match as T;
};
const run = element<HTMLButtonElement>("run");
const copy = element<HTMLButtonElement>("copy");
const omit = element<HTMLInputElement>("remove-mock");
const status = element("status");
const copyStatus = element("copy-status");
const results = element("results");
const markdown = element("markdown");

function draw(reports: Report[]) {
  const counts = reports.flatMap(r => r.entries).reduce((summary, row) => {
    summary[row.outcome] += 1;
    return summary;
  }, { mocked: 0, gap: 0, bypassed: 0, unobserved: 0 });
  status.textContent = `${reports.length} scenarios · ${counts.mocked} mocked · ${counts.gap} missing`
    + (counts.bypassed ? ` · ${counts.bypassed} bypassed` : "")
    + (counts.unobserved ? ` · ${counts.unobserved} unobserved` : "");
  status.dataset.kind = counts.gap || counts.bypassed || counts.unobserved ? "warning" : "pass";
  results.replaceChildren(...reports.map(report => {
    const group = document.createElement("section");
    const title = document.createElement("h3");
    title.textContent = report.scenario;
    const list = document.createElement("ul");
    for (const row of report.entries) {
      const item = document.createElement("li");
      const route = document.createElement("code");
      route.textContent = `${row.method} ${row.route}`;
      const badge = document.createElement("span");
      badge.className = "badge";
      badge.dataset.kind = row.outcome;
      badge.textContent = outcomeLabel(row.outcome);
      item.append(route, badge);
      list.append(item);
    }
    group.append(title, list);
    return group;
  }));
  markdown.textContent = toMarkdown(reports);
  copy.disabled = false;
}

run.addEventListener("click", async () => {
  copyStatus.textContent = "";
  run.disabled = true;
  omit.disabled = true;
  copy.disabled = true;
  status.textContent = "Running browser requests…";
  status.removeAttribute("data-kind");
  try {
    draw(await runScenarios(omit.checked));
  } catch {
    status.dataset.kind = "warning";
    status.textContent = "Could not finish the run. Reload the page and try again.";
  } finally {
    run.disabled = false;
    omit.disabled = false;
  }
});
copy.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(markdown.textContent ?? "");
    copyStatus.textContent = "Copied to clipboard.";
  } catch {
    // Includes embedded previews that block clipboard permission.
    getSelection()?.selectAllChildren(markdown);
    copyStatus.textContent = "Report selected. Press Ctrl+C or Command+C to copy.";
  }
});
initialize().then(() => {
  status.textContent = "Ready. Run the scenarios with a mock present or deliberately omitted.";
  run.disabled = false;
}).catch(() => {
  status.dataset.kind = "warning";
  status.textContent = "Could not start the browser mock service. Open the demo directly in an HTTPS or localhost tab.";
});
