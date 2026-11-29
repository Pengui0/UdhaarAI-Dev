# Deploying UdhaarAI on Amazon EC2 (Amazon Linux 2023) + CloudFront

This guide deploys UdhaarAI on a single Amazon Linux 2023 EC2 instance with:
- **Node.js 20 LTS** running `dist/server.cjs` on `127.0.0.1:3000` (`0.0.0.0:3000`) via **systemd** (`udhaarai.service`) as non-root user `udhaarai`
- **nginx** on port **80** reverse-proxying to `127.0.0.1:3000`
- **Amazon CloudFront** in front of the EC2 instance for **HTTPS**
- **EC2 IAM Instance Role** for AWS credentials (no `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY` on disk)

---

## 1. Create the EC2 IAM Role

1. In the AWS Console, open **IAM → Policies → Create policy → JSON**.
2. Paste [deploy/iam-policy.json](deploy/iam-policy.json), replacing:
   - `<AWS_REGION>` (e.g. `ap-south-1` or `us-east-1`)
   - `<AWS_ACCOUNT_ID>` (your 12-digit AWS account ID)
   - `<BEDROCK_MODEL_ID>` (e.g. `anthropic.claude-3-5-haiku-20241022-v1:0` or `amazon.nova-lite-v1:0`)
   - Note: The Bedrock Converse API (`ConverseCommand`) requires **`bedrock:InvokeModel`** (non-streaming). Remove the `DynamoDBTableAccess` statement if you are not using DynamoDB.
3. Name the policy `UdhaarAIEC2Policy` and create it.
4. Open **IAM → Roles → Create role → AWS service → EC2**, attach `UdhaarAIEC2Policy`, and name the role `UdhaarAIEC2Role`.

---

## 2. Launch an Amazon Linux 2023 EC2 Instance

1. Launch an **Amazon Linux 2023** (`x86_64` or `arm64`, `t3.small` or `t3.micro`) instance.
2. Under **Advanced details → IAM instance profile**, select **`UdhaarAIEC2Role`**.
3. Configure the Security Group inbound rules:
   - **SSH (`22/tcp`)**: your IP only
   - **HTTP (`80/tcp`)**: `0.0.0.0/0` (or restricted to the AWS CloudFront managed prefix list `com.amazonaws.global.cloudfront.origin-facing`)
   - Do **not** expose port `3000` publicly.

---

## 3. Bootstrap the Instance

SSH into the EC2 instance and run the idempotent setup script:

```bash
ssh -i /path/to/key.pem ec2-user@<EC2_PUBLIC_IP>

# Install git temporarily if not yet cloned, or download setup directly after cloning:
sudo dnf install -y git
git clone https://github.com/<YOUR_ORG>/<YOUR_REPO>.git /tmp/udhaarai-bootstrap
sudo REPO_URL="https://github.com/<YOUR_ORG>/<YOUR_REPO>.git" BRANCH="main" bash /tmp/udhaarai-bootstrap/deploy/ec2-setup.sh
rm -rf /tmp/udhaarai-bootstrap
```

The script installs Node 20, git, and nginx, clones the repo into `/opt/udhaarai`, creates the `udhaarai` user, runs `npm ci` and `npm run build`, creates `/etc/udhaarai.env` from `deploy/etc-udhaarai.env.example`, installs `udhaarai.service` and `nginx.conf`, and starts both services.

---

## 4. Configure `/etc/udhaarai.env`

Edit `/etc/udhaarai.env` as needed:

```bash
sudo nano /etc/udhaarai.env
```

For **zero-external-dependency demo mode**, set only:

```env
PORT=3000
NODE_ENV=production
DATA_STORE=memory
LLM_PROVIDER=deterministic
```

`DATA_STORE=memory` keeps loans and repayments only for the lifetime of the server process. A service restart or redeploy discards them, although a browser may still display its cached demo loan; after a restart, start a new demo loan. Use DynamoDB or Supabase when loan state must survive server restarts.

For **Amazon Bedrock + Amazon Polly + Amazon DynamoDB** (using the EC2 IAM role):

```env
PORT=3000
NODE_ENV=production
DATA_STORE=dynamodb
DYNAMODB_TABLE_NAME=udhaarai-data
LLM_PROVIDER=bedrock
AWS_REGION=us-east-1
BEDROCK_MODEL_ID=amazon.nova-lite-v1:0
```

Restart the service after any edit to `/etc/udhaarai.env`:

```bash
sudo systemctl restart udhaarai
```

> **Note:** If you add `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`, they are compiled into the frontend bundle at build time, so re-run `npm run build` in `/opt/udhaarai` and restart `udhaarai`.

---

## 5. Configure Amazon CloudFront for HTTPS

1. Open **CloudFront → Create distribution**.
2. **Origin domain**: Enter your EC2 public DNS name (e.g. `ec2-xx-xx-xx-xx.<region>.compute.amazonaws.com`).
3. **Protocol**: `HTTP only` on port `80` (CloudFront terminates HTTPS from users and connects to nginx on port 80).
4. **Default cache behavior (`/`)**:
   - **Viewer protocol policy**: `Redirect HTTP to HTTPS`
   - **Allowed HTTP methods**: `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`
   - **Cache policy**: `CachingOptimized` (for static SPA assets)
5. **Add a second Behavior for `/api/*`** (higher precedence than Default):
   - **Path pattern**: `/api/*`
   - **Viewer protocol policy**: `Redirect HTTP to HTTPS`
   - **Allowed HTTP methods**: **`GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`** (CloudFront **must** forward all HTTP methods so `POST` underwriting, parsing, loan disbursal, and skim calls succeed)
   - **Cache policy**: **`CachingDisabled`** (AWS managed policy ID `4135ea2d-6df8-44a3-9df3-4b5a84be39ad` — CloudFront **must not** cache `/api/*`)
   - **Origin request policy**: **`AllViewerExceptHostHeader`** (forwards `Authorization`, `Content-Type`, and client headers without breaking nginx virtual host matching)

After creating the distribution, set `ALLOWED_ORIGINS` in `/etc/udhaarai.env` to its HTTPS domain, then restart the service:

```bash
ALLOWED_ORIGINS=https://<distribution>.cloudfront.net
sudo systemctl restart udhaarai
```

Replace `<distribution>` with the distribution hostname. If `ALLOWED_ORIGINS` is missing or stale, requests for assets through CloudFront can return **403**.

---

## 6. Verify with `curl`

Run on the EC2 instance:

```bash
# 1. Verify Node backend directly on port 3000
curl -i http://127.0.0.1:3000/api/health

# 2. Verify nginx reverse proxy on port 80
curl -i http://127.0.0.1/api/health

# 3. Verify built frontend HTML (must NOT contain /@vite/client)
curl -sS http://127.0.0.1/ | head -n 15

# 4. Verify POST /api/underwrite through nginx
curl -sS -X POST http://127.0.0.1/api/underwrite \
  -H "Content-Type: application/json" \
  -d '{"monthlyInflow":85000,"monthlyOutflow":51000}'
```

Run from your local machine against CloudFront:

```bash
curl -i https://<CLOUDFRONT_DOMAIN>/api/health
```

---

## 7. CloudWatch Logs Agent (Optional / Recommended)

To ship structured `pino` JSON logs from `udhaarai.service` (`journald`) to the CloudWatch log group **`udhaarai-app`**:

```bash
# Install the Amazon CloudWatch Agent on Amazon Linux 2023
sudo dnf install -y amazon-cloudwatch-agent

# Start the agent with the repository configuration
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config \
  -m ec2 \
  -c file:/opt/udhaarai/deploy/cloudwatch-agent.json \
  -s

# Check agent status
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
```

Suggested **CloudWatch Metric Filters** on the `udhaarai-app` log group:
- **5xx error count**:
  - Filter pattern: `{ $.status >= 500 }`
  - Metric namespace: `UdhaarAI/API`, Metric name: `Http5xxCount`, Metric value: `1`, Unit: `Count`
- **Request latency (ms)**:
  - Filter pattern: `{ $.duration >= 0 }`
  - Metric namespace: `UdhaarAI/API`, Metric name: `RequestDurationMs`, Metric value: `$.duration`, Unit: `Milliseconds`

---

## 8. Deploying Updates

After pushing new commits to your branch:

```bash
sudo bash /opt/udhaarai/deploy/update.sh
```

---

## 9. Troubleshooting

### `nginx` returns `502 Bad Gateway`
- Check whether `udhaarai` is running and listening on port `3000`:
  ```bash
  sudo systemctl status udhaarai
  sudo ss -tlnp | grep 3000
  ```
- On SELinux-enabled hosts, if `ss` shows `:3000` listening locally yet nginx logs `Permission denied` connecting to `127.0.0.1:3000`:
  ```bash
  sudo setsebool -P httpd_can_network_connect 1
  ```
- Inspect nginx error logs: `sudo tail -n 50 /var/log/nginx/error.log`.

### `udhaarai.service` fails to start
- View full systemd/Node logs in journald:
  ```bash
  sudo journalctl -u udhaarai -n 100 --no-pager
  ```
- Confirm `/opt/udhaarai/dist/server.cjs` and `/opt/udhaarai/ml_weights.json` exist and are owned by `udhaarai:udhaarai`.
- Confirm `/etc/udhaarai.env` exists and is readable by group `udhaarai` (`chmod 0640`, `chown root:udhaarai`).
- Test running directly as `udhaarai`:
  ```bash
  sudo -u udhaarai bash -c 'cd /opt/udhaarai && set -a && source /etc/udhaarai.env && set +a && node dist/server.cjs'
  ```

### `/api/health` check failing
- Verify `PORT=3000` (or unset) in `/etc/udhaarai.env`; if another process holds port 3000, `udhaarai` intentionally fails fast rather than binding to another port.
- Check `sudo ss -tlnp | grep 3000` and `sudo journalctl -u udhaarai -n 30 --no-pager`.

### CloudFront caching API responses or returning 403/405 on `POST`
- Verify the `/api/*` cache behavior sits **above** the Default `(*)` behavior in CloudFront Behaviors precedence order.
- Confirm the `/api/*` behavior uses:
  - **Allowed HTTP methods**: `GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE`
  - **Cache policy**: `CachingDisabled`
  - **Origin request policy**: `AllViewerExceptHostHeader`
- After fixing the behavior, create a CloudFront invalidation for `/api/*`.
