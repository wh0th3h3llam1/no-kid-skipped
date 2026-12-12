# 1Password setup (Person B, about 30 min). Synthetic data only.

Requirements:
- 1Password desktop app 8.12.42 or later, with Settings → Developer → "Integrate with 1Password CLI" turned on.
- The `op` CLI 2.41 or later.
- The phone app, where approvals appear.

## 1. Environment `no-kid-skipped` (all app secrets)
In 1Password: Developer → Environments → New environment → `no-kid-skipped`. Add these variables:

| Variable | Value from | Required |
|---|---|---|
| `XAI_API_KEY` | console.x.ai → API keys | yes |
| `XAI_MODEL` | optional. Leave empty and the app picks the newest listed `grok-4*` model (run `node scripts/xai-check.mjs` through op run to see the list) | no |
| `OP_SERVICE_ACCOUNT_TOKEN` | §2 below | yes |
| `OP_VAULT_NAME` | `Holiday Help` | yes |
| `STRIPE_SECRET_KEY`, `STRIPE_PUBLISHABLE_KEY` | Stripe dashboard, **test mode** | for gifts |
| `STRIPE_WEBHOOK_SECRET` | `stripe listen --forward-to localhost:8787/api/stripe/webhook`, or skip it (the thanks page confirms the session itself) | no |
| `RESEND_API_KEY`, `NOTIFY_TO`, `NOTIFY_FROM` | resend.com (optional; without them notifications are logged) | no |
| `ELF_TOKEN_SCOUT`, `ELF_TOKEN_MATCH`, `ELF_TOKEN_APPLICATION`, `ELF_TOKEN_FOLLOWUP`, `ELF_TOKEN_SECONDCHANCE`, `SESSION_SECRET`, `PORTAL_USER`, `PORTAL_PASSWORD`, `PORTAL_TOTP_SECRET`, `INBOX_USER`, `INBOX_PASSWORD` | `npm run secrets:init` writes them to `.env.local`. Copy each into the Environment, then delete `.env.local` | yes |

Copy the Environment's ID (Developer → Environments → `no-kid-skipped`). Then run:
```bash
export OP_ENVIRONMENT_ID=<the id>
npm run build && npm run start:op
```
`op run` injects the secrets only into the server process and masks them if anything prints them.

## 2. Service account (backend reads field labels only)
Developer → Service accounts → New:
- Name: `nks-backend`.
- Access: **only** the `Holiday Help` vault, **read only**.

Save the token into the Environment as `OP_SERVICE_ACCOUNT_TOKEN`. The app lists item titles and field labels to tick the onboarding checklist. It never returns a value.

## 3. Vault `Holiday Help` (synthetic items)
- **Login, "Bayview Holiday Toy Portal (demo)":**
  - username = `PORTAL_USER`, password = `PORTAL_PASSWORD`, website = `<PUBLIC_URL>/portal/login`.
  - Add a one-time password field by scanning `data/portal-totp-qr.png`, then delete that file.
- **Login, "No Kid Skipped elf inbox":** `INBOX_USER` / `INBOX_PASSWORD`, website `<PUBLIC_URL>/inbox/login`. The Scout Elf signs in here through 1Password for Agents.
- **Identity, "Family profile (demo)":** a made-up parent name, address and phone. The parent fills these with autofill in the "Your turn" pause. The elves never get them.
- **Document, "Proof of address (synthetic)"** and **Document, "Report card (synthetic)":** use PDFs you create. No real documents.
- **Secure Note, "My story":** a short, made-up paragraph. The parent pastes it into "explain your need" fields.

## 4. On stage, by hand in the 1Password app
- **Item sharing:** share "Proof of address (synthetic)", one recipient (the teammate playing the coordinator), view only, expires in 7 days. Then record it in the app (Approve step → "Share a document").
- **Masked Email** (needs Fastmail connected): create one address per program and enter it in the program drawer.
- **Watchtower:** open Watchtower and show no weak or reused passwords on the new portal login. Screenshot it for the README.
- **Families:** a shared "Holiday Help" vault with a trusted helper. Mention it, or show it briefly.
- **Passkey:** create a passkey for the app's sign-in if that feature ships ([POLISH]). 1Password saves it.

## 5. Proofs
- `npm run leakcheck` → "0 matches". The proof drawer shows it.
- `op run --environment "$OP_ENVIRONMENT_ID" -- node scripts/xai-check.mjs` → model and request id, never the key.
