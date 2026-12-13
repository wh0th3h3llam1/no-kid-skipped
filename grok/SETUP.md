# Grok Bot setup (about 15 minutes)

You need Grok Bot on your computer and phone, and the app's public address. Grok Bot runs in the cloud and can't reach localhost:
```
npm run tunnel
```
Replace `<PUBLIC_URL>` in each skill with the `https://….trycloudflare.com` address it prints. The address changes every time the tunnel restarts.

1. **Put the logins in your own vault.** `npm run op:items` adds "No Kid Skipped elf inbox" and "Bayview Holiday Toy Portal (demo)" to your Private vault. Grok Bot's 1Password connection doesn't offer logins from shared vaults. Set the website on both items to your `<PUBLIC_URL>`.
2. **Connect 1Password** in Grok Bot: Connect apps, Password Managers, 1Password. If it isn't listed, the rollout hasn't reached your account. Skip it; Scout still works through the Grok API.
3. **Make two bots**: Scout Elf and Notifier Elf. Paste `grok/skills/_common.md` first, then the skill:

   | Bot | Skill file | Routine |
   |---|---|---|
   | Scout Elf | `grok/skills/scout.md` | Every day at 7 AM |
   | Notifier Elf | `grok/skills/followup.md` | **Webhook trigger** |

   Optional third bot: Form Elf with `grok/skills/application.md`, to show 1Password filling a login live.
4. **Connect the Notifier.** Ask the bot for a webhook trigger, open the routine, and copy the address and the key from its Webhook section into the 1Password Environment as `GROK_BOT_WEBHOOK_URL` and `GROK_BOT_WEBHOOK_KEY`. Leave out the word "Bearer". Restart the app.

## Check it works
1. Tell Scout Elf: "Run your search now." Programs appear in the app without the Simulated tag.
2. In the app: fill in the Bayview form, approve it, then Demo control, "Draw the Bayview lottery". Your phone gets a message from Notifier Elf.
3. Reply "I'll go". The app shows "You answered this in Grok Bot."
