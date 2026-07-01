# Content Calendar

Content Calendar is an internal web app for planning and operating social content. It includes session-based authentication, TOTP 2FA, admin/cm role separation, post scheduling workflows, media upload, and activity analytics.

## 1) Key Features

- Session login with `httpOnly` cookie and optional required 2FA (TOTP).
- User onboarding flow: first-login password change and QR-based 2FA enrollment.
- Post management in both list and calendar views.
- Create/update/delete posts, status changes, and bulk actions.
- Internal media upload and Open Graph preview support.
- Analytics and user administration (admin-only).
- Runtime branding/config via environment variables (no hardcoded branding required).
- Responsive UI for desktop and mobile.

## 2) Tech Stack

- Backend: Node.js + Express
- Database: SQLite (`better-sqlite3`)
- Authentication: cookie session + TOTP (`speakeasy`)
- 2FA QR generation: `qrcode`
- Frontend: HTML/CSS/Vanilla JS

Main files:

- `server.js`: API routes, auth, RBAC, runtime config
- `app.js`: main SPA logic (dashboard/list/calendar/users/analytics)
- `login.js`: login, password setup, 2FA enrollment flow
- `cat-info.config.js`: configurable category playbook content
- `style.css`: UI styling and responsive rules

## 3) Requirements

- Node.js 18+ (Node 20+ recommended)
- npm
- macOS/Linux/Windows

## 4) Quick Start

```bash
cd /Applications/AMPPS/www/content-calendar
npm install
cp .env.example .env
npm run dev
```

Default URL:

- `http://127.0.0.1:4173`

## 5) Default Accounts (Fresh DB Only)

When the database is empty, the app seeds two users:

- Admin: `dTung` / `Zxcv12345@@`
- Editor: `editor1` / `editor123`

Security recommendation:

- Change default passwords immediately after first login.
- Never use default credentials in production.

## 6) `.env` Configuration

The app uses `dotenv` and loads `.env` from the project root.

Important variables:

- `PORT` (preferred port, default `4173`)
- `PORT_FALLBACK_TRIES` (number of additional ports to try, default `30`)
- `APP_NAME`
- `APP_SUBTITLE`
- `APP_SYMBOL`
- `APP_ISSUER` (TOTP issuer)
- `APP_HANDLE`
- `DASHBOARD_SUBTITLE`
- `LOGIN_TITLE`
- `AUTH_FOOTER_LINE1`
- `AUTH_FOOTER_LINE2`
- `MEDIA_FILENAME_PREFIX`
- `SYNC_COOKIE_PATH`
- `SESSION_COOKIE_NAME` (default `cc_session`)
- `SESSION_SECURE` (`true` when running on HTTPS)

Production tips:

- Set `NODE_ENV=production`
- Set `SESSION_SECURE=true` behind HTTPS
- Put a reverse proxy (Nginx/Caddy) in front of the app

Port behavior:

- The server tries `PORT` first.
- If that port is already in use, it automatically tries the next ports (`PORT+1`, `PORT+2`, ...) up to `PORT_FALLBACK_TRIES` attempts.

## 7) Usage Guide

### 7.1 Login and 2FA

1. Open the login page.
2. Enter username and password.
3. If 2FA is required:
- If already enrolled: enter the 6-digit code from your authenticator app.
- If not enrolled: scan the QR code and submit the generated code.

### 7.2 Post Operations

- Use `All posts` to browse, filter, and search posts.
- Use `Calendar` to manage posts by date.
- Use `+ New post` to create content.
- Use the timezone switch in the sidebar to change display timezone.

### 7.3 Admin Operations

- `Users`: create/update/delete users, reset password/2FA.
- `Analytics`: view summary metrics and activity feed.

Note: non-admin users cannot see or access users/analytics pages.

## 8) Sync Seed Data from API

Use `sync-production-seed.sh` to refresh `seed.production.js` from `/api/posts`.

Example:

```bash
cd /Applications/AMPPS/www/content-calendar
./sync-production-seed.sh /tmp/content-calendar.cookies http://127.0.0.1:4173/api/posts
```

The script requires a valid authenticated cookie file.

## 9) Data Layout

- SQLite DB: `data/calendar.db`
- Upload directory: `uploads/`
- Sessions/users/posts/events are stored in SQLite

## 10) Main API Endpoints

Auth flow:

- `POST /api/login`
- `GET /api/me`
- `POST /api/logout`
- `POST /api/set-password`
- `POST /api/2fa/start`
- `POST /api/2fa/confirm`

Posts:

- `GET /api/posts`
- `POST /api/posts`
- `PUT /api/posts/:id`
- `DELETE /api/posts/:id`
- `POST /api/posts/bulk`

System:

- `GET /api/roster`
- `GET /api/stats`
- `POST /api/upload`
- `GET /api/og`
- `POST /api/track`

Admin only:

- `GET /api/users`
- `POST /api/users`
- `PUT /api/users/:id`
- `DELETE /api/users/:id`
- `GET /api/analytics/summary`
- `GET /api/analytics/feed`

## 11) Quick Troubleshooting

- Cannot log in:
- Verify username/password.
- If rate-limited, wait for `Retry-After` before retrying.

- 2FA code invalid:
- Ensure phone time is synced automatically.
- Confirm you are using the correct TOTP app/account entry.

- App does not start on port 4173:
- Check if the port is already in use.
- Change `PORT` in `.env` and restart.

- Upload returns 500 or fails parsing response:
- Make sure the server is restarted after pulling latest changes.
- The upload endpoint now accepts both `file` and `media` multipart fields for compatibility.

- Delete in `All posts` does not disappear immediately:
- Hard refresh once (`Cmd+Shift+R`) to ensure latest `app.js` is loaded.
- Current behavior is in-place list refresh (no full page reload needed).

## 12) Recent Fixes

- Real TOTP 2FA flow with QR enrollment and safer production response.
- Login and 2FA confirm rate limiting.
- Admin RBAC hardening for users/analytics routes and UI.
- Auto port fallback (`PORT` -> next free port) with `PORT_FALLBACK_TRIES`.
- Upload API/client compatibility fixes for multipart field names and error handling.
- Delete flow fixes:
- Immediate UI update in `All posts` after delete.
- Better delete error feedback in UI.
- User delete now handles related sessions safely and blocks self-delete.

## 13) Useful Commands

```bash
npm run dev      # run server in development
npm run start    # run server in basic production mode
npm test         # no automated tests configured yet
```

## 14) Git Publish (Quick)

```bash
cd /Applications/AMPPS/www/content-calendar
git init
git add .
git commit -m "Initial content-calendar source"
git branch -M main
git remote add origin <your-repo-url>
git push -u origin main
```

## 15) License

The project currently declares `ISC` in `package.json`.
