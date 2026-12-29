# Stellar Pilot

**Payments, powered by intelligence.** A payment assistant for Stellar Testnet: describe a payment in plain words, review it, and approve it in Freighter.

## How to run

Requires Node.js 22.12+ and a desktop browser with [Freighter](https://freighter.app).

```bash
npm install
npm run dev      # http://localhost:5173
```

## Testnet setup and wallet connection

1. Install Freighter, create a **new test wallet**, and switch its network to **Test Net**.
2. Open the app and click **Connect Wallet**.
3. New account? Click **Fund it with Friendbot**, then **Refresh**.
4. Try `Send 5 XLM to G…` using a second Testnet address. Check the details, then **Approve & Sign**.
5. For USDC: click **Add USDC** (approve the trustline), then get test USDC from https://faucet.circle.com (Stellar Testnet). The recipient also needs the trustline.

Commands: `Send 10 USDC to G… memo invoice 4`, `How much XLM do I have?`, `Show my recent transactions`.

## Development

| Command | Purpose |
|---|---|
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (parser, amounts, transaction building; Horizon mocked) |
| `npm run build` | Production build in `dist/` |
| `npm run testnet:proof` | Sends real Testnet transactions with the app's payment code and writes `docs/EVIDENCE.md` |

Browser test (simulated wallet and Horizon, needs Playwright's Chromium: `npx playwright install chromium`):

```bash
npx vite build --mode e2e
npx vite preview --mode e2e --port 4180   # keep running
node tests/e2e.mjs                        # in a second terminal
```

## Deploy

Vercel: import the repo with the Vite preset. `api/parse.ts` becomes the AI endpoint. Any static host also works without AI.

## Optional AI

The built-in parser handles the main workflow. To add an AI fallback for phrasing it does not recognise, copy `.env.example` to `.env.local`, set `VITE_AI_ENABLED=true` and `ANTHROPIC_API_KEY`. The AI only classifies intent: amounts and addresses are accepted only if you typed them, and are validated again. If you deploy it publicly, add rate limiting, because the endpoint spends your API credit.

## Architecture

```
text -> lib/parser (deterministic; optional /api/parse) -> lib/stellar preparePayment (Horizon checks)
     -> components/Confirm (your approval) -> lib/wallet (Freighter signs) -> lib/stellar submit -> Horizon
```

`src/lib` holds logic, `src/components` the UI, `server/` and `api/` the optional AI endpoint. No Soroban contract: native payments already cover this product.

- Horizon: `https://horizon-testnet.stellar.org`
- Passphrase: `Test SDF Network ; September 2015`
- USDC: Circle Testnet issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`

## Security

- No secret keys are requested or stored. Signing happens inside Freighter.
- The assistant can only prepare. Submission needs a click and a wallet signature.
- The signed transaction must match the reviewed one, on Testnet, from the connected account.
- Address checksums, 7-decimal integer maths, reserve, trustline and memo-required checks.
- Double submission is blocked. An unconfirmed result is shown as unknown, not failed, and blocks new payments until it resolves or expires.
- A secret key pasted into the chat is hidden and never sent to the AI.

## Known limitations

- Testnet only. Freighter browser extension only (no mobile wallet connection).
- One payment per request. No path payments or other assets.
- History shows the latest 25 payment records. Smart contract transfers are not listed.
- The duplicate guard is per browser.
- The JavaScript bundle is large (about 230 KB gzipped), mostly the Stellar SDK.
- Automated tests use a simulated wallet and Horizon; live behaviour is checked manually and with `testnet:proof`.

## Testnet evidence

Run `npm run testnet:proof` (script-signed). Then add your own Freighter-approved hashes here:

| Action | Transaction hash |
|---|---|
| XLM payment through Freighter | 56207d1e0022e6f1ddd59edf36f7de199938d9e22023bca9ac1329133bca4116 |
| USDC payment through Freighter | Not yet tested |
