# 17 — Preuves et Vérifications Exécutées

## 1. Environnement d'audit
- **OS :** Windows
- **PHP CLI :** `PHP 8.2.12 (cli) (built: Oct 24 2023 21:15:15)` (`D:\xammpp\php\php.exe`)
- **Node.js :** `v24.19.0`
- **Git HEAD :** `e12572c` (*Fix iOS PWA meta tags, safe-area header spacing, and install guidance*)
- **Fichiers modifiés localement (non committés) :** `public/assets/css/landing-editorial.css`, `public/assets/js/landing.js`, `public/landing.html`
- **MySQL local :** arrêté (`ERROR 2002 (HY000): Can't connect to MySQL server on 'localhost' (10061)`)

## 2. Commandes de vérification exécutées (lecture seule / non destructives)
1. Inventaire récursif du workspace (hors `.git/`, `backups/`, `storage/backups/`).
2. `php -v`, `git log -n 10 --oneline`, `git status -s`.
3. `php -l` sur tous les fichiers `api/*.php`, `app/Core/*.php`, `app/Controllers/*.php`, `config/*.php`, `scripts/*.php` → **`PHP_LINT_OK: all files clean`**.
4. `node tests/*.js` sur les 14 fichiers → **13 PASS / 1 FAIL (`tests/pwa_launch_test.js`)**.
5. `php tests/*.php` sur les 12 fichiers → **7 PASS / 5 bloqués (`exit=255` car MySQL arrêté)**.
6. Scan statique `TODO|FIXME|HACK|XXX|var_dump|print_r|display_errors|Access-Control-Allow-Origin` sur `api/*.php` et `app/Core/*.php` → **0 occurrence**.
7. `mysql.exe -u root mia_hotels -e "SHOW TABLES;"` → **`ERROR 2002` (service arrêté)**.

## 3. Preuves clés par constat
- Mismatch rôles : `app/Core/MiaAccess.php` (`ROLE_PERMISSIONS`) vs `database/mia_schema.sql` (`INSERT INTO roles`, l.31–38).
- Restriction `super_admin` : `api/mia_equipment.php` (l.74), `api/mia_planning.php` (l.82), `api/mia_inventory.php` (l.103), `api/mia_utilities.php` (l.111).
- SLA divergents : `app/Core/WorkOrderLifecycle.php` (`SLA_WINDOWS`).
- Accès média bloqué pour `utilities` : `api/mia_media.php` (l.20) ne liste que `(guest-requests|guest-reports|electricity-readings|work-orders)`.
- Déploiement statique Vercel : `vercel.json` (`routes` retournant `404` sur `/(api|uploads)` et `/.*\.php`).
- `Permissions-Policy` bloquant caméra : `.htaccess` (l.14).
- Régression splash : `tests/pwa_launch_test.js` (l.49).
