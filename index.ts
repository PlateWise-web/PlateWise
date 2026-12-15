import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: cors });

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
);

interface ModelConfig {
  name: string;
  endpoint: string;
  apiKeyEnv: string;
  model: string;
  supportsImages: boolean;
}

const MODELS: ModelConfig[] = [
  {
    name: "groq",
    endpoint: "https://api.groq.com/openai/v1/chat/completions",
    apiKeyEnv: "GROQ_API_KEY",
    model: "llama-3.2-11b-vision-preview",
    supportsImages: true,
  },
  {
    name: "openrouter",
    endpoint: "https://openrouter.ai/api/v1/chat/completions",
    apiKeyEnv: "OPENROUTER_API_KEY",
    model: "google/gemini-2.0-flash-exp:free",
    supportsImages: true,
  },
  {
    name: "huggingface",
    endpoint: "https://api-inference.huggingface.co/models/llava-hf/llava-1.5-7b-hf",
    apiKeyEnv: "HF_API_KEY",
    model: "llava-hf/llava-1.5-7b-hf",
    supportsImages: true,
  },
  {
    name: "google-ai",
    endpoint: "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent",
    apiKeyEnv: "GOOGLE_AI_API_KEY",
    model: "gemini-1.5-flash",
    supportsImages: true,
  },
];

async function callModel(model: ModelConfig, messages: any[], imageBase64?: string) {
  const apiKey = Deno.env.get(model.apiKeyEnv);
  if (!apiKey) {
    throw new Error(`${model.name} API key not configured`);
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  let body: any;

  switch (model.name) {
    case "groq":
    case "openrouter":
      headers["Authorization"] = `Bearer ${apiKey}`;
      body = {
        model: model.model,
        messages: messages.map((m) => ({
          role: m.role,
          content: m.role === "user" && imageBase64
            ? [
                { type: "text", text: m.content },
                { type: "image_url", image_url: { url: `data:image/jpeg;base64,${imageBase64}` } },
              ]
            : m.content,
        })),
        max_tokens: 1000,
        temperature: 0.1,
      };
      break;

    case "huggingface":
      headers["Authorization"] = `Bearer ${apiKey}`;
      body = {
        inputs: {
          text: messages.find((m) => m.role === "user")?.content || "",
          image: imageBase64,
        },
        parameters: { max_new_tokens: 500, temperature: 0.1 },
      };
      break;

    case "google-ai":
      headers["x-goog-api-key"] = apiKey;
      const userMsg = messages.find((m) => m.role === "user");
      body = {
        contents: [
          {
            parts: [
              { text: userMsg?.content || "" },
              ...(imageBase64 ? [{ inline_data: { mime_type: "image/jpeg", data: imageBase64 } }] : []),
            ],
          },
        ],
        generationConfig: { maxOutputTokens: 1000, temperature: 0.1 },
      };
      break;
  }

  const response = await fetch(model.endpoint, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`${model.name} error: ${response.status} ${err}`);
  }

  const data = await response.json();

  let text = "";
  switch (model.name) {
    case "groq":
    case "openrouter":
      text = data.choices?.[0]?.message?.content || "";
      break;
    case "huggingface":
      text = data[0]?.generated_text || data.generated_text || JSON.stringify(data);
      break;
    case "google-ai":
      text = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
      break;
  }

  return { text, model: model.name };
}

async function tryModels(messages: any[], imageBase64?: string) {
  const imageModels = MODELS.filter((m) => m.supportsImages === (!!imageBase64));

  for (const model of imageModels) {
    try {
      const result = await callModel(model, messages, imageBase64);
      if (result.text?.trim()) {
        return result;
      }
    } catch (e) {
      console.warn(`${model.name} failed:`, e.message);
      continue;
    }
  }

  throw new Error("All AI models failed");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });

  const jwt = req.headers.get("authorization")?.replace("Bearer ", "") ?? "";
  const { data } = await admin.auth.getUser(jwt);
  const user = data.user;

  if (!user) {
    return json({ error: "unauthorized" }, 401);
  }

  try {
    const body = await req.json();
    const { messages, image, modelTier } = body;

    if (!messages || !Array.isArray(messages)) {
      return json({ error: "messages array required" }, 400);
    }

    const result = await tryModels(messages, image);

    return json({
      text: result.text,
      model: result.model,
    });
  } catch (e) {
    console.error("food-scan error:", e);
    return json({ error: e.message || "Internal error" }, 500);
  }
});