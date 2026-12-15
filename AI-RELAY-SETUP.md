# Poor Man's Kitchen — AI relay

This Worker keeps the Gemini API key on Cloudflare. Never put the key in `index.html`, GitHub, or a public file.

## 1. Deploy the Worker

From the repository root, run:

```bash
npx wrangler deploy
```

The Worker service name is `poor-mans-kitchen-ai`. Cloudflare will show its deployed `.workers.dev` address.

## 2. Add the Gemini secret

In Cloudflare, open **Workers & Pages → poor-mans-kitchen-ai → Settings → Variables and Secrets**.
Add a secret named exactly:

```
GEMINI_API_KEY
```

Paste the key from Google AI Studio into the secret value and save. Do not share the key.

If the secret was already added to a different Cloudflare project/Worker, it does not automatically carry over: add it to this Worker too.

## 3. Check the Worker

Open the Worker base URL in a browser. It should return JSON showing the service is online and that the recipe endpoint is `POST /recipe`.

## 4. Connect the app

After the Worker has deployed and passed the health check, set `RELAY_URL` in `index.html` to the full Worker URL ending in `/recipe`, for example:

```js
const RELAY_URL = 'https://poor-mans-kitchen-ai.YOUR-ACCOUNT.workers.dev/recipe';
```

Use the exact hostname Cloudflare gives you. Do not guess the account subdomain.

## Notes

- The relay accepts requests from the published GitHub Pages app origin.
- It uses the Gemini 2.5 Flash API and returns the `{ recipe }` structure expected by the app.
- The Gemini API key is read from the Worker secret at runtime.
- Before making the app public, add appropriate abuse protection and monitor provider quotas and costs.
