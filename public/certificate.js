const certificateDocument = document.querySelector("#certificate");
const flipButton = document.querySelector("#flipButton");

function flipCertificate() {
  certificateDocument.classList.toggle("is-flipped");
}

certificateDocument.addEventListener("click", flipCertificate);
flipButton.addEventListener("click", flipCertificate);
certificateDocument.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    flipCertificate();
  }
});

function formatDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(new Date(`${date}T12:00:00`));
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function applyDensity(itemCount) {
  certificateDocument.dataset.itemCount = itemCount;
  certificateDocument.classList.toggle("items-compact", itemCount > 8);
  certificateDocument.classList.toggle("items-very-compact", itemCount > 12);
  certificateDocument.classList.toggle("items-extra-compact", itemCount > 16);
}

function renderCertificate(certificate) {
  applyDensity(certificate.items.length);
  document.title = `Certificado - ${certificate.studentName}`;
  document.querySelector("#certificateTitle").textContent = certificate.certificateTitle;
  document.querySelector("#backCertificateTitle").textContent = certificate.certificateTitle;
  document.querySelector("#studentName").textContent = certificate.studentName;
  document.querySelector("#backStudentName").textContent = certificate.studentName;
  document.querySelector("#items").innerHTML = certificate.items
    .map(
      (item) => `
        <div class="syllabus-row">
          <span>${escapeHtml(item.title)}</span>
          <strong>${escapeHtml(item.duration)}h</strong>
        </div>
      `
    )
    .join("");
  document.querySelector("#frontTotalHours").textContent = `${certificate.totalHours}h`;
  document.querySelector("#totalHours").textContent = `${certificate.totalHours}h`;
  document.querySelector("#issueLine").textContent = `${certificate.location}, ${formatDate(certificate.issueDate)}.`;
  document.querySelector("#signerName").textContent = certificate.signerName;
  document.querySelector("#verificationCode").textContent = `Código de verificação: ${certificate.publicCode}`;
}

if (window.__CERTIFICATE__) {
  renderCertificate(window.__CERTIFICATE__);
} else {
  certificateDocument.innerHTML = `<section class="certificate-sheet"><h1>Dados do certificado não encontrados.</h1></section>`;
}
