/**
 * Adds a cache-busting version query to the generated EFB template.
 *
 * The mach "react" simulator package regenerates
 * html_ui/Pages/VCockpit/Instruments/b74s/efb/template.html on every build.
 * MSFS caches HTML/JS per URL at flight load, so a rebuilt EFB bundle could
 * otherwise keep executing the old script. A per-build query forces a fresh
 * fetch on the next flight/package load.
 */
const fs = require("fs");
const path = require("path");

const templatePath = path.join(
    __dirname,
    "..",
    "salty-747",
    "html_ui",
    "Pages",
    "VCockpit",
    "Instruments",
    "b74s",
    "efb",
    "template.html"
);

if (!fs.existsSync(templatePath)) {
    console.warn(`[patch-efb-template] not found: ${templatePath}`);
    process.exit(0);
}

const version = Date.now().toString(36);
let html = fs.readFileSync(templatePath, "utf8");
html = html.replace(/(\/b74s\/efb\/template\.js)(\?[^"]*)?(")/, `$1?v=${version}$3`);
fs.writeFileSync(templatePath, html);
console.log(`[patch-efb-template] template.js?v=${version}`);
