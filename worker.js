
const APP_ORIGIN = "https://londekayndlovu-prog.github.io";

function cors(origin) {
  return {
    "Access-Control-Allow-Origin": APP_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS, GET",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
}

function reply(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...cors(origin)
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    // Handle browser preflight requests
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: cors(origin)
      });
    }

    // Check that the relay is online
    if (request.method === "GET" && url.pathname === "/") {
      return reply({
        service: "Poor Man's Kitchen AI relay",
        status: "online",
        endpoint: "POST /recipe",
        geminiKeyAvailable: Boolean(env.GEMINI_API_KEY)
      }, 200, origin);
    }

    // Only allow recipe requests from the app
    if (request.method !== "POST" || url.pathname !== "/recipe") {
      return reply({
        error: "Not found. Use POST /recipe."
      }, 404, origin);
    }

    if (origin && origin !== APP_ORIGIN) {
      return reply({
        error: "This app is not authorised to use the relay."
      }, 403, origin);
    }

    // Check that the Gemini key is available
    if (!env.GEMINI_API_KEY) {
      return reply({
        error: "The Gemini API key is not configured on the Worker."
      }, 503, origin);
    }

    // Read the app request
    let input;

    try {
      const raw = await request.text();

      if (raw.length > 12000) {
        return reply({ error: "Request is too large." }, 413, origin);
      }

      input = JSON.parse(raw);
    } catch {
      return reply({
        error: "Please send valid JSON."
      }, 400, origin);
    }

    const ingredients = String(input.ingredients || "")
      .trim()
      .slice(0, 4000);

    const mode = String(input.mode || "only").slice(0, 40);

    const extra = String(input.extra || "")
      .trim()
      .slice(0, 500);

    if (!ingredients) {
      return reply({
        error: "Please provide ingredients."
      }, 400, origin);
    }

    // Recipe preferences
    const modes = {
      only: "Use only what I have",
      buy: "I can buy 1-3 extras",
      cheap: "As cheap as possible",
      fancy: "Make it impressive",
      odd: "Unusual and creative",
      soon: "Use up leftovers"
    };

    // Instructions for the AI chef
    const prompt = `You are the chef inside a budget cooking app for South Africa. Invent ONE original, realistic recipe.

Ingredients available: ${ingredients}.

Assume salt, oil, pepper and water.

Goal: ${modes[mode] || modes.only}.

${extra ? "Extra request: " + extra : ""}

Use South African terms, metric measures and prices in Rand (R). Only use listed ingredients; any extra purchase must be named in "extras".

Give sensible quantities and food-safety advice (cook poultry and mince through; chill leftovers within 2 hours).

Return one JSON object with exactly these fields:

{"name":"creative name","desc":"one short sentence","meal":"breakfast|lunch|dinner|snack|dessert|drinks","prep":10,"cook":20,"serves":2,"cost":30,"diff":"easy|medium","ing":[["ingredient",1,"unit"]],"steps":["step"],"subs":"suggested substitutions","tips":"flavour tips","storage":"storage and leftover ideas","extras":"extra ingredients to buy or none","macros":{"kcal":500,"protein":20,"carbs":50,"fat":15}}.

Macros are estimates per serving. Do not include markdown or text outside the JSON.`;

    // Send request to Gemini
    try {
      const api = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": env.GEMINI_API_KEY
          },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [{ text: prompt }]
              }
            ],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.8
            }
          })
        }
      );

      if (api.status === 429) {
        return reply({
          error: "The free AI limit has been reached. Please try again later."
        }, 429, origin);
      }

      if (!api.ok) {
        const detail = await api.text();

        console.error(
          "Gemini request failed:",
          api.status,
          detail.slice(0, 1000)
        );

        return reply({
          error: "The AI service could not complete the request. Please try again later."
        }, 502, origin);
      }

      const result = await api.json();

      const aiText = result.candidates?.[0]?.content?.parts
        ?.map(part => part.text || "")
        .join("")
        .trim();

      if (!aiText) {
        return reply({
          error: "The AI service returned an empty response."
        }, 502, origin);
      }

      const recipe = JSON.parse(aiText);

      if (
        !recipe.name ||
        !Array.isArray(recipe.ing) ||
        !Array.isArray(recipe.steps)
      ) {
        return reply({
          error: "The AI service returned an incomplete recipe. Please try again."
        }, 502, origin);
      }

      return reply({ recipe }, 200, origin);

    } catch (error) {
      console.error(
        "Relay error:",
        error?.message || String(error)
      );

      return reply({
        error: "The AI service returned an unreadable response. Please try again."
      }, 502, origin);
    }
  }
};
