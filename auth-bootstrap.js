(() => {
  "use strict";
  // Authentication is handled only by the main app.js Supabase client.
  // This bootstrap file intentionally does not create a second client or
  // intercept sign-in events, avoiding competing browser session storage.
  //
  // This file is a classic (non-module) script loaded before app.js, so it
  // always runs even if the app.js module fails to load or parse. It also
  // carries the small page-chrome scripts that used to live as inline
  // <script> blocks / inline event-handler attributes in index.html: moving
  // them here lets the page ship a strict script-src Content-Security-Policy
  // with no 'unsafe-inline' exception.
  const message = document.getElementById("auth-message");
  const show = (text) => {
    if (!message) return;
    message.textContent = text;
    message.classList.add("is-error");
  };

  window.addEventListener("error", event => {
    if (event.filename && /app\.js|dashboard\.js/.test(event.filename)) {
      const file = event.filename.split("/").pop() || "workspace script";
      const location = event.lineno ? " (line " + event.lineno + (event.colno ? ", column " + event.colno : "") + ")" : "";
      show("Workspace error: " + (event.message || "Unknown JavaScript error") + " — " + file + location + ". The sign-in service remains separate.");
    }
  });

  window.addEventListener("unhandledrejection", event => {
    const reason = event.reason;
    const detail = reason && reason.message ? reason.message : String(reason || "Unknown asynchronous error");
    show("Workspace loading error: " + detail + ". The sign-in service remains separate.");
  });

  // Footer copyright year. Trivial, but kept external (rather than an inline
  // <script>) so the page needs no script-src 'unsafe-inline'/hash exception.
  const yearEl = document.getElementById("auth-year");
  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  const authForm = document.getElementById("auth-form");
  if (authForm) {
    // Fallback guard: if app.js has not yet bound its real submit handler
    // (authForm.dataset.authHandlerBound === "true", set in app.js), block
    // the native form POST — this app never submits to action="#" — and
    // tell the user instead of silently reloading the page.
    authForm.addEventListener("submit", event => {
      if (authForm.dataset.authHandlerBound !== "true") {
        event.preventDefault();
        show("The sign-in script did not initialize. Please reopen the app and contact the platform administrator if this continues.");
      }
    });
  }

  const authSubmit = document.getElementById("auth-submit");
  if (authSubmit) {
    // The button is intentionally type="button" (not type="submit") so a
    // page load that only got this far never submits the form by accident.
    // Once app.js has bound its handler, a click here asks the form itself
    // to submit, which runs through the real submit listener in app.js;
    // until then, it reports the same "script not loaded" condition.
    authSubmit.addEventListener("click", () => {
      if (authForm && authForm.dataset.authHandlerBound === "true") {
        authForm.requestSubmit(authSubmit);
      } else {
        show("The sign-in application script has not loaded. Check your connection and reopen this page. If the message remains, the administrator must repair the app loading issue.");
      }
    });
  }
})();
