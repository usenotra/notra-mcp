import type { Context, Next } from "hono";
import { MCP_HOSTED_URL } from "../constants/http.js";
import { SERVER_WEBSITE_URL } from "../constants/server.js";

// apps/web builds this entry from the same React components as /mcp.
// Keep the connection details usable even when the website is unavailable.
const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Connect to the Notra MCP server</title>
    <base href="${SERVER_WEBSITE_URL}/">
    <link rel="canonical" href="/mcp">
    <link rel="icon" href="/favicon.svg">
    <link rel="preconnect" href="${SERVER_WEBSITE_URL}">
    <link rel="preload" href="/mcp-embed/inter-core.woff2" as="font" type="font/woff2" crossorigin>
    <style>
      html { color-scheme: light; background: white }
      html.dark { color-scheme: dark; background: hsl(233 7% 8%) }
      .loading #fallback { display: none }
    </style>
    <script>
      // Match the website's ThemeProvider before the first paint.
      const root = document.documentElement;
      let theme;
      try { theme = localStorage.getItem("notra-system-theme"); } catch {}
      root.classList.toggle("dark", theme === "dark" ||
        (theme !== "light" && matchMedia("(prefers-color-scheme: dark)").matches));
      root.classList.add("loading");
      function showFallback() { root.classList.remove("loading"); }
      setTimeout(showFallback, 5000);
    </script>
    <link rel="stylesheet" href="/mcp-embed/connect.css">
    <script defer src="/mcp-embed/connect.js" onerror="showFallback()"></script>
  </head>
  <body>
    <main id="notra-mcp">
      <section id="fallback">
        <h1>Notra MCP server</h1>
        <p>Server URL <code>${MCP_HOSTED_URL}</code></p>
        <p>VS Code and clients with limited tool slots <code>${MCP_HOSTED_URL}?toolsets=coding</code></p>
        <pre>claude mcp add --transport http notra ${MCP_HOSTED_URL}
codex mcp add notra --url ${MCP_HOSTED_URL}</pre>
        <a href="/mcp">View all clients and setup guides</a>
      </section>
    </main>
  </body>
</html>`;

export async function landingPage(c: Context, next: Next) {
  if (c.req.method !== "GET" && c.req.method !== "HEAD") return next();

  // Match mcp-use's public HTML navigation rule. Wildcards alone are MCP traffic.
  const acceptsHtml = c.req
    .header("accept")
    ?.split(",")
    .some((range) => {
      const [type, ...params] = range.split(";");
      return type.trim().toLowerCase() === "text/html" && !params.some((p) => /^\s*q\s*=\s*0(?:\.0*)?\s*$/i.test(p));
    });
  if (!acceptsHtml) return next();

  c.header("Vary", "Accept");
  c.header("Cache-Control", "no-store");
  return c.html(page);
}
