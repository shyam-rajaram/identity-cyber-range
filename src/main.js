import { inject } from '@vercel/analytics';

// Initialize Vercel Web Analytics
inject();

const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const captions = {
  1: [
    "Ready: Sally starts with ordinary domain credentials.",
    "Sally requests a service ticket. The Kerberos exchange itself is legitimate.",
    "The encrypted ticket material moves offline; password guesses no longer touch the KDC.",
    "The service password is recovered. Its privilege carries the chain into ACL persistence."
  ],
  2: [
    "Ready: the compromised service account can write directory permissions.",
    "The attacker changes AdminSDHolder and domain-root ACEs, granting Sally replication rights.",
    "Sally requests directory secrets through DRSUAPI replication. This is DCSync, not an NTDS.dit download.",
    "The ZF-DC1$ machine key feeds Phase 3; the krbtgt material is held for Phase 5."
  ],
  3: [
    "Ready: Phase 2 supplied the ZF-DC1$ machine key.",
    "The attacker forges an Administrator ticket for cifs/ZF-DC1 and signs it with the machine key.",
    "The forged ticket goes directly to CIFS. The KDC is not asked to issue this service ticket.",
    "ZF-DC1 validates the ticket and the SMB read succeeds. Service-side evidence can still exist."
  ],
  4: [
    "Ready: the attacker has permission to create and link Group Policy.",
    "A new GPO is created and linked, establishing the malicious policy in the directory.",
    "The startup instruction is written to SYSVOL, the normal policy file-distribution location.",
    "Domain clients can retrieve the instruction through normal policy processing. Activity evidence records the changes."
  ],
  5: [
    "Ready: Phase 2 supplied the domain’s krbtgt key material.",
    "The attacker forges an Administrator TGT signed with the old krbtgt key.",
    "Unlike a Silver Ticket, the forged TGT is used with the KDC to request a service ticket.",
    "Administrative service access succeeds. ADFR’s double krbtgt reset invalidates tickets based on the old key."
  ]
};

const sequenceStates = new Map();

function updatePlayButton(figure) {
  const state = sequenceStates.get(figure);
  const button = figure.querySelector(".play-sequence");
  const name = figure.querySelector(".sequence-steps").getAttribute("aria-label").replace(" animation steps", "");
  let label = "Play sequence";
  let icon = "▶";
  let action = "Play";
  if (state.playing) {
    label = "Pause sequence";
    icon = "Ⅱ";
    action = "Pause";
  } else if (state.step === 3) {
    label = "Replay sequence";
    action = "Replay";
  } else if (state.step > 0) {
    label = "Resume sequence";
    action = "Resume";
  }
  button.innerHTML = `${label} <span aria-hidden="true">${icon}</span>`;
  button.setAttribute("aria-label", `${action} ${name.toLowerCase()} sequence`);
}

function setSequenceStep(figure, step) {
  const state = sequenceStates.get(figure);
  state.step = Math.max(0, Math.min(3, Number(step)));
  figure.dataset.step = String(state.step);
  const id = figure.dataset.sequence;
  figure.querySelector(".sequence-caption").textContent = captions[id][state.step];
  figure.querySelectorAll("[data-step-button]").forEach((button) => {
    button.setAttribute("aria-pressed", String(Number(button.dataset.stepButton) === state.step));
  });
  updatePlayButton(figure);
}

function stopSequence(figure) {
  const state = sequenceStates.get(figure);
  window.clearTimeout(state.timer);
  state.timer = null;
  state.playing = false;
  figure.classList.remove("is-playing");
  updatePlayButton(figure);
}

function scheduleSequence(figure) {
  const state = sequenceStates.get(figure);
  window.clearTimeout(state.timer);
  state.timer = window.setTimeout(() => {
    if (!state.playing) return;
    if (state.step >= 3) {
      stopSequence(figure);
      return;
    }
    setSequenceStep(figure, state.step + 1);
    if (state.step === 3) {
      stopSequence(figure);
    } else {
      scheduleSequence(figure);
    }
  }, 1350);
}

function playSequence(figure) {
  const state = sequenceStates.get(figure);
  if (state.playing) {
    stopSequence(figure);
    return;
  }
  if (reducedMotion.matches) {
    setSequenceStep(figure, 3);
    return;
  }
  if (state.step === 3) setSequenceStep(figure, 0);
  state.playing = true;
  figure.classList.add("is-playing");
  updatePlayButton(figure);
  scheduleSequence(figure);
}

$$(".sequence").forEach((figure) => {
  sequenceStates.set(figure, { step: 0, timer: null, playing: false });
  setSequenceStep(figure, 0);
  figure.querySelector(".play-sequence").addEventListener("click", () => playSequence(figure));
  const buttons = [...figure.querySelectorAll("[data-step-button]")];
  buttons.forEach((button, index) => {
    button.addEventListener("click", () => {
      stopSequence(figure);
      setSequenceStep(figure, button.dataset.stepButton);
    });
    button.addEventListener("keydown", (event) => {
      let target = null;
      if (event.key === "ArrowRight") target = (index + 1) % buttons.length;
      if (event.key === "ArrowLeft") target = (index - 1 + buttons.length) % buttons.length;
      if (event.key === "Home") target = 0;
      if (event.key === "End") target = buttons.length - 1;
      if (target === null) return;
      event.preventDefault();
      stopSequence(figure);
      setSequenceStep(figure, target);
      buttons[target].focus();
    });
  });
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) $$(".sequence").forEach(stopSequence);
});


let printSteps = [];
window.addEventListener("beforeprint", () => {
  printSteps = $$(".sequence").map((figure) => {
    const step = figure.dataset.step;
    stopSequence(figure);
    setSequenceStep(figure, 3);
    return step;
  });
});
window.addEventListener("afterprint", () => {
  $$(".sequence").forEach((figure, index) => setSequenceStep(figure, printSteps[index] ?? 3));
});
$("#print-brief").addEventListener("click", () => window.print());

const phaseLinks = $$(".chain-nav a");
if ("IntersectionObserver" in window) {
  const visiblePhases = new Map();
  const phaseObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => visiblePhases.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0));
    const current = [...visiblePhases.entries()].sort((a, b) => b[1] - a[1])[0];
    if (!current || current[1] === 0) return;
    phaseLinks.forEach((link) => {
      const active = link.getAttribute("href") === `#${current[0]}`;
      link.classList.toggle("active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }, { rootMargin: "-22% 0px -55% 0px", threshold: [0, 0.05, 0.2, 0.5] });
  $$(".attack-phase").forEach((phase) => phaseObserver.observe(phase));
}

// Theatrical access gate: deliberately not authentication. Any submission
// starts the character sequence; skip, Escape and reduced motion open the UI.
const accessGate = $("#access-gate");
if (accessGate) {
  const gateForm = $("#gate-form");
  const gateInput = $("#gate-password");
  const gateStatus = $("#gate-status");
  const gateRegions = $$(".skip-link, .site-header, #main, .site-footer");
  const gateMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let gateTimer = null;
  let gateFinished = false;

  gateRegions.forEach((region) => { region.inert = true; });
  requestAnimationFrame(() => gateInput.focus());

  function finishGate() {
    if (gateFinished) return;
    gateFinished = true;
    window.clearTimeout(gateTimer);
    accessGate.hidden = true;
    document.body.classList.remove("gate-open");
    gateRegions.forEach((region) => { region.inert = false; });
    const main = $("#main");
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
  }

  gateForm.addEventListener("submit", (event) => {
    event.preventDefault();
    if (gateFinished || accessGate.classList.contains("is-breached")) return;
    accessGate.classList.add("is-breached");
    gateInput.readOnly = true;
    gateForm.querySelector("button[type=submit]").disabled = true;
    gateStatus.textContent = "ACCESS GRANTED / SECURITY HAS LEFT THE BUILDING";

    if (gateMotionQuery.matches) {
      finishGate();
    } else {
      gateTimer = window.setTimeout(finishGate, 7150);
    }
  });

  $("#skip-gate").addEventListener("click", finishGate);
  accessGate.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      finishGate();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = [...accessGate.querySelectorAll("button:not([disabled]), input:not([disabled])")]
      .filter((element) => element.getClientRects().length > 0);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
}
