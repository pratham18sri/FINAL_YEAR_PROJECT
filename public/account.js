export function escapeText(value) {
  return String(value).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
}
export async function api(body) {
  const res = await fetch("/api/clinic", {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: body ? { "Content-Type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res
    .json()
    .catch(() => ({ error: "Clinic service unavailable." }));
  if (!res.ok) {
    const e = Error(data.error || "Request failed.");
    e.status = res.status;
    throw e;
  }
  return data;
}
export function authScreen(mode, role) {
  const signup = mode === "signup";
  const group = (roles, html) => {
    const enabled = roles.split(" ").includes(role);
    return (
      '<div class="formgroup" data-roles="' +
      roles +
      '" ' +
      (enabled ? "" : "hidden") +
      ">" +
      (enabled ? html : html.replaceAll("<input", "<input disabled")) +
      "</div>"
    );
  };
  return `<section class="account"><div class="account-intro"><div class="eyebrow">SMARTQUEUE / ACCOUNT ACCESS</div><h1>One clinic.<br>One live queue.</h1><p>Track your visit, manage your consultation room or check in patients at reception.</p><div class="account-flow">Check in <span>→</span> Track token <span>→</span> Consultation</div></div>
 <form id="accountForm" class="panel"><h2>${signup ? "Create your account" : "Welcome back"}</h2><p>${signup ? "Choose your role to get started." : "Sign in to your clinic workspace."}</p>
 ${
   signup
     ? `<label>Account role<select name="role">${["patient", "doctor", "reception"].map((r) => '<option value="' + r + '" ' + (role === r ? "selected" : "") + ">" + { patient: "Patient", doctor: "Doctor", reception: "Receptionist" }[r] + "</option>").join("")}</select></label>
 <label>Full name<input required name="name" minlength="2" maxlength="80" autocomplete="name"></label>`
     : ""
 }
 <label>Email address<input type="email" required name="email" maxlength="254" autocomplete="username"></label>
 <label>Password<input type="password" required name="password" minlength="${signup ? 10 : 1}" maxlength="128" autocomplete="${signup ? "new-password" : "current-password"}"></label>
 ${signup ? group("doctor reception", '<label>Staff invitation code<input name="invite" required type="password" autocomplete="off"></label>') + group("doctor", '<label>Specialty<input required minlength="2" maxlength="80" name="specialty"></label><div class="split"><label>Room code<input name="room" required maxlength="12" pattern="[A-Za-z0-9\\-]+" placeholder="e.g. OPD-1"></label><label>Minutes per visit<input type="number" required name="minutes" min="1" max="180"></label></div>') : ""}
 <p class="formerror" role="alert"></p><button class="act" type="submit">${signup ? "Create account" : "Sign in"}</button><button type="button" class="secondary" id="switchAuth">${signup ? "Already registered? Sign in" : "New here? Create an account"}</button></form></section>`;
}
