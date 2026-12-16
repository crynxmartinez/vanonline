import { guestToken } from "./online";
import { escapeText } from "./visuals";
import type { Account } from "./ranked-types";
import "./ranked.css";

// This flag only exposes the test interface. All permissions are server-side.
export const rankedEnabled = import.meta.env.VITE_PRIVATE_RANKED === "1";

export async function getAccount(
  op: "account" | "register" | "recover" = "account",
  code?: string,
): Promise<Account | null> {
  if (!rankedEnabled) return null;
  try {
    const response = await fetch("/api/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version: 1, token: guestToken(), op, code }),
      signal: AbortSignal.timeout(10000),
      cache: "no-store",
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.status === "account" ? data : null;
  } catch {
    return null;
  }
}

function dashboard(a: Account) {
  const tier =
    a.placements < a.required
      ? "Provisional"
      : a.rating < 1000
        ? "Bronze"
        : a.rating < 1200
          ? "Silver"
          : a.rating < 1400
            ? "Gold"
            : "Diamond";
  const leaderRows = a.leaders
    .map(
      (entry, i) =>
        `<li class="${entry.alias === a.alias ? "mine" : ""}"><span>${i + 1}</span><span>${escapeText(entry.alias)}</span><strong>${entry.rating}</strong></li>`,
    )
    .join("");
  const recent = a.recent
    .map(
      (r) =>
        `<li>${escapeText(r.reason)} <strong>${r.before_rating} → ${r.after_rating} (${r.delta > 0 ? "+" : ""}${r.delta})</strong></li>`,
    )
    .join("");
  return `<section>
    <div><small>${escapeText(a.alias)}</small><h2>${tier} · ${a.rating}</h2>
    <p>${a.placements}/${a.required} placements · ${a.wins} wins / ${a.losses} losses in online play</p>
    <p>Season ends ${new Date(a.ends).toLocaleString()}</p>
    <div class="matchActions"><button class="matchGo" data-command="play" ${a.ranked ? "" : "disabled"}>${a.ranked ? "Ranked match" : "Queue closed"}</button></div>
    <h3>Recent rating changes</h3><ul>${recent || "<li>Finish your first ranked match.</li>"}</ul></div>
    <div><h3>Season leaders</h3><ol>${leaderRows || "<li>No results yet.</li>"}</ol>
    ${a.rewards ? `<h3>Verified progress · ${a.xp} XP</h3><p>UTC day · ${Math.min(a.daily.matches, 1)}/1 match · ${Math.min(a.daily.calls, 3)}/3 calls · ${Math.min(a.daily.blocks, 1)}/1 block</p>` : ""}</div>
  </section>`;
}

export function openRanked(play: () => void) {
  if (!rankedEnabled) return;
  const dialog = document.createElement("dialog");
  dialog.className = "rankedHub matchFinder";
  dialog.setAttribute("aria-label", "Ranked play");
  dialog.innerHTML = `<header><small>RANKED / PRIVATE TEST</small><button data-command="back">Back</button></header>
    <div data-content></div><p role="status">Connecting…</p>`;
  document.body.append(dialog);
  const content = dialog.querySelector<HTMLElement>("[data-content]")!;
  const message = dialog.querySelector<HTMLElement>("[role=status]")!;
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  const render = (data: Account | null) => {
    if (!dialog.open) return;
    message.textContent = data
      ? ""
      : "Ranked is unavailable. Casual Find Match is still available.";
    if (!data) return;
    if (data.registered) content.innerHTML = dashboard(data);
    else
      content.innerHTML = `<h2>Protect your rating</h2>
      <p>Link this browser to a recoverable account. Keep the code private. Anyone with it can access your account and matches.</p>
      <div class="matchActions"><button class="matchGo" data-command="create">Create account</button>
      <button data-command="existing">Recover account</button></div>`;
  };
  void getAccount().then(render);
  let pending = false;
  dialog.onclick = async (event) => {
    const action = (event.target as Element).closest<HTMLElement>(
      "[data-command]",
    )?.dataset.command;
    if (!action) return;
    if (action === "back") return dialog.close();
    if (pending) return;
    if (action === "play") {
      dialog.close();
      play();
      return;
    }
    if (action === "create" || action === "existing") {
      const create = action === "create";
      content.innerHTML = `<h2>${create ? "Save your recovery code" : "Enter recovery code"}</h2>
        <p>${create ? "Save this code somewhere private. You cannot retrieve it later." : "Use the code from your other browser. Only link trusted devices."}</p>
        <input autocomplete="off" aria-label="Recovery code" spellcheck="false" maxlength="64" ${create ? "readonly" : 'type="password"'}>
        <div class="matchActions"><button class="matchGo" data-command="${create ? "register" : "recover"}">${create ? "I saved the code · Link account" : "Recover"}</button></div>`;
      const field = content.querySelector("input")!;
      if (create)
        field.value = Array.from(
          crypto.getRandomValues(new Uint8Array(32)),
          (v) => v.toString(16).padStart(2, "0"),
        ).join("");
      field.focus();
      field.select();
      return;
    }
    if (action !== "register" && action !== "recover") return;
    const code = content.querySelector("input")!.value.trim().toLowerCase();
    if (!/^[a-f0-9]{64}$/.test(code)) {
      message.textContent = "Enter all 64 characters of your code.";
      return;
    }
    message.textContent = "Linking account…";
    pending = true;
    const data = await getAccount(action, code);
    pending = false;
    if (data) render(data);
    else
      message.textContent =
        "Unable to link this account. Check the code, connection and any open match.";
  };
}
