# Run WishRelay on a laptop that has 1Password (macOS)

Needs: 1Password desktop app (signed in) with Settings → Developer → "Integrate with 1Password CLI" ON. A Business/Teams account if you want the service account.

## 1. Install tools (once)
```bash
brew install node@22 cloudflared 1password-cli git
op whoami        # must print your email
```

## 2. Get the code
```bash
git clone https://github.com/wh0th3h3llam1/no-kid-skipped.git
cd no-kid-skipped
npm install
npm run build
```

## 3. Start a public tunnel (Terminal window 1, leave open)
```bash
cloudflared tunnel --url http://localhost:8787
```
Copy the `https://….trycloudflare.com` link it prints.

## 4. Create everything in 1Password (Terminal window 2)
```bash
cd no-kid-skipped
npm run secrets:init
PUBLIC_URL=https://YOUR-LINK.trycloudflare.com bash scripts/op-setup.sh
```
Approve the 1Password prompts. Paste the xAI key when asked (hidden). It prints `Environment ID: …`.

## 5. Run the server with secrets from 1Password
```bash
export OP_ENVIRONMENT_ID=<the id from step 4>
npm run start:op
```
Open the tunnel link. `/app` is the workshop, `/portal/login` is the demo portal for the Grok Bot elves.
Then delete local copies: `rm .env.local data/portal-totp-qr.png`

## No 1Password yet? Quick run
```bash
npm run secrets:init && npm start
```
Everything works; xAI/1Password show "not configured" in the Proof drawer.

## Option B: friend uses YOUR 1Password via a service account (no 1Password app needed on their laptop)
Owner (you), once, on my.1password.com:
1. Vault **Holiday Help** → New item → **API Credential** (or Password) titled exactly **nks-secrets**.
   Add a field named exactly **XAI_API_KEY** (type: password/concealed) with the xAI key.
2. Developer → **Service Accounts** → New → name `nks-backend` → vault **Holiday Help**, **Read** → vault **Applications** (create it first, empty), **Read and write** → Create.
   Do **not** add **Family Documents**. Documents go in that vault, and the app refuses to connect if the service account can open it.
   Copy the `ops_…` token once and send it to your friend privately (1Password share link, not chat/email text).

Friend, on their laptop:
```bash
brew install node@22 cloudflared 1password-cli
git clone https://github.com/wh0th3h3llam1/no-kid-skipped.git && cd no-kid-skipped
npm install && npm run build && npm run secrets:init
read -rs OP_SERVICE_ACCOUNT_TOKEN && export OP_SERVICE_ACCOUNT_TOKEN   # paste token, Enter
npm run start:sa          # terminal 1
cloudflared tunnel --url http://localhost:8787   # terminal 2 → public link
```
