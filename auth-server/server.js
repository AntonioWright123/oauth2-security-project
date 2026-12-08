// auth server.js
const express = require("express");
const cors = require("cors");
const path = require("path");
const crypto = require("crypto");
const session = require("express-session");
const bcrypt = require("bcrypt");

// Database helpers (Role 2 / AJ Flower)
const db = require("../database/database");
const { getClientById } = require("../database/clientQueries");
const { getUserByEmail } = require("../database/userQueries");
const { saveConsent } = require("../database/consentQueries");
const {
  saveAuthorizationCode,
  consumeAuthorizationCode,
} = require("../database/authorizationCodeQueries");
const {
  saveAccessToken,
  getAccessToken,
} = require("../database/accessTokenQueries");

const app = express();
const PORT = process.env.PORT || 4000;

// How long codes and tokens stay valid.
const AUTH_CODE_LIFETIME_SECONDS = 5 * 60; // 5 minutes
const ACCESS_TOKEN_LIFETIME_SECONDS = 60 * 60; // 1 hour

// Allow CORS from the demo client origin.
app.use(
  cors({
    origin: "http://127.0.0.1:5500",
    credentials: true,
  }),
);

// Lets Express read JSON and HTML form submissions.
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Sessions remember the pending OAuth request and who is logged in,
// so nothing has to be passed through hidden form fields that a user could edit.
app.use(
  session({
    secret: process.env.SESSION_SECRET || "dev-only-secret-change-me",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true, // page scripts can't read the cookie
      sameSite: "lax", // other sites can't POST to /consent with this cookie
    },
  }),
);

// Serve static files from the "public" directory.
app.use(express.static(path.join(__dirname, "public")));

// ---------- Helpers ----------

// Random, unguessable value for codes and tokens.
function generateSecret() {
  return crypto.randomBytes(32).toString("base64url");
}

// ISO timestamp N seconds from now (matches how the database compares dates).
function expiresInSeconds(seconds) {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

// Send the browser back to the client's redirect URI with query parameters.
function redirectToClient(res, redirectUri, params) {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(params)) {
    if (value) url.searchParams.set(key, value);
  }
  res.redirect(url.href);
}

// TODO: move into database/userQueries.js (ask AJ).
function getUserById(id) {
  return db
    .prepare("SELECT id, username, display_name, email FROM users WHERE id = ?")
    .get(id);
}

// ---------- Routes ----------

app.get("/login", (req, res) => {
  if (!req.session.oauthRequest) {
    return res.status(400).send("No authorization request in progress.");
  }
  res.sendFile(path.join(__dirname, "views", "login.html"));
});

// Test endpoint
app.get("/", (req, res) => {
  res.send("Auth server is running");
});

app.get("/consent", (req, res) => {
  if (!req.session.oauthRequest) {
    return res.status(400).send("No authorization request in progress.");
  }
  if (!req.session.userId) {
    return res.redirect("/login");
  }
  res.sendFile(path.join(__dirname, "views", "consent.html"));
});

app.post("/consent", (req, res) => {
  const pending = req.session.oauthRequest;
  const userId = req.session.userId;

  if (!pending || !userId) {
    return res.status(400).send("No authorization request in progress.");
  }

  // Each authorization request can only be answered once.
  delete req.session.oauthRequest;

  const { client_id, redirect_uri, scope, state } = pending;
  const approved = req.body.decision === "allow";

  // Record the user's decision.
  saveConsent(userId, client_id, scope, approved);

  if (!approved) {
    return redirectToClient(res, redirect_uri, {
      error: "access_denied",
      state,
    });
  }

  // Create a one-time authorization code. Only its hash is stored.
  const code = generateSecret();
  saveAuthorizationCode(
    code,
    client_id,
    userId,
    redirect_uri,
    scope,
    expiresInSeconds(AUTH_CODE_LIFETIME_SECONDS),
  );

  redirectToClient(res, redirect_uri, { code, state });
});

// OAuth authorization endpoint.
// Our client (Activito) sends its ID, redirect URI, and requested scope here.
app.get("/authorize", (req, res) => {
  const { response_type, client_id, redirect_uri, scope, state } = req.query;

  // Look up the client in the database.
  const client = getClientById(client_id);

  // Reject the request if the client is not registered.
  if (!client) {
    return res.status(400).send("Invalid client_id");
  }

  // Make sure the redirect URI matches the one registered for this client.
  // This helps prevent authorization codes from being sent to the wrong site.
  // (Never redirect to an unverified URI, even to report an error.)
  if (redirect_uri !== client.redirect_uri) {
    return res.status(400).send("Invalid redirect_uri");
  }

  // From here on the redirect URI is trusted, so errors go back to the client.
  if (response_type !== "code") {
    return redirectToClient(res, redirect_uri, {
      error: "unsupported_response_type",
      state,
    });
  }

  // Make sure the client is allowed to request this scope.
  if (!client.scopes.includes(scope)) {
    return redirectToClient(res, redirect_uri, {
      error: "invalid_scope",
      state,
    });
  }

  // Remember this request for the login and consent steps.
  req.session.oauthRequest = { client_id, redirect_uri, scope, state };

  // Already logged in? Skip straight to consent.
  if (req.session.userId) {
    return res.redirect("/consent");
  }

  res.redirect("/login");
});

// Grant type a device uses when it polls /token (RFC 8628).
const DEVICE_CODE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";

// Creates an access token, stores its hash, and sends it to the client.
// Used by both the authorization-code and device-code grants.
function issueAccessToken(res, clientId, userId, scope) {
  const accessToken = generateSecret();
  saveAccessToken(
    accessToken,
    clientId,
    userId,
    scope,
    expiresInSeconds(ACCESS_TOKEN_LIFETIME_SECONDS),
  );

  res.json({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_LIFETIME_SECONDS,
    scope,
  });
}

// Device-code grant: a device polls here until the user approves or denies.
function handleDeviceCodeGrant(req, res) {
  const { device_code, client_id } = req.body;

  if (!device_code || !client_id) {
    return res.status(400).json({
      error: "invalid_request",
      error_description: "device_code and client_id are required",
    });
  }

  if (!getClientById(client_id)) {
    return res.status(401).json({ error: "invalid_client" });
  }

  // AJ K's checkDeviceCode() answers with one of:
  // authorization_pending, access_denied, expired_token, invalid_grant, approved.
  // The first four are already the error names RFC 8628 uses.
  const result = checkDeviceCode(device_code, client_id);

  if (result.status !== "approved") {
    return res.status(400).json({ error: result.status });
  }

  // The approval must be linked to a real user account before a token
  // can be issued for it.
  if (!getUserById(result.userId)) {
    return res.status(500).json({
      error: "server_error",
      error_description: "Device approval is not linked to a real user",
    });
  }

  issueAccessToken(res, result.clientId, result.userId, result.scope);
}

// Token endpoint: exchanges an authorization code or approved device code
// for an access token.
app.post("/token", (req, res) => {
  const { grant_type, code, redirect_uri, client_id } = req.body;

  // Tokens must never be cached by the browser or a proxy.
  res.set("Cache-Control", "no-store");

  if (grant_type === DEVICE_CODE_GRANT) {
    return handleDeviceCodeGrant(req, res);
  }

  if (grant_type !== "authorization_code") {
    return res.status(400).json({ error: "unsupported_grant_type" });
  }

  if (!code || !redirect_uri || !client_id) {
    return res.status(400).json({
      error: "invalid_request",
      error_description: "code, redirect_uri and client_id are required",
    });
  }

  if (!getClientById(client_id)) {
    return res.status(401).json({ error: "invalid_client" });
  }

  // Marks the code as used only if it exists, is unused, is not expired,
  // and was issued to this client with this redirect URI.
  // Otherwise it returns nothing.
  const authCode = consumeAuthorizationCode(code, client_id, redirect_uri);

  if (!authCode) {
    return res.status(400).json({
      error: "invalid_grant",
      error_description:
        "Authorization code is invalid, expired, or already used",
    });
  }

  issueAccessToken(res, authCode.client_id, authCode.user_id, authCode.scope);
});

// Middleware: only lets requests through that carry a valid, unexpired token.
function requireAccessToken(req, res, next) {
  const header = req.get("Authorization") || "";
  const match = header.match(/^Bearer (.+)$/);

  // getAccessToken already ignores expired tokens.
  const tokenRecord = match ? getAccessToken(match[1]) : undefined;

  if (!tokenRecord) {
    res.set("WWW-Authenticate", 'Bearer error="invalid_token"');
    return res.status(401).json({ error: "invalid_token" });
  }

  req.token = tokenRecord;
  next();
}

// Protected endpoint: returns the logged-in user's profile.
app.get("/userinfo", requireAccessToken, (req, res) => {
  const scopes = (req.token.scope || "").split(" ");

  if (!scopes.includes("profile")) {
    res.set("WWW-Authenticate", 'Bearer error="insufficient_scope"');
    return res.status(403).json({ error: "insufficient_scope" });
  }

  const user = getUserById(req.token.user_id);

  if (!user) {
    return res.status(404).json({ error: "user_not_found" });
  }

  res.json({
    sub: String(user.id),
    name: user.display_name,
    preferred_username: user.username,
    email: user.email,
  });
});

// Starts the OAuth demo flow
app.post("/api/auth/sign-in/oauth-demo", (req, res) => {
  const { state } = req.body;

  const authorizeUrl = new URL("http://localhost:4000/authorize");

  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", "activito-client");
  authorizeUrl.searchParams.set(
    "redirect_uri",
    "http://127.0.0.1:5500/clients/activito-demo-client/callback.html",
  );
  authorizeUrl.searchParams.set("scope", "profile");
  if (state) authorizeUrl.searchParams.set("state", state);

  res.json({
    url: authorizeUrl.href,
  });
});

app.post("/login", async (req, res, next) => {
  const { email, password } = req.body;
  const pending = req.session.oauthRequest;

  if (!pending) {
    return res.status(400).send("No authorization request in progress.");
  }

  // Look up the user and check the password against the stored bcrypt hash.
  const user = email ? getUserByEmail(email) : undefined;
  const passwordOk =
    user && password && (await bcrypt.compare(password, user.password_hash));

  if (!passwordOk) {
    // Same message for wrong email or wrong password, so attackers
    // can't use it to find out which emails have accounts.
    return res
      .status(401)
      .send("Invalid email or password. Go back and try again.");
  }

  // New session ID after login prevents session fixation attacks.
  req.session.regenerate((err) => {
    if (err) return next(err);
    req.session.userId = user.id;
    req.session.oauthRequest = pending;
    res.redirect("/consent");
  });
});

// Device authorization flow
const {
  router: deviceRouter,
  checkDeviceCode,
} = require("./device-flow/device-Routes");
app.use(deviceRouter);

// Last-resort error handler: log the details on the server, but never
// send stack traces or internal error messages to the browser.
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "server_error" });
});

// Start the server.
app.listen(PORT, () => {
  console.log(`Auth server is running on port ${PORT}`);
});
