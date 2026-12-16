import { guestToken } from "./online";
import { reportCategories, reportLimit, type ReportCategory } from "./report-types";
import "./report.css";

const topics: Record<ReportCategory, [string, string]> = {
  bug: ["Bug report", "What did you do, what happened, and what did you expect?"],
  feature: ["Feature request", "What would you like to do in VanOnline? How would it help you?"],
  combo: ["Overpowered combo", "Name the cards, describe the play order and explain why it feels too strong."],
  ruling: ["Card or skill issue", "Which card or skill behaved differently from its text? Include the turn or phase."],
  online: ["Online match issue", "What happened during matchmaking, a turn or reconnection?"],
  other: ["Other feedback", "What would you like us to know?"],
};

export function openReport(source: "menu" | "match") {
  const dialog = document.createElement("dialog");
  dialog.className = "reportDialog";
  dialog.setAttribute("aria-labelledby", "reportTitle");
  dialog.innerHTML = `
    <form>
      <h2 id="reportTitle">Report &amp; feedback</h2>
      <label>Category
        <select name="category">${reportCategories.map(id =>
          `<option value="${id}">${topics[id][0]}</option>`).join("")}</select>
      </label>
      <label for="reportDetails">Details <output id="reportCount"></output></label>
      <textarea id="reportDetails" required maxlength="${reportLimit}" aria-describedby="reportPrivacy"></textarea>
      <p id="reportPrivacy">Leave out personal information. ${source === "match" ? "Online match clocks keep running." : "An internet connection is required."}</p>
      <p role="status"></p>
      <div class="reportActions"><button class="key" type="button">Cancel</button>
        <button class="key cta" type="submit">Send report</button></div>
    </form>`;
  const form = dialog.querySelector("form")!;
  const category = form.querySelector("select")!;
  const details = form.querySelector("textarea")!;
  const count = form.querySelector("output")!;
  const status = form.querySelector<HTMLElement>('[role="status"]')!;
  const cancel = form.querySelector<HTMLButtonElement>('[type="button"]')!;
  const send = form.querySelector<HTMLButtonElement>('[type="submit"]')!;
  let attempt: { category: string; details: string; requestId: string } | undefined;

  function update() {
    details.placeholder = topics[category.value as ReportCategory][1];
    count.value = details.value.length + " / " + reportLimit;
    send.disabled = !details.value.trim();
    status.textContent = "";
  }
  category.onchange = details.oninput = update;
  update();
  cancel.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  // Keep Escape and typing inside the dialog, even if an online match ends behind it.
  dialog.onkeydown = (event) => event.stopPropagation();
  dialog.oncancel = (event) => {
    if (cancel.disabled) event.preventDefault();
  };
  form.onsubmit = async (event) => {
    event.preventDefault();
    const text = details.value.trim();
    if (!text || send.disabled) return;
    send.disabled = cancel.disabled = category.disabled = details.disabled = true;
    status.textContent = "Sending…";
    try {
      if (attempt?.category !== category.value || attempt.details !== text) {
        attempt = { category: category.value, details: text, requestId: crypto.randomUUID() };
      }
      const response = await fetch("/api/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: 1, op: "report", token: guestToken(), source, ...attempt }),
        signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw Error("Report unavailable");
      const result = await response.json();
      if (result.status === "reported") {
        form.replaceChildren(form.querySelector("h2")!, status, cancel);
        status.textContent = "Report saved. Thanks for helping improve VanOnline!";
        cancel.disabled = false;
        cancel.textContent = "Done";
        cancel.focus();
        return;
      }
      if (result.status === "report-limit")
        status.textContent = "Five reports sent in ten minutes. Please try again later.";
      else if (result.status === "invalid-report")
        status.textContent = "Check the details and try again.";
      else throw Error("Report not confirmed");
    } catch {
      status.textContent = "Couldn’t confirm delivery. Check your connection and try again.";
    }
    send.disabled = cancel.disabled = category.disabled = details.disabled = false;
    send.focus();
  };
  document.body.append(dialog);
  dialog.showModal();
}
