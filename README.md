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
