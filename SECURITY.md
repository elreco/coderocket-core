# Security and data handling

Core is for **one trusted operator**. It has no login or multi-tenant boundary. Keep the port bound to loopback. A local user or process with access to the studio can manage bots and trigger real spending. Do not expose the studio through a public reverse proxy. Use separate deployments for different operators.

## Report privately

Use GitHub's **Security → Report a vulnerability** if available. Otherwise request a private reporting channel from the repository owner without including exploit details. Never include a real Telegram token, API key, invoice, sender identifier or full database in an issue. Include the revision, component, impact and a minimal safe reproduction.

## Protect data

- Keep `.env`, exported `bot.json` and the data volume private. A malicious user with Docker access may inspect the environment. Store deployment credentials in a trusted secret manager. Rotate any exposed credential at the provider.
- The volume contains drafts, subscriber identifiers, event state, orders, submitted forms and recent logs. Data is local and is not encrypted by the application. Use disk encryption and apply your own retention and deletion policy. A deleted container does not delete the volume.
- Simulator history is ephemeral. Local runs can persist text. Logs retain up to 1,000 entries per bot. The studio purges duplicate event IDs after 30 days. Orders, versions and captured records remain until removed by the operator. Restrict backups accordingly.
- Test new templates locally. Inspect destinations and paid access before launch. External AI requests send text and previous drafts to the selected provider. Set API limits and restrict service accounts.
- A bot has one active poller. Do not share a token between an exported runner and the studio. A failed delivery is retried up to four times. After a network interruption, a message delivered immediately before the crash can be sent again. Use idempotent downstream services.

## Backup and recovery

Stop writes before copying SQLite files. Run these commands in the directory containing compose.yaml. Choose a new backup directory outside the source tree.

```sh
docker compose stop core
docker compose cp core:/core/data ../private-backup
docker compose start core
```

Store a separate secured copy of the environment. Test recovery in a fresh Compose project without live credentials or network access. Create the container with `docker compose create`, restore the contents of the backup to the new volume with the container stopped, and ensure the data is writable by the container's node user. Check a restored draft and local notification before reconnecting any provider. Avoid `down -v` on a deployment with useful data.
