const accessModal = document.querySelector("#accessModal");
const accessDialog = document.querySelector(".legal-dialog");
const accessOpeners = document.querySelectorAll("[data-access-open]");
const accessClosers = document.querySelectorAll("[data-access-close]");
const accessTabs = document.querySelectorAll("[data-access-tab]");
const createFlow = document.querySelector("#createFlow");
const legalPanel = document.querySelector("#legalPanel");
const registerPanel = document.querySelector("#registerPanel");
const loginPanel = document.querySelector("#loginPanel");
const memberPanel = document.querySelector("#memberPanel");
const legalForm = document.querySelector("#legalAgreementForm");
const legalAccept = document.querySelector(".legal-accept");
const registerForm = document.querySelector("#registerForm");
const loginForm = document.querySelector("#loginForm");
const logoutButton = document.querySelector("#logoutButton");
const memberIdentity = document.querySelector("#memberIdentity");
const registerStatus = document.querySelector("#registerStatus");
const loginStatus = document.querySelector("#loginStatus");
const memberStatus = document.querySelector("#memberStatus");
const backendNotice = document.querySelector("#backendNotice");
const catalogLockedState = document.querySelector("#catalogLockedState");
const catalogMemberState = document.querySelector("#catalogMemberState");
const catalogGrid = document.querySelector("#catalogGrid");
const catalogStatus = document.querySelector("#catalogStatus");
const refreshCatalogButton = document.querySelector("#refreshCatalogButton");
const openCatalogButtons = document.querySelectorAll("[data-open-catalog]");
const pageShell = [...document.body.children].filter(
  (child) => child !== accessModal && child.tagName !== "SCRIPT",
);

let agreementAcceptedForRegistration = false;
let currentUser = null;
let lastFocusedElement = null;
let closeTimer;
let catalogLoaded = false;
let backendAvailable = null;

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
  if (!accessModal) return [];

  return [
    ...accessModal.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((element) => element.offsetParent !== null);
}

function setStatus(element, message = "", kind = "") {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("is-success", kind === "success");
  element.classList.toggle("is-error", kind === "error");
}

function setSubmitting(form, isSubmitting) {
  const button = form?.querySelector('button[type="submit"]');
  if (!button) return;

  if (isSubmitting) {
    button.dataset.label = button.textContent;
    button.textContent = "Please wait…";
    button.disabled = true;
    return;
  }

  button.textContent = button.dataset.label || button.textContent;
  button.disabled = backendAvailable === false;
}

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || "Something went wrong. Please try again.");
  }

  return body;
}

function setBackendAvailability(isAvailable) {
  backendAvailable = isAvailable;
  if (backendNotice) backendNotice.hidden = isAvailable;

  [registerForm, loginForm].forEach((formElement) => {
    const submitButton = formElement?.querySelector('button[type="submit"]');
    if (submitButton) submitButton.disabled = !isAvailable;
  });
}

async function checkBackendAvailability() {
  try {
    const result = await apiRequest("/api/system/status", { method: "GET" });
    setBackendAvailability(result.auth === true && result.catalog === true);
  } catch {
    setBackendAvailability(false);
  }
}

function makeTextElement(tagName, className, text) {
  const element = document.createElement(tagName);
  if (className) element.className = className;
  element.textContent = text;
  return element;
}

function renderCatalogEmpty(title, description) {
  if (!catalogGrid) return;
  const empty = document.createElement("div");
  empty.className = "catalog-empty";
  empty.append(
    makeTextElement("span", "catalog-empty-mark", "PM"),
    makeTextElement("h4", "", title),
    makeTextElement("p", "", description),
  );
  catalogGrid.replaceChildren(empty);
}

function renderCatalogItems(items) {
  if (!catalogGrid) return;

  const cards = items.map((item) => {
    const card = document.createElement("article");
    card.className = "catalog-card";
    const heading = document.createElement("div");
    heading.className = "catalog-card-heading";
    heading.append(
      makeTextElement("span", "catalog-card-category", item.category),
      makeTextElement("h4", "", item.name),
    );

    const details = document.createElement("dl");
    [
      ["Concentration", item.concentration || "Not listed"],
      ["Availability", item.availability],
      ["Documentation", item.documentationStatus],
      ["Price", item.price || "Contact support"],
    ].forEach(([label, value]) => {
      const row = document.createElement("div");
      row.append(makeTextElement("dt", "", label), makeTextElement("dd", "", value));
      details.append(row);
    });

    card.append(heading, details);
    return card;
  });

  catalogGrid.replaceChildren(...cards);
}

async function loadCatalog({ force = false } = {}) {
  if (!currentUser || (!force && catalogLoaded)) return;
  catalogLoaded = true;
  setStatus(catalogStatus, "Loading the private catalog…");
  catalogGrid?.replaceChildren();

  try {
    const result = await apiRequest("/api/catalog", { method: "GET" });
    if (result.status === "not_configured") {
      renderCatalogEmpty(
        "Inventory has not been published yet.",
        "The protected catalog boundary is active, but PepThrive inventory and pricing have not been loaded into this environment.",
      );
      setStatus(catalogStatus, "Member authentication confirmed.", "success");
      return;
    }

    if (!result.items.length) {
      renderCatalogEmpty(
        "No listings are currently available.",
        "Check back later or contact PepThrive support for account and catalog questions.",
      );
      setStatus(catalogStatus, "Private catalog loaded.", "success");
      return;
    }

    renderCatalogItems(result.items);
    setStatus(catalogStatus, `${result.items.length} private catalog listing${result.items.length === 1 ? "" : "s"} loaded.`, "success");
  } catch (error) {
    catalogLoaded = false;
    renderCatalogEmpty("Catalog unavailable.", error.message);
    setStatus(catalogStatus, "Unable to load the private catalog.", "error");
  }
}

function updateCatalogAccess(user) {
  if (!catalogLockedState || !catalogMemberState) return;
  const hasAccess = Boolean(user);
  catalogLockedState.hidden = hasAccess;
  catalogMemberState.hidden = !hasAccess;

  if (!hasAccess) {
    catalogLoaded = false;
    catalogGrid?.replaceChildren();
    setStatus(catalogStatus);
    return;
  }

  loadCatalog();
}

function resetCreateFlow() {
  agreementAcceptedForRegistration = false;
  legalForm?.reset();
  updateLegalAcceptState();
  legalPanel.hidden = false;
  registerPanel.hidden = true;
  setStatus(registerStatus);
}

function showMemberPanel(user) {
  currentUser = user;
  createFlow.hidden = true;
  loginPanel.hidden = true;
  memberPanel.hidden = false;
  accessTabs.forEach((tab) => {
    tab.hidden = true;
  });
  memberIdentity.textContent = `${user.name} · ${user.email}`;
  document.querySelectorAll('[data-access-open="login"]').forEach((button) => {
    button.textContent = "My Account";
  });
  updateCatalogAccess(user);
}

function showAccessTab(tabName) {
  if (currentUser) {
    showMemberPanel(currentUser);
    return;
  }

  memberPanel.hidden = true;
  accessTabs.forEach((tab) => {
    tab.hidden = false;
    const isActive = tab.dataset.accessTab === tabName;
    tab.classList.toggle("is-active", isActive);
    tab.setAttribute("aria-selected", String(isActive));
  });

  const isCreate = tabName === "create";
  createFlow.hidden = !isCreate;
  loginPanel.hidden = isCreate;

  if (isCreate) {
    legalPanel.hidden = agreementAcceptedForRegistration;
    registerPanel.hidden = !agreementAcceptedForRegistration;
  }

  setStatus(loginStatus);
}

function openAccessModal(tabName = "create") {
  if (!accessModal) return;

  window.clearTimeout(closeTimer);
  lastFocusedElement =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;

  showAccessTab(tabName);
  accessModal.hidden = false;
  accessModal.setAttribute("aria-hidden", "false");
  setPageInert(true);
  document.body.classList.add("modal-open");

  requestAnimationFrame(() => {
    accessModal.classList.add("is-open");
    accessDialog?.focus({ preventScroll: true });
  });
}

function closeAccessModal({ restoreFocus = true } = {}) {
  if (!accessModal) return;

  accessModal.classList.remove("is-open");
  accessModal.setAttribute("aria-hidden", "true");
  setPageInert(false);
  document.body.classList.remove("modal-open");

  closeTimer = window.setTimeout(() => {
    if (!accessModal.classList.contains("is-open")) {
      accessModal.hidden = true;
    }
  }, 240);

  if (restoreFocus && lastFocusedElement) {
    lastFocusedElement.focus({ preventScroll: true });
  }
}

function updateLegalAcceptState() {
  if (!legalForm || !legalAccept) return;
  const requiredChecks = [...legalForm.querySelectorAll('input[type="checkbox"]')];
  legalAccept.disabled = !requiredChecks.every((input) => input.checked);
}

accessOpeners.forEach((button) => {
  button.addEventListener("click", () => openAccessModal(button.dataset.accessOpen));
});

accessClosers.forEach((button) => {
  button.addEventListener("click", () => closeAccessModal());
});

accessTabs.forEach((tab) => {
  tab.addEventListener("click", () => showAccessTab(tab.dataset.accessTab));
});

openCatalogButtons.forEach((button) => {
  button.addEventListener("click", () => {
    if (!currentUser) return;
    closeAccessModal({ restoreFocus: false });
    window.setTimeout(() => {
      document.querySelector("#catalog")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 260);
  });
});

refreshCatalogButton?.addEventListener("click", () => {
  catalogLoaded = false;
  loadCatalog({ force: true });
});

legalForm?.addEventListener("change", updateLegalAcceptState);

legalForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  if (legalAccept.disabled) return;

  agreementAcceptedForRegistration = true;
  legalPanel.hidden = true;
  registerPanel.hidden = false;
  registerForm?.querySelector('input[name="name"]')?.focus({ preventScroll: true });
  accessDialog?.scrollTo({ top: 0, behavior: "smooth" });
});

registerForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus(registerStatus);

  if (backendAvailable !== true) {
    setStatus(registerStatus, "Member registration is not connected in this environment yet.", "error");
    return;
  }

  if (!agreementAcceptedForRegistration) {
    resetCreateFlow();
    setStatus(registerStatus, "Please review and accept the agreement first.", "error");
    return;
  }

  const data = new FormData(registerForm);
  if (data.get("password") !== data.get("confirmPassword")) {
    setStatus(registerStatus, "Passwords do not match.", "error");
    return;
  }

  setSubmitting(registerForm, true);

  try {
    const result = await apiRequest("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: data.get("name"),
        focus: data.get("focus"),
        email: data.get("email"),
        password: data.get("password"),
        legalAccepted: true,
        legalVersion: "2026-07-10",
      }),
    });

    registerForm.reset();
    showMemberPanel(result.user);
  } catch (error) {
    setStatus(registerStatus, error.message, "error");
  } finally {
    setSubmitting(registerForm, false);
  }
});

loginForm?.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus(loginStatus);

  if (backendAvailable !== true) {
    setStatus(loginStatus, "Member login is not connected in this environment yet.", "error");
    return;
  }
  const data = new FormData(loginForm);
  setSubmitting(loginForm, true);

  try {
    const result = await apiRequest("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: data.get("email"),
        password: data.get("password"),
      }),
    });

    loginForm.reset();
    showMemberPanel(result.user);
  } catch (error) {
    setStatus(loginStatus, error.message, "error");
  } finally {
    setSubmitting(loginForm, false);
  }
});

logoutButton?.addEventListener("click", async () => {
  setStatus(memberStatus);
  logoutButton.disabled = true;

  try {
    await apiRequest("/api/auth/logout", { method: "POST", body: "{}" });
    currentUser = null;
    document.querySelectorAll('[data-access-open="login"]').forEach((button) => {
      button.textContent = "Member Login";
    });
    updateCatalogAccess(null);
    resetCreateFlow();
    showAccessTab("login");
    setStatus(loginStatus, "You are now logged out.", "success");
  } catch (error) {
    setStatus(memberStatus, error.message, "error");
  } finally {
    logoutButton.disabled = false;
  }
});

document.addEventListener("keydown", (event) => {
  if (!accessModal?.classList.contains("is-open")) return;

  if (event.key === "Escape") {
    closeAccessModal();
    return;
  }

  if (event.key !== "Tab") return;

  const focusableElements = getFocusableElements();
  if (focusableElements.length === 0) {
    event.preventDefault();
    accessDialog?.focus({ preventScroll: true });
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

async function restoreSession() {
  try {
    const result = await apiRequest("/api/auth/me", { method: "GET" });
    if (!result.user) throw new Error("No active member session.");
    currentUser = result.user;
    document.querySelectorAll('[data-access-open="login"]').forEach((button) => {
      button.textContent = "My Account";
    });
  } catch {
    currentUser = null;
    updateCatalogAccess(null);
  }
}

resetCreateFlow();
checkBackendAvailability();
restoreSession();
