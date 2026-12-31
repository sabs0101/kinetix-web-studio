# Kinetix® Web Studio — Agency Website & Enquiry Backend

A premium freelance web design & development agency website featuring sequential **sliding window animations**, an interactive capabilities deck, portfolio showcase, pricing tiers, FAQ, and a working **Client Enquiry Form** backed by a zero-dependency Python server.

## Quick Start

```powershell
python server.py
```

Then open:
- **Website:** `http://localhost:8000`
- **Client Enquiries Inbox (Admin):** `http://localhost:8000/admin`

## Where Submitted Enquiries Are Saved

Every time a client fills out the Enquiry form and clicks **Send Project Brief**:
1. Saved to `data/enquiries.json`
2. Appended to `data/enquiries.csv` (open directly in Excel or Google Sheets)
3. Displayed live in the **Admin Inbox** at `http://localhost:8000/admin` where you can search, filter, update status (`New`, `Contacted`, `Proposal Sent`, `Closed`), delete, or export CSV.
4. Printed straight to the terminal where `server.py` is running.

## Optional: Email Notifications (SMTP)

Set these environment variables before starting `server.py` to receive an instant email whenever someone submits the enquiry form:

```powershell
$env:SMTP_HOST = "smtp.gmail.com"
$env:SMTP_PORT = "587"
$env:SMTP_USER = "your-email@gmail.com"
$env:SMTP_PASS = "your-google-app-password"
$env:NOTIFY_TO = "your-email@gmail.com"
python server.py
```

## Daily Upstream Sync (For Forks)

This repository includes a fast-forward sync script ([`scripts/sync-upstream.sh`](scripts/sync-upstream.sh)) and a daily GitHub Actions workflow ([`.github/workflows/sync-upstream.yml`](.github/workflows/sync-upstream.yml)):

- **GitHub Actions (automatic):** Runs every day at `00:00 UTC` (`05:30 IST`) and supports manual runs from the **Actions** tab. It is guarded to run **only on forks**, so it safely skips on `sabs0101/kinetix-web-studio`.
  - If an upstream commit modifies files inside `.github/workflows/`, GitHub requires a PAT with `workflow` scope instead of the default `GITHUB_TOKEN`.
- **Local cron (manual machine):**
  ```bash
  # Test without making changes
  ./scripts/sync-upstream.sh --dry-run

  # Example crontab entry (daily at 09:00 local time)
  0 9 * * * /path/to/kinetix-web-studio/scripts/sync-upstream.sh >> /tmp/kinetix-sync.log 2>&1
  ```

