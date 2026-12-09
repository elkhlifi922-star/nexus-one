/**
 * Starter project scaffold.
 *
 * This is what "Start building" produces today: a real, editable project with
 * three files derived from the owner's description. AI generation of the first
 * version belongs to the Creator engine, which is not connected yet — the
 * workspace marks the project as a scaffold instead of pretending otherwise.
 */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function projectNameFromPrompt(prompt) {
  const cleaned = String(prompt ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return "Untitled project";
  const name = cleaned.split(" ").slice(0, 6).join(" ").replace(/[.,;:!?]+$/, "");
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function buildStarterFiles({ prompt, type }) {
  const title = projectNameFromPrompt(prompt);
  const description = String(prompt ?? "").trim() || "A new project.";
  const isApp = type === "webapp";

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <link rel="stylesheet" href="styles.css" />
  </head>
  <body>
    <header class="bar">
      <span class="brand">${escapeHtml(title)}</span>
      <a class="link" href="#contact">Contact</a>
    </header>

    <main>
      <section class="hero">
        <span class="eyebrow">${isApp ? "Web application" : "Website"}</span>
        <h1>${isApp ? "Your business, one simple workspace." : "Your business, in its best light."}</h1>
        <p class="brief">${escapeHtml(description)}</p>
        <a class="cta" href="#contact">Get started</a>
      </section>

      <section class="cards">
        <article class="card">
          <h2>A clear offer</h2>
          <p>One sentence that tells a visitor exactly what you do and who it is for.</p>
        </article>
        <article class="card">
          <h2>Proof that it works</h2>
          <p>A short result, a client quote or a number that makes the promise believable.</p>
        </article>
        <article class="card">
          <h2>An easy next step</h2>
          <p>One obvious action: book a call, buy a product, or send a message.</p>
        </article>
      </section>
    </main>

    <footer class="foot" id="contact">
      <p>${escapeHtml(title)} · Built with NEXUS ONE</p>
    </footer>

    <script src="app.js"></script>
  </body>
</html>`;

  const css = `:root {
  --bg: #f7f8fc;
  --surface: #ffffff;
  --ink: #263247;
  --muted: #8993a5;
  --line: #e8ecf3;
}

* { box-sizing: border-box; }

body {
  margin: 0;
  background: var(--bg);
  color: var(--ink);
  font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  -webkit-font-smoothing: antialiased;
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  max-width: 960px;
  margin: 0 auto;
  padding: 22px 24px;
}

.brand { font-weight: 800; letter-spacing: -0.01em; }

.link {
  color: var(--muted);
  text-decoration: none;
  font-size: 13px;
  font-weight: 600;
}

.hero {
  max-width: 760px;
  margin: 0 auto;
  padding: 64px 24px 48px;
  text-align: center;
}

.eyebrow {
  display: inline-block;
  font-size: 10px;
  letter-spacing: 0.2em;
  text-transform: uppercase;
  color: var(--muted);
  border: 1px solid var(--line);
  background: var(--surface);
  border-radius: 999px;
  padding: 7px 14px;
}

h1 {
  font-size: clamp(32px, 5vw, 52px);
  line-height: 1.08;
  letter-spacing: -0.02em;
  margin: 22px 0 0;
}

.brief {
  margin: 18px auto 0;
  max-width: 560px;
  color: var(--muted);
  line-height: 1.7;
  font-size: 15px;
}

.cta {
  display: inline-block;
  margin-top: 28px;
  padding: 14px 26px;
  border-radius: 12px;
  background: linear-gradient(135deg, #3978f6, #8b7cf6);
  color: #fff;
  font-weight: 600;
  font-size: 14px;
  text-decoration: none;
  box-shadow: 0 14px 30px -16px rgba(57, 120, 246, 0.9);
}

.cards {
  max-width: 960px;
  margin: 0 auto;
  padding: 8px 24px 72px;
  display: grid;
  gap: 16px;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
}

.card {
  background: var(--surface);
  border: 1px solid var(--line);
  border-radius: 18px;
  padding: 22px;
  box-shadow: 0 10px 30px -24px rgba(38, 50, 71, 0.4);
}

.card h2 { font-size: 15px; margin: 0 0 8px; }

.card p {
  margin: 0;
  color: var(--muted);
  font-size: 13.5px;
  line-height: 1.65;
}

.foot {
  border-top: 1px solid var(--line);
  padding: 26px 24px;
  text-align: center;
  color: var(--muted);
  font-size: 12px;
}
`;

  const js = `// ${title} — starter script
document.querySelectorAll('a[href="#contact"]').forEach((link) => {
  link.addEventListener("click", () => {
    const footer = document.querySelector("#contact");
    if (footer) footer.scrollIntoView({ behavior: "smooth" });
  });
});
`;

  return [
    { path: "index.html", language: "html", content: html },
    { path: "styles.css", language: "css", content: css },
    { path: "app.js", language: "javascript", content: js },
  ];
}