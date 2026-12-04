(() => {
  "use strict";
  const message = document.getElementById("auth-message");
  const button = document.getElementById("auth-submit");
  const form = document.getElementById("auth-form");
  let running = false;
  const show = (text, error = false) => {
    if (!message) return;
    message.textContent = text;
    message.style.color = error ? "#a93832" : "#1d5b4f";
  };
  async function signIn(event) {
    if (button && button.textContent.trim() !== "Sign in") return;
    if (event) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
    if (running) return;
    if (!form || !form.reportValidity()) {
      show("Enter a valid email address and a password of at least 8 characters.", true);
      return;
    }
    const email = String(document.getElementById("auth-email")?.value || "").trim().toLowerCase();
    const password = String(document.getElementById("auth-password")?.value || "");
    const config = window.SALONE_CONFIG || {};
    if (!/^https:\/\/.+\.supabase\.co$/.test(config.supabaseUrl || "") || !config.supabasePublishableKey) {
      show("Sign-in is not configured. The administrator must check the Supabase connection.", true);
      return;
    }
    running = true;
    if (button) { button.disabled = true; button.textContent = "Connecting…"; }
    show("Connecting securely to the sign-in service…");
    try {
      const load = import("https://esm.sh/@supabase/supabase-js@2.58.0");
      const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("The sign-in service did not respond within 20 seconds. Check your internet connection and try again.")), 20000));
      const { createClient } = await Promise.race([load, timeout]);
      const client = createClient(config.supabaseUrl, config.supabasePublishableKey);
      show("Checking your account…");
      const { error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      show("Sign-in successful. Opening your workspace…");
      window.location.replace(window.location.href);
    } catch (error) {
      let text = error && error.message ? error.message : "Sign-in could not be completed.";
      if (/invalid login credentials/i.test(text)) text = "Email or password is incorrect. Check your details or use Forgot password.";
      if (/failed to fetch|networkerror|load failed/i.test(text)) text = "Could not reach the secure sign-in service. Check your internet connection and try again.";
      show(text, true);
      running = false;
      if (button) { button.disabled = false; button.textContent = "Sign in"; }
    }
  }
  if (button) button.addEventListener("click", signIn, true);
  if (form) form.addEventListener("submit", signIn, true);
  window.addEventListener("error", event => {
    if (event.filename && /app\.js|dashboard\.js/.test(event.filename)) {
      const file = event.filename.split("/").pop() || "workspace script";
      const location = event.lineno ? " (line " + event.lineno + (event.colno ? ", column " + event.colno : "") + ")" : "";
      const detail = event.message || "Unknown JavaScript error";
      show("Workspace error: " + detail + " — " + file + location + ". The sign-in service remains separate.", true);
    }
  });
  window.addEventListener("unhandledrejection", event => {
    const reason = event.reason;
    const detail = reason && reason.message ? reason.message : String(reason || "Unknown asynchronous error");
    show("Workspace loading error: " + detail + ". The sign-in service remains separate.", true);
  });
})();