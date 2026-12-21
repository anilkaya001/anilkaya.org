export const NDJSON = "application/x-ndjson";

export function stepStream(run, { ctx = null, onError = () => ({ code: "internal", message: "The answer could not be finished." }) } = {}) {
  const { readable, writable } = new TransformStream(), writer = writable.getWriter(), enc = new TextEncoder();
  let open = true;
  const line = (o) => (open ? writer.write(enc.encode(JSON.stringify(o) + "\n")).catch(() => { open = false; }) : null);
  const work = (async () => {
    try {
      const body = await run((o) => { line({ step: "views", ...o }); });
      line({ step: "answer", ...body });
    } catch (error) {
      line({ step: "error", error: onError(error) });
    } finally {
      await writer.close().catch(() => {});
    }
  })();
  if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(work);
  return new Response(readable, { status: 200, headers: { "Content-Type": NDJSON + "; charset=utf-8", "Cache-Control": "no-store" } });
}
