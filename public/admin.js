const loginCard = document.querySelector("#loginCard");
const adminArea = document.querySelector("#adminArea");
const loginForm = document.querySelector("#loginForm");
const logoutButton = document.querySelector("#logoutButton");
const form = document.querySelector("#certificateForm");
const itemsContainer = document.querySelector("#itemsContainer");
const itemTemplate = document.querySelector("#itemTemplate");
const totalHours = document.querySelector("#totalHours");
const certificateList = document.querySelector("#certificateList");
const addItemButton = document.querySelector("#addItemButton");
const resetButton = document.querySelector("#resetButton");
const formTitle = document.querySelector("#formTitle");
let editingId = null;

async function request(url, options = {}) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || "Erro inesperado.");
  }
  return response.status === 204 ? null : response.json();
}

function addItem(item = { title: "", duration: "" }) {
  const row = itemTemplate.content.firstElementChild.cloneNode(true);
  row.querySelector('[data-field="title"]').value = item.title;
  row.querySelector('[data-field="duration"]').value = item.duration;
  row.querySelector(".remove-item").addEventListener("click", () => {
    row.remove();
    updateTotal();
  });
  row.querySelectorAll("input").forEach((input) => input.addEventListener("input", updateTotal));
  itemsContainer.appendChild(row);
  updateTotal();
}

function getItems() {
  return [...itemsContainer.querySelectorAll(".item-row")].map((row) => ({
    title: row.querySelector('[data-field="title"]').value,
    duration: row.querySelector('[data-field="duration"]').value,
  }));
}

function updateTotal() {
  const total = getItems().reduce((sum, item) => sum + Number(item.duration || 0), 0);
  totalHours.textContent = `Carga horária total: ${total}h`;
}

function resetForm() {
  editingId = null;
  form.reset();
  form.location.value = "São Paulo";
  form.issueDate.value = new Date().toISOString().slice(0, 10);
  itemsContainer.innerHTML = "";
  addItem();
  resetButton.classList.add("hidden");
  formTitle.textContent = "Novo certificado";
}

function renderList(certificates) {
  if (!certificates.length) {
    certificateList.innerHTML = `<p class="muted">Nenhum certificado emitido ainda.</p>`;
    return;
  }

  certificateList.innerHTML = certificates
    .map(
      (certificate) => `
        <article class="certificate-item">
          <div>
            <strong>${certificate.studentName}</strong>
            <span>${certificate.certificateTitle} • ${certificate.totalHours}h</span>
          </div>
          <div class="inline-actions">
            <a href="/certificado/${certificate.publicCode}" target="_blank">Abrir HTML</a>
            <a href="/api/certificates/${certificate.id}/download-html">Baixar HTML</a>
            <button data-copy="${certificate.publicCode}">Copiar link</button>
            <button data-edit="${certificate.id}">Editar</button>
            <button data-delete="${certificate.id}" class="danger">Excluir</button>
          </div>
        </article>
      `
    )
    .join("");
}

async function loadCertificates() {
  renderList(await request("/api/certificates"));
}

async function boot() {
  const me = await request("/api/me");
  if (me.authenticated) {
    loginCard.classList.add("hidden");
    adminArea.classList.remove("hidden");
    logoutButton.classList.remove("hidden");
    resetForm();
    await loadCertificates();
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(loginForm));
  try {
    await request("/api/login", { method: "POST", body: JSON.stringify(data) });
    loginCard.classList.add("hidden");
    adminArea.classList.remove("hidden");
    logoutButton.classList.remove("hidden");
    resetForm();
    await loadCertificates();
  } catch (error) {
    alert(error.message);
  }
});

logoutButton.addEventListener("click", async () => {
  await request("/api/logout", { method: "POST" });
  loginCard.classList.remove("hidden");
  adminArea.classList.add("hidden");
  logoutButton.classList.add("hidden");
});

addItemButton.addEventListener("click", () => addItem());
resetButton.addEventListener("click", resetForm);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const payload = Object.fromEntries(new FormData(form));
  payload.items = getItems();

  try {
    if (editingId) {
      await request(`/api/certificates/${editingId}`, {
        method: "PUT",
        body: JSON.stringify(payload),
      });
    } else {
      await request("/api/certificates", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    }
    resetForm();
    await loadCertificates();
  } catch (error) {
    alert(error.message);
  }
});

certificateList.addEventListener("click", async (event) => {
  const editId = event.target.dataset.edit;
  const deleteId = event.target.dataset.delete;
  const copyCode = event.target.dataset.copy;

  if (copyCode) {
    const url = `${location.origin}/certificado/${copyCode}`;
    await navigator.clipboard.writeText(url);
    event.target.textContent = "Link copiado";
    setTimeout(() => {
      event.target.textContent = "Copiar link";
    }, 1800);
  }

  if (editId) {
    const certificate = await request(`/api/certificates/${editId}`);
    editingId = editId;
    form.studentName.value = certificate.studentName;
    form.certificateTitle.value = certificate.certificateTitle;
    form.issueDate.value = certificate.issueDate;
    form.location.value = certificate.location;
    form.signerName.value = certificate.signerName;
    itemsContainer.innerHTML = "";
    certificate.items.forEach(addItem);
    resetButton.classList.remove("hidden");
    formTitle.textContent = "Editar certificado";
  }

  if (deleteId && confirm("Deseja realmente excluir este certificado?")) {
    await request(`/api/certificates/${deleteId}`, { method: "DELETE" });
    await loadCertificates();
  }
});

boot().catch(console.error);
