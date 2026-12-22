const KEY = Deno.env.get("ZHIPU_API_KEY") || "";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
function json(obj: unknown, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  if (url.pathname === "/" || url.pathname === "/health") return json({ ok: true, service: "photo-english-proxy" });
  if (url.pathname !== "/recognize" || req.method !== "POST") return json({ error: "not found" }, 404);
  if (!KEY) return json({ error: "key not configured" }, 500);
  let body: { image?: string };
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const image = body.image || "";
  if (!image.startsWith("data:image/") || image.length > 2_500_000) return json({ error: "bad image" }, 400);
  const prompt = "Identify 6 to 10 concrete everyday objects in this photo for an English learner. " +
    "Return ONLY a JSON array, each item: {\"en\":\"english word\",\"zh\":\"中文\",\"phon\":\"/phonetic/\",\"ex\":\"simple english example\",\"exzh\":\"例句中文\",\"x\":0-100 center x percent,\"y\":0-100 center y percent}. No markdown, no explanation.";
  for (const model of ["glm-4v-flash", "glm-4.6v-flash"]) {
    try {
      const r = await fetch("https://open.bigmodel.cn/api/paas/v4/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Authorization": "Bearer " + KEY },
        body: JSON.stringify({ model, temperature: 0.2, messages: [{ role: "user", content: [
          { type: "image_url", image_url: { url: image } },
          { type: "text", text: prompt }] }] }),
        signal: AbortSignal.timeout(45000),
      });
      if (!r.ok) continue;
      const data = await r.json();
      const text = data?.choices?.[0]?.message?.content || "";
      const m = text.match(/\[[\s\S]*\]/);
      if (!m) continue;
      const words = JSON.parse(m[0]);
      if (Array.isArray(words) && words.length) return json({ words, model });
    } catch { /* try next model */ }
  }
  return json({ error: "cloud recognize failed" }, 502);
});
