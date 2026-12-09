/**
 * Turns project files into a single document the preview iframe can render.
 * Local stylesheet and script references are inlined, because a sandboxed
 * srcdoc frame cannot load sibling files.
 */

function stripLocalAssets(html) {
  return html
    .replace(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi, "")
    .replace(/<script[^>]+src=["'][^"']*["'][^>]*>\s*<\/script>/gi, "");
}

export function buildPreviewDocument(files = []) {
  const htmlFile = files.find((file) => file.path === "index.html") ?? files.find((file) => file.path.endsWith(".html"));

  if (!htmlFile) {
    return `<!doctype html><html><body style="margin:0;display:grid;place-items:center;height:100vh;background:#f7f8fc;font-family:ui-sans-serif,system-ui;color:#8993a5;font-size:13px">No HTML file in this project yet.</body></html>`;
  }

  const css = files
    .filter((file) => file.path.endsWith(".css"))
    .map((file) => `/* ${file.path} */\n${file.content}`)
    .join("\n\n");

  const js = files
    .filter((file) => file.path.endsWith(".js"))
    .map((file) => `// ${file.path}\n${file.content}`)
    .join("\n\n");

  let document = stripLocalAssets(htmlFile.content || "");

  const styleTag = css ? `<style>\n${css}\n</style>` : "";
  const scriptTag = js ? `<script>\n${js}\n</script>` : "";

  document = document.includes("</head>")
    ? document.replace("</head>", `${styleTag}\n</head>`)
    : `${styleTag}\n${document}`;

  document = document.includes("</body>")
    ? document.replace("</body>", `${scriptTag}\n</body>`)
    : `${document}\n${scriptTag}`;

  return document;
}

/**
 * Real checks the workspace can run without an external engine: file presence,
 * local asset references and basic HTML balance.
 */
export function runProjectChecks(files = []) {
  const checks = [];
  const htmlFile = files.find((file) => file.path === "index.html");
  const paths = files.map((file) => file.path);

  if (!htmlFile) {
    checks.push({
      severity: "error",
      message: "No index.html",
      detail: "A project needs an index.html to preview and publish.",
    });
  } else {
    const html = htmlFile.content || "";

    if (!/<title>[^<]*<\/title>/i.test(html)) {
      checks.push({
        severity: "warning",
        message: "Missing page title",
        detail: "Add a <title> so browsers and search results show your business name.",
      });
    }

    const referenced = [...html.matchAll(/(?:href|src)=["']([^"']+)["']/gi)]
      .map((match) => match[1])
      .filter((value) => !/^(https?:|mailto:|tel:|#|\/\/)/i.test(value));

    referenced.forEach((reference) => {
      if (!paths.includes(reference.replace(/^\.\//, ""))) {
        checks.push({
          severity: "warning",
          message: `Missing file: ${reference}`,
          detail: "The page points to a file that is not in the project.",
        });
      }
    });

    ["div", "section", "main", "body", "html"].forEach((tag) => {
      const open = (html.match(new RegExp(`<${tag}[\\s>]`, "gi")) || []).length;
      const close = (html.match(new RegExp(`</${tag}>`, "gi")) || []).length;
      if (open !== close) {
        checks.push({
          severity: "error",
          message: `Unbalanced <${tag}> tags`,
          detail: `${open} opening and ${close} closing tags found.`,
        });
      }
    });

    if (!checks.length) {
      checks.push({
        severity: "pass",
        message: "Structure looks good",
        detail: "Files are present, references resolve and the page structure is balanced.",
      });
    }
  }

  return checks;
}