# AWS deployment guide

Architecture: one EC2 instance runs three containers (Caddy + Spring Boot + PostgreSQL) with Docker Compose.
Caddy terminates HTTPS (free Let's Encrypt certificate), serves the React app and proxies `/api` and `/ws`
(WebSocket) to the backend. An S3 bucket stores a copy of every accepted question-bank upload.
Live game state is in the backend process, so run **one** instance (see "Scaling limits").

> Nothing here has been deployed or load-tested by the author of these files. Treat it as a checklist
> and verify each step (see "Verification").

## 1. S3 bucket (the required AWS service)
1. S3 console -> Create bucket, e.g. `nimbus-quiz-banks-<yourname>`, same region as EC2, **Block all public access ON**,
   default encryption SSE-S3 (the app also requests AES256).
2. IAM -> Policies -> create `nimbus-quiz-s3`:
   ```json
   { "Version": "2012-10-17", "Statement": [{
       "Effect": "Allow", "Action": ["s3:PutObject"],
       "Resource": "arn:aws:s3:::YOUR-BUCKET/question-banks/*" }] }
   ```
3. IAM -> Roles -> create an EC2 role with that policy, name `nimbus-quiz-ec2`. **No access keys are used anywhere.**

## 2. EC2
1. Launch Amazon Linux 2023, `t3.small` (2 vCPU / 2 GB) for events up to a few hundred players; 20 GB gp3 disk.
2. Attach the `nimbus-quiz-ec2` instance profile.
3. Security group: inbound 80 and 443 from anywhere, 22 only from your IP. Nothing else (DB and backend are not exposed).
4. Allocate an **Elastic IP** and attach it.
5. The AWS SDK inside Docker needs the instance metadata hop limit raised to 2, otherwise it cannot read the role:
   `aws ec2 modify-instance-metadata-options --instance-id i-XXXX --http-put-response-hop-limit 2 --http-tokens required`
6. DNS: point an A record at the Elastic IP. No domain? Use `<IP-with-dashes>.sslip.io` (e.g. `13-233-1-2.sslip.io`) as `DOMAIN`.

## 3. Install and run
```bash
sudo dnf install -y docker git && sudo systemctl enable --now docker
sudo mkdir -p /usr/local/lib/docker/cli-plugins
sudo curl -SL https://github.com/docker/compose/releases/latest/download/docker-compose-linux-x86_64 -o /usr/local/lib/docker/cli-plugins/docker-compose
sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
git clone <your repo> && cd <repo>/deploy
cp .env.example .env && nano .env          # set every value; use `openssl rand -base64 48` for secrets
sudo docker compose -f docker-compose.prod.yml up -d --build
```
First build takes several minutes on a t3.small. Add a 2 GB swap file if Maven runs out of memory.

## 4. Environment variables
| Variable | Purpose |
|---|---|
| `DOMAIN` | Hostname Caddy serves and gets a certificate for |
| `DB_PASSWORD` | PostgreSQL password |
| `JWT_SECRET` | Signs admin tokens, 32+ bytes, keep secret |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | First admin account, created on startup if missing (password >= 10 chars) |
| `S3_BUCKET` | Enables the question-bank archive; empty disables it |
| `AWS_REGION` | Region of the bucket |

## 5. Verification (do all of these before the event)
1. `https://DOMAIN/actuator/health` returns `{"status":"UP"}` and the browser shows a valid padlock.
2. Log in at `/admin/login`, create a quiz, upload a bank, then check the object appears in the S3 bucket.
   (If not: `sudo docker compose logs backend` - the app logs but ignores archive failures.)
3. Open the lobby on a laptop, join from 2+ phones over mobile data (proves `wss://` works through Caddy).
4. Run `loadtest/simulate.mjs` against `https://DOMAIN` with your real expected player count and keep the numbers.
5. Restart the backend mid-question (`docker compose restart backend`): the question must finish and players reconnect.

## 6. Cost (estimates - confirm in the AWS Pricing Calculator for your region)
| Item | Approx. |
|---|---|
| EC2 `t3.small`, 24/7 | ~US$15-20 / month |
| EC2 stopped between events | compute billing stops; disk + Elastic IP remain (~US$5 / month) |
| EBS 20 GB gp3 | ~US$1.60 / month |
| Public IPv4 address | ~US$3.60 / month |
| S3 (a few MB of question banks) | well under US$1 / month |
| Data transfer | a quiz is tiny text traffic; the first 100 GB/month out is free |
Cheapest pattern for a club: stop the instance after each event and start it a few hours before the next.
Free-tier or credit eligibility depends on your account; check Billing.

## 7. Backups
`sudo docker compose -f docker-compose.prod.yml exec -T db pg_dump -U livequiz livequiz | gzip > backup-$(date +%F).sql.gz`
Copy it to S3 if you want history. Question banks are already archived in S3.

## 8. Scaling limits (honest version)
- One backend instance holds live presence and timers in memory; do not run two behind a load balancer without
  adding a shared broker (Redis/ElastiCache or an external STOMP relay) first.
- The per-session database lock serializes answer submissions for one game. This is intended (correctness over
  raw speed) but the real ceiling must be measured with `loadtest/simulate.mjs` on your instance size.
- Resize to `t3.medium` / `t3.large` before an event larger than your last tested count.
