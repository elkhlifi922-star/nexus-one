/**
 * Runtime checks: the project is loaded in a real, sandboxed frame with its own
 * scripts, then observed. This is the difference between "the files look
 * structurally valid" (structure checks) and "the page actually runs".
 *
 * Each returned check carries `kind: "runtime"` so the workspace can show the
 * two test layers apart instead of mixing them.
 */

const PROBE = `<script>
  window.__nexusProbe = { errors: [] };
  window.addEventListener("error", function (event) {
    window.__nexusProbe.errors.push(String(event.message || "A script failed"));
  });
  window.addEventListener("unhandledrejection", function () {
    window.__nexusProbe.errors.push("An unhandled promise rejection occurred");
  });
</script>`;

function withProbe(html) {
  if (html.includes("</head>")) return html.replace("</head>", `${PROBE}</head>`);
  return `${PROBE}${html}`;
}

export function runFunctionalChecks(html, { waitMs = 900 } = {}) {
  return new Promise((resolve) => {
    const checks = [];
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts allow-same-origin");
    frame.setAttribute("title", "Functional test surface");
    frame.style.cssText = "position:fixed;left:-10000px;top:0;width:1024px;height:768px;border:0;visibility:hidden";
    frame.srcdoc = withProbe(html);

    const finish = () => {
      try {
        const doc = frame.contentDocument;
        const win = frame.contentWindow;
        if (!doc || !win) {
          checks.push({ severity: "error", kind: "runtime", message: "The page could not be loaded", detail: "The test frame stayed empty." });
          return resolve(checks);
        }

        const errors = win.__nexusProbe?.errors ?? [];
        errors.slice(0, 4).forEach((message) => {
          checks.push({ severity: "error", kind: "runtime", message: "A script failed while running", detail: message });
        });

        const text = (doc.body?.innerText ?? "").trim();
        if (text.length < 20) {
          checks.push({
            severity: "error",
            kind: "runtime",
            message: "The page rendered no visible content",
            detail: "The document loaded but nothing readable reached the screen.",
          });
        }

        const interactive = doc.querySelectorAll("a[href], button, input, select, textarea").length;
        const images = Array.from(doc.querySelectorAll("img"));
        const missingAlt = images.filter((img) => !img.getAttribute("alt")).length;

        if (missingAlt > 0) {
          checks.push({
            severity: "warning",
            kind: "runtime",
            message: `${missingAlt} image${missingAlt === 1 ? "" : "s"} without alt text`,
            detail: "Screen readers and search engines cannot describe those images.",
          });
        }

        if (!errors.length && text.length >= 20) {
          checks.push({
            severity: "pass",
            kind: "runtime",
            message: "The page runs without errors",
            detail: `${interactive} interactive element${interactive === 1 ? "" : "s"} rendered, scripts ran with no exceptions.`,
          });
        }
      } finally {
        frame.remove();
        resolve(checks);
      }
    };

    frame.onload = () => setTimeout(finish, waitMs);
    document.body.appendChild(frame);
    setTimeout(finish, waitMs + 2500);
  });
}