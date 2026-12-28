const first = { id: "ws_1", name: "Private One", slug: "first-slug", logo: null };
const second = { id: "ws_2", name: "Private Two", slug: "second-slug", logo: null };
const slowLookup = new Promise((resolve) => process.once("message", resolve));
let lookups = 0;

globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname === "issuer.example") {
    return Response.json(
      url.pathname.endsWith("jwks") ? { keys: [JSON.parse(process.env.PUBLIC_JWK)] } : { issuer: url.origin },
    );
  }
  if (url.href === "https://ingest.usenotra.com/api/geo/ingest") {
    process.send({ body: init.body, lookups });
    return new Response(null, { status: 202 });
  }
  if (url.origin !== "https://api.example") throw new Error("Unexpected request");

  const headers = new Headers(init.headers);
  const token = headers.get("authorization").slice(7);
  const selection = headers.get("x-notra-organization-id");
  const legacy = token.startsWith("legacy-");
  const workspaces = token === "multi-key" || token === "legacy-multi-key" ? [first, second] : [first];
  const current = selection ? workspaces.find((w) => w.slug === selection || w.id === selection) : first;
  if (url.pathname === "/v1/me/workspaces") lookups++;
  if (token === "wrong-key") return Response.json({ error: "Invalid key" }, { status: 401 });
  if (!current) return Response.json({ error: "Workspace access revoked" }, { status: 403 });
  if (url.pathname === "/v1/me/credits") {
    return Response.json({ organization: current, credits: null });
  }
  if (token === "slow-key") {
    await slowLookup;
    throw new Error("Discovery unavailable");
  }
  const selectionRequired = !selection && workspaces.length > 1;
  return Response.json({
    currentWorkspace: current,
    selectionRequired: legacy ? undefined : selectionRequired,
    workspaces: workspaces.map((w) => ({
      ...w,
      status: "active",
      isCurrent: (legacy || !selectionRequired) && w === current,
    })),
    authentication: token.includes(".") ? { type: "oauth", accountId: "local_1", scopes: [] } : { type: "apiKey" },
  });
};

await import("../../build/http-server.js");
