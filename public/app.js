import { icon } from "./icons.js";
import { authScreen, escapeText, api } from "./account.js";
let doctors = [],
  authMode = "login",
  signupRole = "patient",
  lastSnapshot = "",
  generation = 0,
  fetching = false;
function label(code, n) {
  return code + "-" + String(n).padStart(3, "0");
}
function waitMinutes(d, r, ahead = r.waiting.length) {
  const elapsed = r.started
    ? Math.max(0, (Date.now() - new Date(r.started)) / 60000)
    : 0;
  return Math.round(
    (r.serving === null ? 0 : Math.max(1, d.minutes - elapsed)) +
      ahead * d.minutes,
  );
}
const views = {
  patient: "Patient desk",
  reception: "Reception",
  board: "Waiting room",
  insights: "Queue insights",
};
const subtitles = {
  patient: "Find your specialist and follow your visit.",
  reception:
    "Register walk-ins and coordinate calls across consultation rooms.",
  board: "Watch for your token and proceed to the room shown.",
  insights: "Explore queue pressure and activity across registered rooms.",
};
const $ = (id) => document.getElementById(id);
let state,
  query = "",
  sort = "room",
  selected = "",
  busy = false,
  toastTimer;
const allowed = () =>
  state.user.role === "patient"
    ? ["patient", "board"]
    : ["reception", "board", "insights"];
const page = () =>
  allowed().includes(location.hash.slice(1))
    ? location.hash.slice(1)
    : allowed()[0];
const doctor = (code) => doctors.find((d) => d.code === code);
const sum = (fn) => doctors.reduce((n, d) => n + fn(state.rooms[d.code]), 0);
const roomLabel = (code, n) => (n == null ? "—" : label(code, n));
const heading = (name, caption) =>
  `<div class="heading"><div><div class="eyebrow">SMARTQUEUE CLINIC</div><h1>${name}</h1><p>${caption}</p></div></div>`;
function action(type, code, title, n = null, disabled = false) {
  return `<button class="act" data-action="${type}" data-code="${code}" data-number="${n ?? ""}" ${disabled ? "disabled" : ""}>${title}</button>`;
}
function stats() {
  const data = [
    [
      "door",
      "Rooms accepting patients",
      doctors.filter((d) => !state.rooms[d.code].paused).length +
        " / " +
        doctors.length,
    ],
    ["reception", "Patients waiting", sum((r) => r.waiting.length)],
    ["pulse", "Consultations active", sum((r) => Number(r.serving !== null))],
  ];
  return (
    '<div class="stats">' +
    data
      .map(
        ([i, title, n]) =>
          `<div><span class="stat-icon">${icon(i)}</span><span><small>${title}</small><b>${n}</b></span></div>`,
      )
      .join("") +
    "</div>"
  );
}
function ticket() {
  const t = state.ticket;
  const d = t && doctor(t.code),
    r = t && state.rooms[t.code];
  const serving = t && r.serving === t.number,
    held = t && r.held.includes(t.number);
  const ahead = t && r.waiting.indexOf(t.number);
  let status = "Your digital ticket",
    detail = "Choose a consultation room below to receive a token.";
  if (t) {
    status = t.completed
      ? "Visit complete"
      : serving
        ? "It’s your turn"
        : held
          ? "Token on hold"
          : ahead === 0
            ? "You’re next in line"
            : "You’re in the queue";
    detail = t.completed
      ? "Your consultation has finished."
      : serving
        ? "Please proceed to room " + d.room + "."
        : held
          ? "Visit reception to recall your token."
          : ahead +
            " waiting ahead · Estimated wait " +
            waitMinutes(d, r, ahead) +
            " min";
  }
  return `<section class="ticket"><div><div class="eyebrow">${icon("ticket")} PATIENT PASS</div><h2>${status}</h2><p>${detail}</p>${t ? '<button class="secondary" id="print">Print ticket</button>' : ""} ${t && !serving ? action("release", t.code, t.completed ? "Archive ticket" : "Leave queue", t.number) : ""}</div>
   <div class="tear"><small>${t ? "ROOM " + d.room : "TOKEN NUMBER"}</small><strong>${t ? label(t.code, t.number) : "— — —"}</strong><span>${t ? d.name : "Awaiting check-in"}</span><div class="barcode" aria-hidden="true"></div></div></section>`;
}
function directory() {
  const list = doctors.filter((d) =>
    (d.name + " " + d.specialty)
      .toLowerCase()
      .includes(query.toLowerCase().trim()),
  );
  if (sort === "wait")
    list.sort(
      (a, b) =>
        Number(state.rooms[a.code].paused) -
          Number(state.rooms[b.code].paused) ||
        waitMinutes(a, state.rooms[a.code]) -
          waitMinutes(b, state.rooms[b.code]),
    );
  return (
    list
      .map((d) => {
        const r = state.rooms[d.code];
        const initials = d.name
          .split(" ")
          .filter(Boolean)
          .slice(-2)
          .map((s) => s[0])
          .join("");
        return `<article class="doctor"><div class="row"><div class="avatar colorA">${initials}</div><span class="pill ${r.paused ? "muted" : ""}">${r.paused ? "Intake paused" : "Accepting tokens"}</span></div>
    <h3>${d.name}</h3>${d.sample ? '<small class="subtle">Sample room</small>' : ""}<p>${d.specialty} · Room ${d.room}</p><div class="consult"><span>${icon("clock")} ${waitMinutes(d, r)} min est.</span><span>${r.waiting.length} waiting</span></div>
    ${action("join", d.code, "Take token " + icon("arrow"), null, !!state.ticket || r.paused)}</article>`;
      })
      .join("") ||
    '<div class="empty">No matching consultation rooms. Registered doctors appear here after they set up their rooms.</div>'
  );
}
function history() {
  return (
    '<section class="panel activity"><h2>My visit history</h2>' +
    (state.history.length
      ? "<ul>" +
        state.history
          .map(
            (v) =>
              `<li><b>${label(v.code, v.number)}</b><span>${v.status} · ${new Date(v.ended).toLocaleString()}</span></li>`,
          )
          .join("") +
        "</ul>"
      : "<p>Your completed and cancelled visits appear here.</p>") +
    "</section>"
  );
}
function patient() {
  return (
    ticket() +
    (!state.ticket
      ? '<button class="secondary linkpass" id="linkpass">Link a walk-in ticket</button>'
      : "") +
    stats() +
    `<section><div class="sectionhead"><h2>Consultation rooms</h2><span class="subtle">${doctors.length} specialists</span></div><div class="filters"><label class="find">${icon("search")}<input id="search" type="search" aria-label="Search doctors" placeholder="Search by doctor or specialty"></label><select id="sort" aria-label="Sort rooms"><option value="room">Room number</option><option value="wait">Shortest wait</option></select></div><div class="cards" id="cards">${directory()}</div></section>` +
    history()
  );
}
function reception() {
  if (!selected)
    return (
      stats() +
      '<div class="empty"><h2>No consultation rooms yet</h2><p>A doctor creates a room during staff signup. You can then register patients here.</p></div>'
    );
  const d = doctor(selected),
    r = state.rooms[selected];
  const list = (numbers, held) =>
    numbers.length
      ? numbers
          .map(
            (n, i) =>
              `<li><b>${label(d.code, n)}</b><span>${escapeText(r.people[n]?.name || "")} · ${held ? "On hold" : i === 0 ? "Next in line" : "Position " + (i + 1)}</span>${action(held ? "recall" : "hold", d.code, held ? "Recall" : "Hold", n)}</li>`,
          )
          .join("")
      : '<li class="subtle">No tokens here.</li>';
  return (
    stats() +
    `<div class="sectionhead"><h2>Room console</h2><select aria-label="Manage room" id="room">${doctors
      .filter((x) => state.user.role === "reception" || x.mine)
      .map(
        (x) =>
          `<option value="${x.code}" ${x.code === selected ? "selected" : ""}>Room ${x.room} · ${x.specialty}</option>`,
      )
      .join("")}</select></div>
  <div class="console"><div><div class="eyebrow">NOW SERVING · ROOM ${d.room}</div><div class="big-token">${roomLabel(d.code, r.serving)}</div><p>${d.name} · ${d.specialty}</p></div><div class="controls">
  ${action("advance", d.code, r.serving === null ? "Call next" : r.waiting.length ? "Finish & call next" : "Finish consultation", r.serving, r.serving === null && !r.waiting.length)}
  ${state.user.role === "doctor" ? '<button class="act" id="editroom">Edit room details</button>' : ""}
  ${state.user.role === "reception" ? action("walkin", d.code, "Register walk-in", null, r.paused) : ""}${action(r.paused ? "resume" : "pause", d.code, r.paused ? "Reopen intake" : "Pause intake")}</div></div>
  <div class="split"><section class="panel"><h2>Waiting <em>${r.waiting.length}</em></h2><ul>${list(r.waiting, false)}</ul></section><section class="panel"><h2>On hold <em>${r.held.length}</em></h2><ul>${list(r.held, true)}</ul></section></div>`
  );
}
function board() {
  return `<div class="sectionhead"><h2>Room calls</h2><button class="secondary" id="expand">${document.fullscreenElement ? "Exit fullscreen" : "Fullscreen board"}</button></div><div class="displaygrid">${doctors
    .map((d) => {
      const r = state.rooms[d.code];
      return `<article class="boardcard"><div class="row"><span class="eyebrow">ROOM ${d.room}</span>${icon("board")}</div><h2>${d.specialty}</h2><p>${d.name}</p><small>Now serving</small><div class="big-token">${roomLabel(d.code, r.serving)}</div><div class="next"><b>Up next</b><span>${
        r.waiting
          .slice(0, 3)
          .map((n) => label(d.code, n))
          .join(" · ") || "Queue clear"
      }</span></div></article>`;
    })
    .join("")}</div>`;
}
function insights() {
  const peak = Math.max(
    1,
    ...doctors.map((d) => state.rooms[d.code].waiting.length),
  );
  return (
    stats() +
    `<div class="split"><section class="panel"><div class="eyebrow">QUEUE DISTRIBUTION</div><h2>Waiting by room</h2>${doctors.map((d) => `<div class="load"><div class="row"><span>${d.specialty}</span><b>${state.rooms[d.code].waiting.length}</b></div><div class="track"><div style="width:${(100 * state.rooms[d.code].waiting.length) / peak}%"></div></div></div>`).join("")}</section>
  <section class="panel"><div class="eyebrow">CLINIC TOTALS</div><h2>Visit outcomes</h2><div class="outcome"><strong>${sum((r) => r.completed)}</strong> consultations completed</div><div class="outcome"><strong>${sum((r) => r.held.length)}</strong> tokens currently on hold</div></section></div>
  <section class="panel activity"><h2>Recent activity</h2>${
    state.events.length
      ? "<ul>" +
        state.events
          .slice(0, 12)
          .map(
            (e) =>
              `<li><time>${new Date(e.time).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</time><b>${e.message}</b><span>Room ${doctor(e.code).room}${e.token == null ? "" : " · " + label(e.code, e.token)}</span></li>`,
          )
          .join("") +
        "</ul>"
      : "<p>Issue a token or advance a consultation to start the activity log.</p>"
  }</section>`
  );
}
function render() {
  const current = page(),
    focused = document.activeElement;
  const focusKey = focused?.id,
    cursor = focusKey === "search" ? focused.selectionStart : null;
  const actionKey = focused?.dataset.action
    ? ["action", "code", "number"]
        .map((k) => "[data-" + k + '="' + focused.dataset[k] + '"]')
        .join("")
    : null;
  $("crumb").textContent = views[current];
  if (current === "reception" && state.user.role === "doctor")
    $("crumb").textContent = "Doctor console";
  document.title = $("crumb").textContent + " · SmartQueue";
  $("nav").innerHTML = Object.entries(views)
    .filter(([key]) => allowed().includes(key))
    .map(
      ([k, v]) =>
        `<a href="#${k}" ${current === k ? 'aria-current="page"' : ""}>${icon(k)}${k === "reception" && state.user.role === "doctor" ? "Doctor console" : v}</a>`,
    )
    .join("");
  $("main").innerHTML =
    heading(
      current === "reception" && state.user.role === "doctor"
        ? "Doctor console"
        : views[current],
      subtitles[current],
    ) + { patient, reception, board, insights }[current]();
  if ($("search")) {
    $("search").value = query;
    $("sort").value = sort;
  }
  if (focusKey && $(focusKey)) {
    $(focusKey).focus({ preventScroll: true });
    if (cursor !== null) $(focusKey).setSelectionRange(cursor, cursor);
  } else if (actionKey)
    document.querySelector(actionKey)?.focus({ preventScroll: true });
}
function notify(message) {
  $("notice").textContent = message;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $("notice").textContent = "";
  }, 4200);
}
function showAuth() {
  state = null;
  doctors = [];
  lastSnapshot = "";
  $("nav").innerHTML = "";
  $("identity").textContent = "Account access";
  $("crumb").textContent = "Account";
  $("connection").textContent = "Signed out";
  $("logout")?.remove();
  for (const dlg of document.querySelectorAll("dialog[open]")) dlg.close();
  $("main").innerHTML = authScreen(authMode, signupRole);
}
async function refresh(force = false) {
  if (fetching && !force) return;
  const id = ++generation;
  fetching = true;
  try {
    const data = await api();
    if (id !== generation) return;
    const signature = JSON.stringify(data) + Math.floor(Date.now() / 60000);
    $("connection").textContent =
      "Synced " +
      new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    if (signature === lastSnapshot && !force) return;
    lastSnapshot = signature;
    state = data;
    doctors = data.doctors.map((d) => ({
      ...d,
      name: escapeText(d.name),
      specialty: escapeText(d.specialty),
    }));
    const managed = doctors.filter(
      (d) => data.user.role !== "doctor" || d.mine,
    );
    if (!managed.some((d) => d.code === selected))
      selected = managed[0]?.code || "";
    $("identity").textContent = data.user.name + " · " + data.user.role;
    if (!$("logout"))
      $("identity").parentElement.insertAdjacentHTML(
        "afterend",
        '<button id="logout" class="secondary">Sign out</button>',
      );
    render();
  } catch (e) {
    if (id !== generation) return;
    if (e.status === 401) {
      if (state || !$("accountForm")) showAuth();
    } else {
      $("connection").textContent = "Connection interrupted";
      if (!state && !$("accountForm")) showAuth();
      notify(e.message);
    }
  } finally {
    if (id === generation) fetching = false;
  }
}
async function mutate(type, code, number, extra = {}) {
  const result = await api({
    op: "action",
    type,
    code,
    number,
    version: state.rooms[code].version,
    ...extra,
  });
  await refresh(true);
  notify(
    result.message +
      (result.number == null ? "" : " · " + label(code, result.number)),
  );
  return result;
}
document.addEventListener("click", async (e) => {
  if (e.target.closest("#editroom")) {
    const d = doctor(selected),
      f = $("profileForm");
    f.dataset.code = selected;
    f.specialty.value = state.doctors.find(
      (x) => x.code === selected,
    ).specialty;
    f.minutes.value = d.defaultMinutes;
    f.querySelector(".formerror").textContent = "";
    $("profileDialog").showModal();
  }
  if (e.target.closest("#linkpass")) {
    const f = $("claimForm");
    f.reset();
    f.querySelector(".formerror").textContent = "";
    $("claimDialog").showModal();
  }
  if (e.target.closest("[data-close]")) e.target.closest("dialog").close();
  if (e.target.closest("#logout")) {
    try {
      await api({ op: "logout" });
      generation++;
      fetching = false;
      authMode = "login";
      showAuth();
    } catch (err) {
      notify(err.message);
    }
  }
  if (e.target.closest("#switchAuth")) {
    authMode = authMode === "login" ? "signup" : "login";
    showAuth();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.name === "role") {
    signupRole = e.target.value;
    for (const group of document.querySelectorAll("[data-roles]")) {
      const on = group.dataset.roles.split(" ").includes(signupRole);
      group.hidden = !on;
      for (const input of group.querySelectorAll("input")) input.disabled = !on;
    }
  }
});
document.addEventListener("submit", async (e) => {
  if (["profileForm", "claimForm"].includes(e.target.id)) {
    e.preventDefault();
    const f = e.target,
      btn = f.querySelector(".act");
    btn.disabled = true;
    try {
      if (f.id === "claimForm") {
        await api({ op: "claim", claimCode: f.claimCode.value.trim() });
        await refresh(true);
        notify("Walk-in linked to your account.");
      } else
        await mutate("profile", f.dataset.code, null, {
          specialty: f.specialty.value,
          minutes: Number(f.minutes.value),
        });
      f.closest("dialog").close();
    } catch (err) {
      await refresh(true);
      f.querySelector(".formerror").textContent = err.message;
    } finally {
      btn.disabled = false;
    }
    return;
  }
  if (e.target.id !== "accountForm") return;
  e.preventDefault();
  const form = e.target,
    btn = form.querySelector("button[type=submit]");
  btn.disabled = true;
  try {
    await api({ op: authMode, ...Object.fromEntries(new FormData(form)) });
    lastSnapshot = "";
    await refresh(true);
  } catch (err) {
    form.querySelector(".formerror").textContent = err.message;
  } finally {
    btn.disabled = false;
  }
});
$("dismiss").onclick = () => $("walkin").close();
$("walkform").onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target,
    btn = f.querySelector(".act");
  btn.disabled = true;
  try {
    const pass = await mutate("walkin", f.dataset.code, null, {
      patientName: f.patientName.value,
    });
    $("walkin").close();
    $("issuedToken").textContent = label(pass.code, pass.number);
    $("issuedCode").textContent = pass.claimCode;
    $("issued").showModal();
  } catch (err) {
    await refresh(true);
    f.querySelector(".formerror").textContent = err.message;
  } finally {
    btn.disabled = false;
  }
};
$("main").addEventListener("input", (e) => {
  if (e.target.id === "search") {
    query = e.target.value;
    $("cards").innerHTML = directory();
  }
});
$("main").addEventListener("change", (e) => {
  if (e.target.id === "sort") {
    sort = e.target.value;
    $("cards").innerHTML = directory();
  }
  if (e.target.id === "room") {
    selected = e.target.value;
    render();
  }
});
$("main").addEventListener("click", async (e) => {
  if (e.target.closest("#print")) {
    window.print();
    return;
  }
  if (e.target.closest("#expand")) {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await $("main").requestFullscreen();
    } catch {
      notify("Fullscreen is unavailable in this browser.");
    }
    return;
  }
  const btn = e.target.closest("[data-action]");
  if (!btn || busy) return;
  busy = true;
  const { action: type, code, number } = btn.dataset;
  try {
    if (type === "walkin") {
      const f = $("walkform");
      f.reset();
      f.dataset.code = code;
      f.querySelector(".formerror").textContent = "";
      $("walkroom").textContent = "Room " + code;
      $("walkin").showModal();
      return;
    }
    await mutate(type, code, number === "" ? null : Number(number));
  } catch (err) {
    await refresh();
    notify(err.message);
  } finally {
    busy = false;
  }
});
setInterval(() => {
  if (state && !document.hidden && !busy) refresh();
}, 2500);
document.addEventListener("fullscreenchange", () => {
  if (state) render();
});
window.addEventListener("focus", () => {
  if (state) refresh();
});
window.addEventListener("hashchange", () => {
  if (state) render();
  $("main").focus();
  window.scrollTo(0, 0);
});
refresh();
