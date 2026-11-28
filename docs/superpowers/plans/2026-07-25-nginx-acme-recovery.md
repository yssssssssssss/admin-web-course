# Nginx ACME Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prevent the OOTD certificate renewal job from leaving the shared Nginx service stopped while preserving the current TLS-ALPN renewal flow.

**Architecture:** OOTD currently uses acme.sh's TLS-ALPN validation and stops the shared Nginx service before renewal. A small root-owned wrapper will run acme.sh and use an exit trap to start Nginx whenever it is not active, including on renewal failure. The acme.sh certificate installation command will use `systemctl start nginx`, rather than an invalid reload of a stopped service.

**Tech Stack:** Ubuntu systemd, Nginx, acme.sh, root crontab, Let's Encrypt.

---

## Known State

- `keway.tech` resolves to `43.136.100.201`; Nginx proxies HTTPS traffic to the healthy Next.js service on `127.0.0.1:8004`.
- OOTD certificate `/root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf` has `Le_Webroot='alpn'` and a pre-hook that stops Nginx.
- On 2026-07-25, acme.sh successfully renewed the OOTD certificate, then ran `systemctl reload nginx` while Nginx was inactive. The reload failed, leaving all Nginx-hosted sites unavailable.
- Port 80 is not reachable from the public Internet, so changing to HTTP-01/Webroot validation is out of scope for this repair.

### Task 1: Capture a Reversible Production Baseline

**Files:**
- Read: `/etc/nginx/sites-enabled/admin-web.conf`
- Read: `/etc/nginx/sites-enabled/ootd-https-4002`
- Read: `/root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf`
- Backup: `/root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf.bak-<timestamp>`
- Backup: root crontab export in `/root/acme-crontab.bak-<timestamp>`

- [ ] **Step 1: Verify the live service and Nginx configuration before changes**

Run:

```bash
sudo systemctl is-active nginx
sudo nginx -t
curl -fsSI https://keway.tech/
```

Expected: `active`, successful syntax check, and HTTP `200`.

- [ ] **Step 2: Back up only the two settings that will be changed**

Run:

```bash
sudo cp /root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf \
  /root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf.bak-$(date +%Y%m%d%H%M%S)
sudo crontab -l > /root/acme-crontab.bak-$(date +%Y%m%d%H%M%S)
```

Expected: one dated certificate configuration backup and one dated crontab backup. Do not back up or alter private key material.

### Task 2: Add a Nginx Guard Around acme.sh

**Files:**
- Create: `/usr/local/sbin/acme-renew-with-nginx-guard`
- Create: `/var/log/acme-renew.log` on first cron run

- [ ] **Step 1: Create the root-owned guard script**

Run:

```bash
sudo tee /usr/local/sbin/acme-renew-with-nginx-guard >/dev/null <<'EOF'
#!/usr/bin/env bash
set -u -o pipefail

readonly ACME_BIN=/root/.acme.sh/acme.sh
readonly ACME_HOME=/root/.acme.sh

restore_nginx() {
  if ! /usr/bin/systemctl is-active --quiet nginx; then
    /usr/bin/systemctl start nginx || /usr/bin/logger -t acme-nginx-guard -- 'failed to restore nginx'
  fi
}

on_exit() {
  local acme_status=$?
  restore_nginx
  return "$acme_status"
}

trap on_exit EXIT
"$ACME_BIN" --cron --home "$ACME_HOME"
EOF
sudo chown root:root /usr/local/sbin/acme-renew-with-nginx-guard
sudo chmod 700 /usr/local/sbin/acme-renew-with-nginx-guard
```

Expected: the file is executable only by root. The exit trap always attempts to restore Nginx, while retaining acme.sh's actual exit code for logs and monitoring.

- [ ] **Step 2: Inspect the script without executing certificate renewal**

Run:

```bash
sudo bash -n /usr/local/sbin/acme-renew-with-nginx-guard
sudo stat -c '%U:%G %a %n' /usr/local/sbin/acme-renew-with-nginx-guard
```

Expected: syntax check exits `0`; ownership is `root:root` and mode is `700`.

### Task 3: Correct acme.sh's Post-Renewal Action

**Files:**
- Modify: `/root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf` through acme.sh's supported install command

- [ ] **Step 1: Re-register the existing OOTD certificate installation with a start command**

Run:

```bash
sudo /root/.acme.sh/acme.sh --install-cert -d ootd.ysssss.online --ecc \
  --key-file /etc/letsencrypt/live/ootd.ysssss.online/privkey.pem \
  --fullchain-file /etc/letsencrypt/live/ootd.ysssss.online/fullchain.pem \
  --reloadcmd 'systemctl start nginx'
```

Expected: acme.sh keeps the existing certificate file locations and stores `systemctl start nginx` as its installation action. Starting an already active service is idempotent.

- [ ] **Step 2: Confirm the persisted action without reading credentials or private keys**

Run:

```bash
sudo grep '^Le_ReloadCmd=' /root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf
```

Expected: the stored command decodes to `systemctl start nginx`; no `systemctl reload nginx` remains for this certificate.

### Task 4: Replace the Fragile Cron Entry

**Files:**
- Modify: root crontab

- [ ] **Step 1: Replace only the acme.sh cron line**

Keep the existing Stargate line unchanged. Replace:

```cron
56 6 * * * "/root/.acme.sh"/acme.sh --cron --home "/root/.acme.sh" > /dev/null
```

with:

```cron
56 6 * * * flock -n /tmp/acme-nginx-renew.lock /usr/local/sbin/acme-renew-with-nginx-guard >> /var/log/acme-renew.log 2>&1
```

Expected: overlapping runs are prevented, renewal output is retained for diagnosis, and every run has the Nginx guard.

- [ ] **Step 2: Verify the installed crontab**

Run:

```bash
sudo crontab -l
```

Expected: exactly one acme renewal line, invoking `acme-renew-with-nginx-guard`.

### Task 5: Prove Recovery and Preserve a Rollback Path

**Files:**
- Read: `/var/log/acme-renew.log`
- Read: `/var/log/syslog` or `journalctl -u nginx`

- [ ] **Step 1: Run a controlled guard test during a maintenance window**

Run:

```bash
sudo systemctl stop nginx
sudo /usr/local/sbin/acme-renew-with-nginx-guard
sudo systemctl is-active nginx
```

Expected: the guard exits with acme.sh's result and the final status is `active`. This deliberately creates a brief outage, so run only after notifying affected users.

- [ ] **Step 2: Verify both local and public traffic after the guard test**

Run:

```bash
curl -fsSI http://127.0.0.1:8004/login
curl -fsSI https://keway.tech/
curl -fsSI https://ootd.ysssss.online:4002/
```

Expected: all three commands return a successful HTTP status.

- [ ] **Step 3: Roll back if any validation fails**

Run the dated configuration and crontab restore commands created in Task 1, then start Nginx:

```bash
sudo cp /root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf.bak-<timestamp> \
  /root/.acme.sh/ootd.ysssss.online_ecc/ootd.ysssss.online.conf
sudo crontab /root/acme-crontab.bak-<timestamp>
sudo systemctl start nginx
```

Expected: the previous certificate renewal behavior is restored and the public web service is online. Replace `<timestamp>` with the exact backup name printed in Task 1.

### Task 6: Document the Operational Contract

**Files:**
- Modify: `docs/UBUNTU_DEPLOYMENT_GUIDE.md`

- [ ] **Step 1: Add an Nginx/acme.sh operational note**

Document the following facts: OOTD renewal uses TLS-ALPN; it can temporarily stop Nginx; `/usr/local/sbin/acme-renew-with-nginx-guard` is the only supported scheduled entry point; and the post-renewal action must be `systemctl start nginx`.

- [ ] **Step 2: Record the on-call verification command**

Add this command and expected result:

```bash
sudo systemctl is-active nginx && curl -fsSI https://keway.tech/
```

Expected: `active` followed by an HTTP `200` response.

## Self-Review

- The plan preserves TLS-ALPN and does not widen public firewall or security-group exposure.
- The guard addresses both the observed reload failure and any future acme.sh failure after its pre-hook stops Nginx.
- Every production mutation has a pre-change backup and a direct verification step.
- The only planned outage is explicitly isolated to the controlled guard test in a maintenance window.
