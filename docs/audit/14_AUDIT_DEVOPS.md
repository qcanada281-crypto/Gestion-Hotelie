# 14 — Audit DevOps et Production Readiness

## 1. État réel de l'environnement et du déploiement

| Critère | État actuel | Verdict |
|---|---|---|
| **Gestion de version (Git)** | Dépôt Git actif, synchronisé avec GitHub (`origin/main`), commit HEAD `e12572c` | **Bon** |
| **Modifications locales non committées** | 3 fichiers modifiés (`landing-editorial.css`, `landing.js`, `landing.html` — barre marquee) | **À committer** |
| **Déploiement Vercel (`vercel.json`)** | Static-only (`vercel-public/`), renvoie **404** sur `/api/*`, `/uploads/*`, `*.php` | **Démo UI uniquement** (pas d'hébergement backend PHP/MySQL) |
| **Hébergement local XAMPP** | Racine web sur `htdocs` ; `.htaccess` bloque les dossiers privés | **Insuffisant pour production** (VirtualHost `DocumentRoot = public/` requis) |
| **Variables d'environnement** | `.env` local (exclu Git) + `.env.example` | **Bon** |
| **CI/CD** | Aucun workflow `.github/workflows/*.yml` | **Absent** |
| **Tâche planifiée escalade** | `scripts/check_incident_escalations.php` (Windows Task Scheduler local uniquement) | **Non portable** (prévoir cron Linux en production) |
| **Sauvegarde / Restauration** | Scripts CLI manuels (`verify_backup.php`, `backup_uploads.php`, `verify_file_restore.php`) | **Partiel** (pas de cron quotidien chiffré hors racine web ni politique 5 ans) |
| **Observabilité / Monitoring** | Fichiers `php-server-*.log` locaux + `error_log` basique | **Faible** |
| **HTTPS / Cookies sécurisés** | `SESSION_SECURE=false` par défaut en local | **À activer en production** |

## 2. Verdict Production Readiness

> **Non prêt pour une mise en production définitive en l'état.**

Conditions obligatoires avant la mise en service à **MIA Mazagan** :
1. Héberger le **backend PHP 8.2 + MySQL/MariaDB** sur un serveur VPS/Cloud sécurisé en **HTTPS** (Vercel ne servant que du statique).
2. Configurer le `DocumentRoot` du VirtualHost sur `public/` uniquement (après unification des appels `../api/` → `api/`).
3. Activer `SESSION_SECURE=true`, la CSP stricte et `Permissions-Policy: camera=(self)`.
4. Mettre en place un **cron quotidien** pour : génération OT préventifs, escalade SLA (`3/4/12 min`), sauvegarde chiffrée DB + fichiers hors racine web (avec test de restauration mensuel).
5. Ajouter un pipeline **GitHub Actions** exécutant `php -l` et la suite de tests automatisés.
