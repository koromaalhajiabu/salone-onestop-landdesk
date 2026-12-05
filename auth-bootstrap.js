(() => {
  "use strict";
  // Authentication is handled only by the main app.js Supabase client.
  // This bootstrap file intentionally does not create a second client or
  // intercept sign-in events, avoiding competing browser session storage.
  const message = document.getElementById("auth-message");
  const show = (text) => {
    if (!message) return;
    message.textContent = text;
    message.style.color = "#a93832";
  };

  window.addEventListener("error", event => {
    if (event.filename && /app\\.js|dashboard\\.js/.test(event.filename)) {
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
})();
