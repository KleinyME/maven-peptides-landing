const crypto = require("node:crypto");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "maven-peptides-landing");
const dataDirectory = process.env.DATA_DIRECTORY
  ? path.resolve(process.env.DATA_DIRECTORY)
  : path.join(__dirname, "data");
const usersPath = path.join(dataDirectory, "auth-users.json");
const catalogPath = path.join(dataDirectory, "catalog.json");
const secretPath = path.join(dataDirectory, ".auth-secret");
const port = Number(process.env.PORT || 4173);
const legalVersion = "2026-07-10";
const sessionDurationSeconds = 60 * 60 * 24 * 7;
const loginAttempts = new Map();
const allowedResearchFocuses = new Set([
  "Analytical method development",
  "Cellular and molecular biology",
  "Peptide chemistry and stability",
  "Metabolic or endocrine research",
  "Educational or academic use",
  "Other qualified research",
]);

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
};

fs.mkdirSync(dataDirectory, { recursive: true });

function getAuthSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (fs.existsSync(secretPath)) return fs.readFileSync(secretPath, "utf8").trim();

  const secret = crypto.randomBytes(48).toString("base64url");
  fs.writeFileSync(secretPath, secret, { encoding: "utf8", mode: 0o600 });
  return secret;
}

const authSecret = getAuthSecret();

function securityHeaders() {
  return {
    "Content-Security-Policy": [
      "default-src 'self'",
      "base-uri 'self'",
      "connect-src 'self'",
      "font-src 'self' https://fonts.gstatic.com",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "img-src 'self' data:",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    ].join("; "),
    "Cross-Origin-Opener-Policy": "same-origin",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
  };
}

function sendJson(response, status, payload, extraHeaders = {}) {
  response.writeHead(status, {
    ...securityHeaders(),
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function sendFile(response, filePath) {
  fs.readFile(filePath, (error, data) => {
    if (error) {
      response.writeHead(404, {
        ...securityHeaders(),
        "Content-Type": "text/plain; charset=utf-8",
      });
      response.end("Not found");
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const revalidate = [".html", ".css", ".js"].includes(extension);
    response.writeHead(200, {
      ...securityHeaders(),
      "Cache-Control": revalidate ? "no-cache" : "public, max-age=3600",
      "Content-Type": types[extension] || "application/octet-stream",
    });
    response.end(data);
  });
}

function readUsers() {
  if (!fs.existsSync(usersPath)) return [];

  try {
    const users = JSON.parse(fs.readFileSync(usersPath, "utf8"));
    return Array.isArray(users) ? users : [];
  } catch (error) {
    console.error("Unable to read account data:", error.message);
    return [];
  }
}

function readCatalog() {
  if (!fs.existsSync(catalogPath)) {
    return { configured: false, items: [] };
  }

  try {
    const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    const sourceItems = Array.isArray(catalog) ? catalog : catalog.items;
    const items = Array.isArray(sourceItems)
      ? sourceItems.map((item, index) => ({
        id: String(item.id || `item-${index + 1}`).slice(0, 80),
        name: String(item.name || "Unlabeled reference material").slice(0, 160),
        category: String(item.category || "Research material").slice(0, 100),
        concentration: String(item.concentration || "").slice(0, 100),
        price: String(item.price || "").slice(0, 60),
        availability: String(item.availability || "Contact support").slice(0, 80),
        documentationStatus: String(item.documentationStatus || "Not listed").slice(0, 120),
      }))
      : [];

    return { configured: true, items };
  } catch (error) {
    console.error("Unable to read catalog data:", error.message);
    return { configured: true, error: true, items: [] };
  }
}

function writeUsers(users) {
  const temporaryPath = `${usersPath}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryPath, `${JSON.stringify(users, null, 2)}\n`, {
    encoding: "utf8",
    mode: 0o600,
  });
  fs.renameSync(temporaryPath, usersPath);
}

function readJsonBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";

    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 32_768) {
        reject(new Error("Request is too large."));
        request.destroy();
      }
    });

    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Request body must be valid JSON."));
      }
    });

    request.on("error", reject);
  });
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value) && value.length <= 254;
}

function hashPassword(password, salt = crypto.randomBytes(16).toString("base64url")) {
  const hash = crypto.pbkdf2Sync(password, salt, 210_000, 32, "sha256").toString("base64url");
  return { salt, hash };
}

function verifyPassword(password, user) {
  const candidate = Buffer.from(hashPassword(password, user.passwordSalt).hash, "base64url");
  const stored = Buffer.from(user.passwordHash, "base64url");
  return candidate.length === stored.length && crypto.timingSafeEqual(candidate, stored);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    focus: user.focus,
    legalAcceptedAt: user.legalAcceptedAt,
    legalVersion: user.legalVersion,
  };
}

function signSession(userId) {
  const payload = Buffer.from(
    JSON.stringify({ sub: userId, exp: Math.floor(Date.now() / 1000) + sessionDurationSeconds }),
  ).toString("base64url");
  const signature = crypto.createHmac("sha256", authSecret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function verifySession(token) {
  if (!token || !token.includes(".")) return null;
  const [payload, signature] = token.split(".");
  const expected = crypto.createHmac("sha256", authSecret).update(payload).digest();
  const received = Buffer.from(signature || "", "base64url");

  if (received.length !== expected.length || !crypto.timingSafeEqual(received, expected)) {
    return null;
  }

  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.sub || session.exp <= Math.floor(Date.now() / 1000)) return null;
    return session;
  } catch {
    return null;
  }
}

function getCookie(request, name) {
  const cookies = String(request.headers.cookie || "").split(";");
  const match = cookies.find((cookie) => cookie.trim().startsWith(`${name}=`));
  return match ? decodeURIComponent(match.trim().slice(name.length + 1)) : "";
}

function sessionCookie(request, value, maxAge = sessionDurationSeconds) {
  const forwardedProtocol = String(request.headers["x-forwarded-proto"] || "");
  const secure = forwardedProtocol === "https" || process.env.NODE_ENV === "production";
  return [
    `pepthrive_session=${encodeURIComponent(value)}`,
    "HttpOnly",
    "Path=/",
    "SameSite=Lax",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

function getRequestIp(request) {
  return String(request.headers["x-forwarded-for"] || request.socket.remoteAddress || "unknown")
    .split(",")[0]
    .trim();
}

function isRateLimited(request) {
  const key = getRequestIp(request);
  const now = Date.now();
  const recent = (loginAttempts.get(key) || []).filter((timestamp) => now - timestamp < 60_000);
  recent.push(now);
  loginAttempts.set(key, recent);
  return recent.length > 12;
}

function clearRateLimit(request) {
  loginAttempts.delete(getRequestIp(request));
}

async function handleRegister(request, response) {
  const body = await readJsonBody(request);
  const name = String(body.name || "").trim();
  const focus = String(body.focus || "").trim();
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");

  if (!body.legalAccepted || body.legalVersion !== legalVersion) {
    sendJson(response, 400, { error: "Please review and accept the current research-use agreement." });
    return;
  }

  if (name.length < 2 || name.length > 80) {
    sendJson(response, 400, { error: "Enter your name to continue." });
    return;
  }

  if (!isValidEmail(email)) {
    sendJson(response, 400, { error: "Enter a valid email address." });
    return;
  }

  if (!allowedResearchFocuses.has(focus)) {
    sendJson(response, 400, { error: "Select a valid research area." });
    return;
  }

  if (password.length < 10 || password.length > 128) {
    sendJson(response, 400, { error: "Password must be between 10 and 128 characters." });
    return;
  }

  const users = readUsers();
  if (users.some((user) => user.email === email)) {
    sendJson(response, 409, { error: "An account already exists for this email. Log in instead." });
    return;
  }

  const passwordRecord = hashPassword(password);
  const now = new Date().toISOString();
  const user = {
    id: crypto.randomUUID(),
    name,
    email,
    focus,
    passwordHash: passwordRecord.hash,
    passwordSalt: passwordRecord.salt,
    legalAcceptedAt: now,
    legalVersion,
    createdAt: now,
  };

  users.push(user);
  writeUsers(users);
  sendJson(response, 201, { user: publicUser(user) }, {
    "Set-Cookie": sessionCookie(request, signSession(user.id)),
  });
}

async function handleLogin(request, response) {
  if (isRateLimited(request)) {
    sendJson(response, 429, { error: "Too many login attempts. Wait a minute and try again." });
    return;
  }

  const body = await readJsonBody(request);
  const email = normalizeEmail(body.email);
  const password = String(body.password || "");
  const user = readUsers().find((candidate) => candidate.email === email);

  if (!user || !verifyPassword(password, user)) {
    sendJson(response, 401, { error: "Email or password is incorrect." });
    return;
  }

  clearRateLimit(request);
  sendJson(response, 200, { user: publicUser(user) }, {
    "Set-Cookie": sessionCookie(request, signSession(user.id)),
  });
}

function handleCurrentUser(request, response) {
  const user = getAuthenticatedUser(request);

  if (!user) {
    sendJson(response, 401, { error: "Not logged in." });
    return;
  }

  sendJson(response, 200, { user: publicUser(user) });
}

function getAuthenticatedUser(request) {
  const session = verifySession(getCookie(request, "pepthrive_session"));
  return session ? readUsers().find((candidate) => candidate.id === session.sub) : null;
}

function handleCatalog(request, response) {
  const user = getAuthenticatedUser(request);
  if (!user) {
    sendJson(response, 401, { error: "Log in to view the private catalog." });
    return;
  }

  const catalog = readCatalog();
  if (catalog.error) {
    sendJson(response, 500, { error: "The private catalog could not be loaded." });
    return;
  }

  sendJson(response, 200, {
    items: catalog.items,
    status: catalog.configured ? "ready" : "not_configured",
  });
}

async function handleApi(request, response, pathname) {
  try {
    if (pathname === "/api/system/status" && request.method === "GET") {
      sendJson(response, 200, {
        auth: true,
        catalog: true,
        storage: "local-development",
      });
      return;
    }

    if (pathname === "/api/auth/register" && request.method === "POST") {
      await handleRegister(request, response);
      return;
    }

    if (pathname === "/api/auth/login" && request.method === "POST") {
      await handleLogin(request, response);
      return;
    }

    if (pathname === "/api/auth/me" && request.method === "GET") {
      handleCurrentUser(request, response);
      return;
    }

    if (pathname === "/api/auth/logout" && request.method === "POST") {
      sendJson(response, 200, { ok: true }, {
        "Set-Cookie": sessionCookie(request, "", 0),
      });
      return;
    }

    if (pathname === "/api/catalog" && request.method === "GET") {
      handleCatalog(request, response);
      return;
    }

    sendJson(response, 404, { error: "Not found." });
  } catch (error) {
    console.error("API request failed:", error.message);
    if (!response.headersSent) {
      sendJson(response, 400, { error: error.message || "Unable to complete the request." });
    }
  }
}

http
  .createServer((request, response) => {
    const url = new URL(request.url, `http://localhost:${port}`);
    const requestedPath = decodeURIComponent(url.pathname);

    if (requestedPath.startsWith("/api/")) {
      handleApi(request, response, requestedPath);
      return;
    }

    const relativePath = requestedPath === "/" ? "index.html" : requestedPath.replace(/^\/+/, "");
    const filePath = path.resolve(root, relativePath);
    const relativeToRoot = path.relative(root, filePath);

    if (relativeToRoot.startsWith("..") || path.isAbsolute(relativeToRoot)) {
      response.writeHead(403, {
        ...securityHeaders(),
        "Content-Type": "text/plain; charset=utf-8",
      });
      response.end("Forbidden");
      return;
    }

    sendFile(response, filePath);
  })
  .listen(port, () => {
    console.log(`PepThrive MaeVin local site: http://localhost:${port}`);
  });
