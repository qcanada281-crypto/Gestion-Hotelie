# Hotel SaaS

Premium, responsive hotel operations platform built with HTML, CSS, JavaScript, PHP, MySQL and PWA support.

## Requirements

- XAMPP with Apache and PHP 8.1+
- MySQL/MariaDB
- Modern browser

## Setup

1. Import `database/schema.sql` in phpMyAdmin.
2. Copy `.env.example` to `.env` and update database credentials.
3. Open `http://localhost/Gestion hoteliers/public/`.

## Core modules

- Multi-hotel dashboard
- Room inventory and availability
- Customer management
- Reservations
- Payments and invoicing
- Staff roles and permissions
- Reports and audit history

## Installing the PWA

Open the public landing page over HTTPS and select “Installer l’application”.
On Android, the button opens the browser's installation prompt when available;
otherwise it explains how to use Chrome's menu. On iPhone or iPad, open the
page in Safari and use Share > Add to Home Screen. Browser support and menu
labels vary. The button is hidden when the page is already running as an
installed app. Localhost is suitable for development; access from a separate
phone needs a reachable, properly secured server and HTTPS.

The service worker caches only a generic offline message. Hotel pages and API
responses require the server and are not cached by the service worker. The
existing compliance offline queue is a separate feature and is not a general
offline mode for the application. Test installation and sign-in on real devices
after deployment. For production, serve only `public/` over HTTPS. Session
cookies always use `Secure`, `HttpOnly` and `SameSite=Lax`. The old
`SESSION_SECURE` setting no longer overrides them. Use HTTPS for local
testing if your browser rejects secure cookies on loopback HTTP. The
local-admin shortcut requires direct HTTPS on a loopback host on port 8080.

## MIA operations: database safety

The MIA application uses the `mia_hotels` database. Its historical schema and
SQL migration files already exist in `database/`; do not replay them on an
existing database without first inspecting its actual schema and data.
New versioned migrations and the CLI runner are documented in
`database/migrations/README.md`.

Before any database change, export a complete backup using phpMyAdmin's Export
function or your approved database backup tool. Store it outside the web root
and restrict access to authorized administrators. Check that the export
contains the required tables and data. Test the restore in a separately named
test database, never by importing over `mia_hotels`. Compare table counts and
representative records before treating the backup as verified. Protect backups
and establish a retention policy before production deployment.

Guest-incident escalation is checked by `scripts/check_incident_escalations.php`.
On this local Windows installation, the `MIA Incident Escalation` scheduled
task runs it every minute as the signed-in `ch` account with limited privileges.
It requires Windows, that user session and MySQL to be running. Monitor Task
Scheduler's last result and provide an equivalent scheduler on another host.
The administration pages refresh active, unacknowledged alerts every 30 seconds;
confirmation removes the active alert but preserves the escalation record.
WhatsApp delivery is not configured. Running the checker manually may create
real notifications for overdue assignments.

The local XAMPP deployment currently uses `htdocs` as its document root and
some existing pages call legacy `/api/` routes. Root `.htaccess` rules deny
direct HTTP access to private project directories as a compatibility measure;
they do not replace a production virtual host whose document root is `public/`.
Switching to that layout requires updating and testing legacy API URLs first.
Direct HTTP access to `public/uploads/` is denied. The guest-request, meter
reading, work-order report and newly created work-order guest photo APIs issue
authenticated image URLs scoped to the active establishment. Apply versioned
migrations before deploying the new code. Previous direct upload URLs no longer
work; legacy guest-report paths embedded in free-form descriptions need their
ownership reviewed before they can be converted to structured attachments.

For a local backup/restore smoke test, `php scripts/verify_backup.php` exports
`mia_hotels` to `storage/backups/`, imports into a uniquely named temporary
database, compares table names and row counts, then drops only that temporary
database. It does not verify every field or uploaded file, and concurrent writes
can make row-count comparisons fail. The local backup directory is blocked by
Apache, but it remains under the web root and inherits Windows filesystem ACLs;
use a restricted, off-web-root location and tested retention for production.

`php scripts/test_migrations.php` uses an empty temporary database and test-only
fixtures to check successful application, failure recording and blocked retry.
`php tests/media_access_test.php` checks media record lookup for same- and
cross-establishment access using an in-memory database. These checks do not
replace full browser tests or a complete authorization audit.

`php scripts/backup_uploads.php` writes a ZIP of public uploads and employee
photos into `storage/backups/` and checks each archive entry against the source
SHA-256. It excludes `.htaccess` and does not perform a filesystem restore or
encrypt the archive. Database and file backups are separate, not an atomic
snapshot; pause writers or coordinate snapshots when consistency is required.
The inherited Windows ACLs on this local directory must be tightened and an
off-web-root encrypted backup location established before production.
