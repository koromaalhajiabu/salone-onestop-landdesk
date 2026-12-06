// Runs only in browsers old enough not to support <script type="module">, i.e. they
// would never have run app.js anyway. Kept as an external file (not an inline
// <script nomodule>) so the page can ship a script-src Content-Security-Policy with
// no 'unsafe-inline' exception.
document.body.innerHTML = "<p>This app needs a modern browser with JavaScript modules enabled.</p>";
