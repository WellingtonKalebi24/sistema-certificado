const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_USER = process.env.ADMIN_USER || "admin";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
const SESSION_SECRET = process.env.SESSION_SECRET || "troque-esta-chave-em-producao";
const DATA_FILE = path.join(__dirname, "data", "certificates.json");

app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

function readCertificates() {
  const raw = fs.readFileSync(DATA_FILE, "utf8").replace(/^\uFEFF/, "").trim();
  return raw ? JSON.parse(raw) : [];
}

function writeCertificates(certificates) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(certificates, null, 2));
}

function parseCookies(req) {
  return Object.fromEntries(
    (req.headers.cookie || "")
      .split(";")
      .filter(Boolean)
      .map((cookie) => {
        const [name, ...rest] = cookie.trim().split("=");
        return [name, decodeURIComponent(rest.join("="))];
      })
  );
}

function sign(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("hex");
}

function createSessionToken(username) {
  const payload = Buffer.from(JSON.stringify({ username, exp: Date.now() + 8 * 60 * 60 * 1000 })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function getSession(req) {
  const token = parseCookies(req).session;
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || sign(payload) !== signature) return null;

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return session.exp > Date.now() ? session : null;
  } catch {
    return null;
  }
}

function requireAdmin(req, res, next) {
  if (!getSession(req)) return res.status(401).json({ error: "Acesso não autorizado." });
  next();
}

function normalizeItems(items = []) {
  return items
    .map((item) => ({
      title: String(item.title || "").trim(),
      duration: Number(item.duration || 0),
    }))
    .filter((item) => item.title && item.duration > 0);
}

function escapeScriptJson(value) {
  return JSON.stringify(value).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

function imageDataUri(fileName) {
  const filePath = path.join(__dirname, "public", "assets", fileName);
  return `data:image/png;base64,${fs.readFileSync(filePath).toString("base64")}`;
}

function safeFileName(value) {
  return String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

function renderCertificateHtml(certificate, { standalone = false } = {}) {
  const template = fs.readFileSync(path.join(__dirname, "public", "certificate.html"), "utf8");
  let html = template
    .replace("<title>Certificado</title>", `<title>Certificado - ${certificate.studentName}</title>`)
    .replace(
      "<!-- CERTIFICATE_DATA -->",
      `<script>window.__CERTIFICATE__ = ${escapeScriptJson(certificate)};</script>`
    );

  if (standalone) {
    const css = fs.readFileSync(path.join(__dirname, "public", "styles.css"), "utf8");
    const js = fs.readFileSync(path.join(__dirname, "public", "certificate.js"), "utf8");
    html = html
      .replace('<link rel="stylesheet" href="/styles.css" />', `<style>\n${css}\n</style>`)
      .replaceAll('src="/assets/logo.png"', `src="${imageDataUri("logo.png")}"`)
      .replaceAll('src="/assets/signature.png"', `src="${imageDataUri("signature.png")}"`)
      .replace('<script src="/certificate.js"></script>', `<script>\n${js}\n</script>`);
  }

  return html;
}

app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};
  if (username !== ADMIN_USER || password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Usuário ou senha inválidos." });
  }

  res.setHeader(
    "Set-Cookie",
    `session=${createSessionToken(username)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${8 * 60 * 60}`
  );
  res.json({ ok: true });
});

app.post("/api/logout", (_req, res) => {
  res.setHeader("Set-Cookie", "session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0");
  res.json({ ok: true });
});

app.get("/api/me", (req, res) => {
  const session = getSession(req);
  res.json({ authenticated: Boolean(session), username: session?.username || null });
});

app.get("/api/certificates", requireAdmin, (_req, res) => {
  res.json(readCertificates());
});

app.get("/api/certificates/:id/download-html", requireAdmin, (req, res) => {
  const certificate = readCertificates().find((item) => item.id === req.params.id);
  if (!certificate) return res.status(404).json({ error: "Certificado não encontrado." });

  const filename = `certificado-${safeFileName(certificate.studentName)}-${certificate.publicCode}.html`;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  res.send(renderCertificateHtml(certificate, { standalone: true }));
});

app.post("/api/certificates", requireAdmin, (req, res) => {
  const { studentName, certificateTitle, issueDate, location, signerName, items } = req.body || {};
  const normalizedItems = normalizeItems(items);

  if (!studentName || !certificateTitle || !issueDate || normalizedItems.length === 0) {
    return res.status(400).json({
      error: "Preencha participante, título, data e pelo menos um conteúdo com duração.",
    });
  }

  const totalHours = normalizedItems.reduce((sum, item) => sum + item.duration, 0);
  const certificate = {
    id: crypto.randomUUID(),
    publicCode: crypto.randomBytes(6).toString("hex"),
    studentName: String(studentName).trim(),
    certificateTitle: String(certificateTitle).trim(),
    issueDate,
    location: String(location || "São Paulo").trim(),
    signerName: String(signerName || "Responsável").trim(),
    items: normalizedItems,
    totalHours,
    createdAt: new Date().toISOString(),
  };

  const certificates = readCertificates();
  certificates.unshift(certificate);
  writeCertificates(certificates);
  res.status(201).json(certificate);
});

app.get("/api/certificates/:id", requireAdmin, (req, res) => {
  const certificate = readCertificates().find((item) => item.id === req.params.id);
  if (!certificate) return res.status(404).json({ error: "Certificado não encontrado." });
  res.json(certificate);
});

app.put("/api/certificates/:id", requireAdmin, (req, res) => {
  const certificates = readCertificates();
  const index = certificates.findIndex((item) => item.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Certificado não encontrado." });

  const current = certificates[index];
  const { studentName, certificateTitle, issueDate, location, signerName, items } = req.body || {};
  const normalizedItems = normalizeItems(items);

  if (!studentName || !certificateTitle || !issueDate || normalizedItems.length === 0) {
    return res.status(400).json({
      error: "Preencha participante, título, data e pelo menos um conteúdo com duração.",
    });
  }

  certificates[index] = {
    ...current,
    studentName: String(studentName).trim(),
    certificateTitle: String(certificateTitle).trim(),
    issueDate,
    location: String(location || "São Paulo").trim(),
    signerName: String(signerName || "Responsável").trim(),
    items: normalizedItems,
    totalHours: normalizedItems.reduce((sum, item) => sum + item.duration, 0),
    updatedAt: new Date().toISOString(),
  };

  writeCertificates(certificates);
  res.json(certificates[index]);
});

app.delete("/api/certificates/:id", requireAdmin, (req, res) => {
  const certificates = readCertificates();
  const nextCertificates = certificates.filter((item) => item.id !== req.params.id);
  if (nextCertificates.length === certificates.length) {
    return res.status(404).json({ error: "Certificado não encontrado." });
  }

  writeCertificates(nextCertificates);
  res.status(204).end();
});

app.get("/api/public/:code", (req, res) => {
  const certificate = readCertificates().find((item) => item.publicCode === req.params.code);
  if (!certificate) return res.status(404).json({ error: "Certificado não encontrado." });
  res.json(certificate);
});

app.get("/admin", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

app.get("/certificado/:code", (req, res) => {
  const certificate = readCertificates().find((item) => item.publicCode === req.params.code);
  if (!certificate) return res.status(404).send("Certificado não encontrado.");

  res.type("html").send(renderCertificateHtml(certificate));
});

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Erro interno ao processar a solicitação." });
});

app.listen(PORT, () => {
  console.log(`Servidor rodando em http://localhost:${PORT}`);
});
