const form = document.querySelector("#joinForm");
const statusText = document.querySelector(".form-status");

form.addEventListener("submit", (event) => {
  event.preventDefault();
  statusText.textContent = "Request received. Member access details will be sent by email.";
  form.reset();
});
