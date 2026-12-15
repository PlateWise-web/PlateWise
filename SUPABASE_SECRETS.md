# Supabase Secrets Setup for PlateWise AI Food Scanner

Add these secrets in your Supabase Dashboard → Project Settings → Edge Functions → Secrets:

## Required Secrets (at least one for the fallback chain to work)

| Secret Name | Provider | Get API Key From | Notes |
|-------------|----------|------------------|-------|
| `GROQ_API_KEY` | Groq (fastest, free tier) | https://console.groq.com/keys | **Recommended first** - llama-3.2-11b-vision-preview, very fast |
| `OPENROUTER_API_KEY` | OpenRouter (free models) | https://openrouter.ai/keys | Free tier includes google/gemini-2.0-flash-exp:free |
| `HF_API_KEY` | HuggingFace | https://huggingface.co/settings/tokens | llava-1.5-7b-hf vision model |
| `GOOGLE_AI_API_KEY` | Google AI Studio | https://aistudio.google.com/apikey | gemini-1.5-flash |

## Fallback Order

The Edge Function tries models in this order:
1. **Groq** (fastest, best free vision model)
2. **OpenRouter** (free Gemini 2.0 Flash)
3. **HuggingFace** (llava vision)
4. **Google AI** (Gemini 1.5 Flash)

At minimum, set **GROQ_API_KEY** for a working setup. Add more for redundancy.

## How to Set Secrets

### Via Supabase Dashboard
1. Go to your project in Supabase Dashboard
2. Navigate to **Edge Functions** → **Secrets**
3. Add each secret name/value pair

### Via CLI
```bash
supabase secrets set GROQ_API_KEY=your_groq_key
supabase secrets set OPENROUTER_API_KEY=your_openrouter_key
supabase secrets set HF_API_KEY=your_hf_key
supabase secrets set GOOGLE_AI_API_KEY=your_google_key
```

## Deploy the Edge Function

```bash
supabase functions deploy food-scan
```

## Verify It Works

Test the function:
```bash
curl -X POST https://your-project.supabase.co/functions/v1/food-scan \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"messages":[{"role":"user","content":"Say hello"}],"modelTier":"simple"}'
```

Should return JSON with `text` and `model` fields.