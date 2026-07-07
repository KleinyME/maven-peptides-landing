const form = document.querySelector("#joinForm");
const statusText = document.querySelector(".form-status");
const legalModal = document.querySelector("#legalModal");
const legalDialog = document.querySelector(".legal-dialog");
const legalForm = document.querySelector("#legalAgreementForm");
const legalAccept = document.querySelector(".legal-accept");
const legalCloseButtons = document.querySelectorAll("[data-legal-close]");
const legalTriggers = document.querySelectorAll("[data-legal-trigger]");
const legalStorageKey = "mavenLegalAgreementAccepted";
const legalAutoDelayMs = 9000;
const legalScrollFloor = 900;
const pageShell = [...document.body.children].filter(
  (child) => child !== legalModal && child.tagName !== "SCRIPT",
);
let legalPromptShown = false;
let legalAutoReady = false;
let legalAcceptedThisSession = false;
let pendingTarget = null;
let pendingJoinSubmit = false;
let lastFocusedElement = null;
let closeTimer;

function hasAcceptedLegal() {
  if (legalAcceptedThisSession) return true;

  try {
    return localStorage.getItem(legalStorageKey) === "true";
  } catch {
    return false;
  }
}

function setAcceptedLegal() {
  legalAcceptedThisSession = true;

  try {
    localStorage.setItem(legalStorageKey, "true");
  } catch {
    // Storage can be unavailable in private or restricted browser contexts.
  }
}

function setPageInert(isInert) {
  pageShell.forEach((element) => {
    if (isInert) {
      element.setAttribute("aria-hidden", "true");
      element.inert = true;
      return;
    }

    element.removeAttribute("aria-hidden");
    element.inert = false;
  });
}

function getFocusableElements() {
  if (!legalModal) return [];

  return [
    ...legalModal.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((element) => element.offsetParent !== null);
}

function submitJoinRequest() {
  statusText.textContent =
    "Request received. We review research-use access before sending member details by email.";
  form.reset();
}

form.addEventListener("submit", (event) => {
  event.preventDefault();

  if (!hasAcceptedLegal()) {
    openLegalModal({ target: "#join", submitAfterAccept: true });
    return;
  }

  submitJoinRequest();
});

function openLegalModal({ target = null, submitAfterAccept = false } = {}) {
  if (!legalModal || hasAcceptedLegal()) return false;

  window.clearTimeout(closeTimer);
  pendingTarget = target;
  pendingJoinSubmit = submitAfterAccept;
  legalPromptShown = true;
  lastFocusedElement =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  legalModal.hidden = false;
  legalModal.setAttribute("aria-hidden", "false");
  setPageInert(true);
  document.body.classList.add("modal-open");

  requestAnimationFrame(() => {
    legalModal.classList.add("is-open");
    legalDialog?.focus({ preventScroll: true });
  });

  return true;
}

function closeLegalModal({ restoreFocus = true } = {}) {
  if (!legalModal) return;

  legalModal.classList.remove("is-open");
  legalModal.setAttribute("aria-hidden", "true");
  setPageInert(false);
  document.body.classList.remove("modal-open");

  closeTimer = window.setTimeout(() => {
    if (!legalModal.classList.contains("is-open")) {
      legalModal.hidden = true;
    }
  }, 220);

  if (restoreFocus && lastFocusedElement) {
    lastFocusedElement.focus({ preventScroll: true });
  }
}

function handleScrollDisclaimer() {
  if (!legalAutoReady || legalPromptShown || hasAcceptedLegal()) return;

  const threshold = Math.max(legalScrollFloor, window.innerHeight * 1.35);
  if (window.scrollY > threshold) openLegalModal();
}

function updateLegalAcceptState() {
  if (!legalForm || !legalAccept) return;
  const requiredChecks = [...legalForm.querySelectorAll('input[type="checkbox"]')];
  legalAccept.disabled = !requiredChecks.every((input) => input.checked);
}

window.setTimeout(() => {
  legalAutoReady = true;
  handleScrollDisclaimer();
}, legalAutoDelayMs);

window.addEventListener("scroll", handleScrollDisclaimer, { passive: true });

legalForm?.addEventListener("change", updateLegalAcceptState);

legalForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (legalAccept.disabled) return;

  setAcceptedLegal();
  closeLegalModal({ restoreFocus: false });

  const target = pendingTarget;
  const shouldSubmit = pendingJoinSubmit;
  pendingTarget = null;
  pendingJoinSubmit = false;

  window.setTimeout(() => {
    if (target) {
      document.querySelector(target)?.scrollIntoView({ block: "start" });
    }

    if (shouldSubmit) {
      submitJoinRequest();
    }
  }, 240);
});

legalCloseButtons.forEach((button) => {
  button.addEventListener("click", () => closeLegalModal());
});

legalTriggers.forEach((trigger) => {
  trigger.addEventListener("click", (event) => {
    if (hasAcceptedLegal()) return;

    event.preventDefault();
    openLegalModal({ target: trigger.getAttribute("href") || "#join" });
  });
});

document.addEventListener("keydown", (event) => {
  if (!legalModal?.classList.contains("is-open")) return;

  if (event.key === "Escape") {
    closeLegalModal();
    return;
  }

  if (event.key !== "Tab") return;

  const focusableElements = getFocusableElements();
  if (focusableElements.length === 0) {
    event.preventDefault();
    legalDialog?.focus({ preventScroll: true });
    return;
  }

  const firstElement = focusableElements[0];
  const lastElement = focusableElements[focusableElements.length - 1];

  if (event.shiftKey && document.activeElement === firstElement) {
    event.preventDefault();
    lastElement.focus();
  }

  if (!event.shiftKey && document.activeElement === lastElement) {
    event.preventDefault();
    firstElement.focus();
  }
});

updateLegalAcceptState();
