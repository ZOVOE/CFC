const TARGET_BASE = "http://zr.nexengage.org:8080";

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "keep-alive",
  "proxy-authenticate",
  "proxy-authorization",
  "te",
  "trailer",
  "transfer-encoding",
  "upgrade",
  "forwarded",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
  "content-length",
  "expect"
]);

export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      const targetUrl = TARGET_BASE + url.pathname + url.search;

      const headers = new Headers();
      let clientIp = null;

      for (const [key, value] of request.headers) {
        const k = key.toLowerCase();

        if (STRIP_HEADERS.has(k)) continue;
        if (k.startsWith("cf-")) continue;

        if (k === "x-real-ip") {
          clientIp = value;
          continue;
        }
        if (k === "x-forwarded-for") {
          if (!clientIp) clientIp = value.split(",")[0].trim();
          continue;
        }

        headers.set(key, value);
      }

      if (clientIp) {
        headers.set("x-forwarded-for", clientIp);
        headers.set("x-real-ip", clientIp);
      }

      headers.set("connection", "keep-alive");

      const method = request.method;
      const hasBody = method !== "GET" && method !== "HEAD" && method !== "OPTIONS";

      const upstreamResp = await fetch(targetUrl, {
        method,
        headers,
        body: hasBody ? request.body : undefined,
        redirect: "manual"
      });

      const respHeaders = new Headers();
      for (const [k, v] of upstreamResp.headers) {
        const lk = k.toLowerCase();
        if (lk === "content-encoding") continue;
        if (lk === "transfer-encoding") continue;
        if (lk === "server") continue;
        respHeaders.set(k, v);
      }

      respHeaders.set("server", "nginx");
      respHeaders.set("cache-control", "no-store");

      return new Response(upstreamResp.body, {
        status: upstreamResp.status,
        statusText: upstreamResp.statusText,
        headers: respHeaders
      });
    } catch (err) {
      return new Response("Bad Gateway: " + err.message, {
        status: 502,
        headers: { "content-type": "text/plain" }
      });
    }
  }
};
