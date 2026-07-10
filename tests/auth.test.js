const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const projectRoot = path.resolve(__dirname, "..");

async function waitForServer(url, process) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (process.exitCode !== null) {
      throw new Error(`Test server exited with code ${process.exitCode}.`);
    }

    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // The server may still be binding its port.
    }

    await new Promise((resolve) => setTimeout(resolve, 50));
  }

  throw new Error("Timed out waiting for the test server.");
}

async function jsonRequest(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const body = await response.json();
  return { response, body };
}

test("registration records the agreement and supports session login", async () => {
  const dataDirectory = fs.mkdtempSync(path.join(os.tmpdir(), "pepthrive-auth-"));
  fs.writeFileSync(
    path.join(dataDirectory, "catalog.json"),
    JSON.stringify({
      items: [
        {
          id: "test-reference",
          name: "Protected Test Reference",
          category: "Test fixture",
          concentration: "10 mg",
          price: "$10",
          availability: "Test only",
          documentationStatus: "Fixture record",
        },
      ],
    }),
  );
  const port = 43_000 + Math.floor(Math.random() * 1_000);
  const baseUrl = `http://127.0.0.1:${port}`;
  const server = spawn(process.execPath, ["server.js"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      AUTH_SECRET: "test-secret-that-is-long-and-not-used-outside-tests",
      DATA_DIRECTORY: dataDirectory,
      PORT: String(port),
    },
    stdio: "ignore",
  });

  try {
    await waitForServer(baseUrl, server);

    const systemStatus = await jsonRequest(baseUrl, "/api/system/status", { method: "GET" });
    assert.equal(systemStatus.response.status, 200);
    assert.equal(systemStatus.body.auth, true);
    assert.equal(systemStatus.body.catalog, true);

    const publicPage = await fetch(baseUrl).then((response) => response.text());
    assert.doesNotMatch(publicPage, /Protected Test Reference/);

    const privateCatalog = await jsonRequest(baseUrl, "/api/catalog", { method: "GET" });
    assert.equal(privateCatalog.response.status, 401);

    const rejected = await jsonRequest(baseUrl, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Researcher",
        email: "researcher@example.com",
        password: "StrongTestPass123!",
        legalAccepted: false,
        legalVersion: "2026-07-10",
      }),
    });
    assert.equal(rejected.response.status, 400);

    const registered = await jsonRequest(baseUrl, "/api/auth/register", {
      method: "POST",
      body: JSON.stringify({
        name: "Test Researcher",
        focus: "Analytical method development",
        email: "researcher@example.com",
        password: "StrongTestPass123!",
        legalAccepted: true,
        legalVersion: "2026-07-10",
      }),
    });
    assert.equal(registered.response.status, 201);
    assert.equal(registered.body.user.legalVersion, "2026-07-10");
    assert.ok(registered.body.user.legalAcceptedAt);

    const sessionCookie = registered.response.headers.get("set-cookie").split(";")[0];
    const current = await jsonRequest(baseUrl, "/api/auth/me", {
      method: "GET",
      headers: { Cookie: sessionCookie },
    });
    assert.equal(current.response.status, 200);
    assert.equal(current.body.user.email, "researcher@example.com");

    const authenticatedCatalog = await jsonRequest(baseUrl, "/api/catalog", {
      method: "GET",
      headers: { Cookie: sessionCookie },
    });
    assert.equal(authenticatedCatalog.response.status, 200);
    assert.equal(authenticatedCatalog.body.items[0].name, "Protected Test Reference");

    const rejectedLogin = await jsonRequest(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "researcher@example.com",
        password: "WrongTestPass123!",
      }),
    });
    assert.equal(rejectedLogin.response.status, 401);

    const loggedIn = await jsonRequest(baseUrl, "/api/auth/login", {
      method: "POST",
      body: JSON.stringify({
        email: "researcher@example.com",
        password: "StrongTestPass123!",
      }),
    });
    assert.equal(loggedIn.response.status, 200);
    assert.match(loggedIn.response.headers.get("set-cookie"), /HttpOnly/);

    const loggedOut = await jsonRequest(baseUrl, "/api/auth/logout", {
      method: "POST",
      body: "{}",
    });
    assert.equal(loggedOut.response.status, 200);
    assert.match(loggedOut.response.headers.get("set-cookie"), /Max-Age=0/);
  } finally {
    server.kill();
    fs.rmSync(dataDirectory, { recursive: true, force: true });
  }
});
