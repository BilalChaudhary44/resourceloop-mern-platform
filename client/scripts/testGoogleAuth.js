import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getGoogleClientId, loadGoogleIdentityServices } from "../src/utils/googleSignIn.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");
const GIS_URL = "https://accounts.google.com/gsi/client";

class MockScript {
  constructor() {
    this.listeners = {};
    this.src = "";
    this.async = false;
    this.defer = false;
  }
  addEventListener(type, fn) {
    this.listeners[type] = this.listeners[type] || [];
    this.listeners[type].push(fn);
  }
  removeEventListener(type, fn) {
    this.listeners[type] = (this.listeners[type] || []).filter((item) => item !== fn);
  }
  emit(type) {
    (this.listeners[type] || []).forEach((fn) => fn());
  }
}

const setupDom = () => {
  const head = {
    children: [],
    appendChild(script) {
      this.children.push(script);
    }
  };
  globalThis.window = {};
  globalThis.document = {
    head,
    createElement() {
      return new MockScript();
    },
    querySelector(selector) {
      const src = selector.match(/script\[src="(.+)"\]/)?.[1];
      return head.children.find((script) => script.src === src) || null;
    }
  };
  return head;
};

let pass = 0;
const check = (name, condition) => {
  assert.ok(condition, name);
  pass += 1;
};

const originalWindow = globalThis.window;
const originalDocument = globalThis.document;

try {
  delete globalThis.window;
  delete globalThis.document;
  await assert.rejects(loadGoogleIdentityServices(), /requires a browser/);
  pass += 1;
  check("client ID getter returns a string when unset", typeof getGoogleClientId() === "string");

  let head = setupDom();
  const gsi = { initialize() {}, renderButton() {} };
  const pending = loadGoogleIdentityServices();
  check("official GIS script injected", head.children.length === 1 && head.children[0].src === GIS_URL);
  window.google = { accounts: { id: gsi } };
  head.children[0].emit("load");
  assert.equal(await pending, gsi);
  pass += 1;
  assert.equal(await loadGoogleIdentityServices(), gsi);
  check("GIS script loaded once and cached", head.children.length === 1);
  pass += 1;

  delete globalThis.window;
  delete globalThis.document;
  head = setupDom();
  window.google = { accounts: { id: gsi } };
  const preloaded = await loadGoogleIdentityServices();
  check("preloaded GIS is used without injecting script", preloaded === gsi && head.children.length === 0);
  pass += 1;

  delete globalThis.window;
  delete globalThis.document;
  head = setupDom();
  const failed = loadGoogleIdentityServices();
  head.children[0].emit("error");
  await assert.rejects(failed, /could not be loaded/);
  pass += 1;
  const retried = loadGoogleIdentityServices();
  window.google = { accounts: { id: gsi } };
  head.children[0].emit("load");
  assert.equal(await retried, gsi);
  check("failed GIS load can be retried", head.children.length === 1);
  pass += 1;

  delete globalThis.window;
  delete globalThis.document;
  head = setupDom();
  const missingApi = loadGoogleIdentityServices();
  head.children[0].emit("load");
  await assert.rejects(missingApi, /could not be loaded/);
  pass += 1;

  const api = read("src/services/api.js");
  const button = read("src/components/GoogleSignInButton.jsx");
  const authPage = read("src/components/AuthPage.jsx");
  check("api.js calls google-auth endpoint", api.includes('"/api/users/google-auth"'));
  check("button uses official continue_with text", button.includes('text: "continue_with"'));
  check("button guards duplicate requests", button.includes("inFlightRef.current"));
  check("button sends only the ID token", button.includes("googleAuth({ idToken: credential })"));
  check("button uses existing token/session helpers", button.includes("setToken(data.token)") && button.includes("onAuthenticated(data.user)"));
  check("AuthPage renders Google button on login/register", authPage.includes("<GoogleSignInButton"));
  check("login uses Sign in primary button", authPage.includes('? "Sign in"'));
  check("forgot password link triggers forgot flow", authPage.includes('switchMode("forgot")'));
  check("login form is centered", authPage.includes('"auth-form-centered"'));
  check("Google button is placed below the form", authPage.indexOf("<GoogleSignInButton") > authPage.indexOf("</form>"));
  check("official Google logo shown when unconfigured", button.includes("auth-google-logo") && button.includes("Continue with Google"));
  check("server env example has GOOGLE_CLIENT_ID", read("../server/.env.example").includes("GOOGLE_CLIENT_ID="));
  check("client env example has VITE_GOOGLE_CLIENT_ID", read("../client/.env.example").includes("VITE_GOOGLE_CLIENT_ID="));

  console.log(`GOOGLE FRONTEND TESTS|${pass}|0`);
} finally {
  globalThis.window = originalWindow;
  globalThis.document = originalDocument;
}
