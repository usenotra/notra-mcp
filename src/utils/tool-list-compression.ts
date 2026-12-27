import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { Context } from "hono";

const gzipAsync = promisify(gzip);

function acceptsGzip(header: string | undefined) {
  if (!header) return false;
  const qualities = new Map<string, number>();
  for (const entry of header.toLowerCase().split(",")) {
    const [name, ...params] = entry.split(";").map((field) => field.trim());
    const q = params.length === 0 ? "1" : /^q\s*=\s*(0(?:\.\d{0,3})?|1(?:\.0{0,3})?)$/.exec(params.join(";"))?.[1];
    qualities.set(name, Math.min(qualities.get(name) ?? 1, Number(q ?? 0)));
  }
  const gzip = qualities.get("gzip") ?? qualities.get("*") ?? 0;
  return gzip > 0 && gzip >= (qualities.get("identity") ?? 0);
}

export async function compressToolList(c: Context) {
  const { body, headers, status, statusText } = c.res;
  if (status !== 200 || !body || headers.has("content-encoding") || headers.has("content-range")) return;
  headers.append("Vary", "Accept-Encoding");
  if (!acceptsGzip(c.req.header("accept-encoding"))) return;
  if (/(?:^|,)\s*no-transform\s*(?:,|$)/i.test(c.req.header("cache-control") ?? "")) return;
  const bytes = await c.res.arrayBuffer();
  const encoded = await gzipAsync(bytes, { level: 2 }).catch(() => undefined);
  if (encoded && encoded.byteLength < bytes.byteLength) {
    headers.delete("content-length");
    headers.set("content-encoding", "gzip");
    c.res = new Response(encoded, { headers, status, statusText });
  } else {
    c.res = new Response(bytes, { headers, status, statusText });
  }
}
