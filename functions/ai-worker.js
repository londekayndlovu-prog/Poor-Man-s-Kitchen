/**
 * Poor Man's Kitchen — AI relay for Cloudflare Workers
 * Store GEMINI_API_KEY as a Worker secret. Never put it in the website.
 */
const ALLOWED_ORIGIN = "https://londekayndlovu-prog.github.io";
const MODEL = "gemini-3.1-flash-lite";

function cors(origin) {
  const allowed = origin === ALLOWED_ORIGIN ? origin : ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function json(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cors(origin) }
  });
}

async function askGemini(prompt, env, maxOutputTokens = 1800) {
  if (!env.GEMINI_API_KEY) throw new Error("The AI service is not configured yet.");
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": env.GEMINI_API_KEY
    },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.7, maxOutputTokens }
    })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    console.error("Gemini API error", response.status, data?.error?.message || "");
    throw new Error(response.status === 429
      ? "The AI chef is busy or the free usage limit has been reached. Please try again later."
      : "The AI chef couldn't complete that request. Please try again.");
  }
  const text = data?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("").trim();
  if (!text) throw new Error("The AI chef returned an empty response. Please try again.");
  return text;
}

function recipePrompt(body) {
  const ingredients = Array.isArray(body.ingredients) ? body.ingredients.slice(0, 40).join(", ") : "";
  const mode = String(body.mode || "any").slice(0, 80);
  const extra = String(body.extra || "").slice(0, 500);
  return `You are the friendly, practical AI chef for Poor Man's Kitchen, a South African budget cooking app.
Create one realistic recipe using these available ingredients: ${ingredients || "common affordable pantry ingredients"}.
Meal preference: ${mode}. Extra request: ${extra || "none"}.
Use South African context, affordable ingredients, prices in ZAR (R), metric measurements, and sensible food-safety guidance. Do not assume expensive or unusual ingredients. Be honest about estimated costs.
Return ONLY valid JSON, with exactly these fields:
{"name":"string","desc":"string","meal":"string","prep":"string","cook":"string","serves":"string","cost":"string","diff":"string","ing":["string"],"steps":["string"],"subs":["string"],"tips":["string"],"storage":"string","extras":["string"],"macros":"string"}
Keep instructions clear and practical. No markdown fences or text outside the JSON.`;
}

function chatPrompt(body) {
  const message = String(body.message || "").trim().slice(0, 1500);
  const context = body.context && typeof body.context === "object"
    ? JSON.stringify(body.context).slice(0, 2500)
    : "No additional app context supplied.";
  return `You are the helpful, cheerful cooking assistant inside Poor Man's Kitchen, a South African budget cooking app.
Help with practical cooking questions, ingredient substitutions, using leftovers, meal planning, food budgeting and cooking techniques.
Prefer affordable South African ingredients, metric measurements and prices in rand when relevant. Be warm, concise and encouraging. Never invent that an ingredient is available; ask if essential details are missing. Give safe food handling advice. Do not provide medical or dietary treatment advice.
App context: ${context}
User's question: ${message}
Answer in plain text, with short paragraphs or bullets where useful.`;
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors(origin) });
    }
    if (origin && origin !== ALLOWED_ORIGIN) return json({ error: "Origin not allowed." }, 403, origin);
    if (request.method !== "POST") return json({ error: "Use POST for AI requests." }, 405, origin);

    const url = new URL(request.url);
    const isChat = url.pathname.endsWith("/chat");
    const isRecipe = url.pathname.endsWith("/recipe") || url.pathname === "/";
    if (!isChat && !isRecipe) return json({ error: "Unknown AI endpoint." }, 404, origin);

    try {
      const body = await request.json();
      if (isChat && !String(body.message || "").trim()) {
        return json({ error: "Please enter a question first." }, 400, origin);
      }
      const prompt = isChat ? chatPrompt(body) : recipePrompt(body);
      const answer = await askGemini(prompt, env, isChat ? 900 : 1800);
      if (isChat) return json({ reply: answer }, 200, origin);

      const cleaned = answer.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
      let recipe;
      try { recipe = JSON.parse(cleaned); }
      catch { throw new Error("The AI chef returned an unexpected recipe format. Please try again."); }
      if (!recipe || typeof recipe !== "object" || !recipe.name || !Array.isArray(recipe.ing) || !Array.isArray(recipe.steps)) {
        throw new Error("The AI chef returned an incomplete recipe. Please try again.");
      }
      return json({ recipe }, 200, origin);
    } catch (error) {
      const status = error instanceof SyntaxError ? 400 : 502;
      return json({ error: error.message || "Something went wrong. Please try again." }, status, origin);
    }
  }
};
