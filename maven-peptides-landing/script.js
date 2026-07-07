const form = document.querySelector("#joinForm");
const statusText = document.querySelector(".form-status");
const legalModal = document.querySelector("#legalModal");
const legalForm = document.querySelector("#legalAgreementForm");
const legalAccept = document.querySelector(".legal-accept");
const legalCloseButtons = document.querySelectorAll("[data-legal-close]");
const legalStorageKey = "mavenLegalAgreementAccepted";
let legalPromptShown = false;

form.addEventListener("submit", (event) => {
  event.preventDefault();
  statusText.textContent = "Request received. Member access details will be sent by email.";
  form.reset();
});

function openLegalModal() {
  if (!legalModal || localStorage.getItem(legalStorageKey) === "true") return;
  legalPromptShown = true;
  legalModal.classList.add("is-open");
  legalModal.setAttribute("aria-hidden", "false");
  document.body.classList.add("modal-open");
}

function closeLegalModal() {
  if (!legalModal) return;
  legalModal.classList.remove("is-open");
  legalModal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("modal-open");
}

function handleScrollDisclaimer() {
  if (legalPromptShown || localStorage.getItem(legalStorageKey) === "true") return;
  if (window.scrollY > 180) openLegalModal();
}

function updateLegalAcceptState() {
  if (!legalForm || !legalAccept) return;
  const requiredChecks = [...legalForm.querySelectorAll('input[type="checkbox"]')];
  legalAccept.disabled = !requiredChecks.every((input) => input.checked);
}

window.addEventListener("scroll", handleScrollDisclaimer, { passive: true });

legalForm?.addEventListener("change", updateLegalAcceptState);

legalForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (legalAccept.disabled) return;
  localStorage.setItem(legalStorageKey, "true");
  closeLegalModal();
});

legalCloseButtons.forEach((button) => {
  button.addEventListener("click", closeLegalModal);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && legalModal?.classList.contains("is-open")) {
    closeLegalModal();
  }
});
