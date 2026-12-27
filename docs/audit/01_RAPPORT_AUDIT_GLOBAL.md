# 01 — Rapport d'Audit Global

## 1. Contexte et périmètre

Le présent rapport synthétise l'audit complet du projet **MIA HOTELS — Gestion des opérations techniques**, situé dans `d:\xammpp\htdocs\Gestion hoteliers`.  
Conformément aux règles strictes d'audit :
- Aucun fichier source n'a été modifié.
- Aucune dépendance n'a été installée.
- Aucune opération destructive ou écriture en base de données n'a été exécutée.
- Aucun secret (`.env`, mots de passe, clés) n'est affiché.

## 2. Stack technique réellement détectée

| Couche | Technologie vérifiée | Version / Preuve |
|---|---|---|
| **Backend** | PHP procédural + classes `app/Core/` | PHP `8.2.12` (CLI Windows XAMPP) |
| **Base de données** | MySQL / MariaDB (InnoDB, `utf8mb4`) | Schémas SQL dans `database/` + 15 migrations PHP |
| **Frontend** | HTML5, CSS3, JavaScript Vanilla (ES6+) | 24 pages HTML dans `public/*.html` |
| **Mobilité** | PWA (`manifest.json`, `sw.js`, `offline.html`) | Cache shell uniquement (`mia-hotels-shell-v9`) |
| **Hors ligne ciblé** | IndexedDB (`mia_offline_db`) | `public/assets/js/offline-queue.js` (page `compliance.html`) |
| **Tests** | Scripts PHP autonomes + Node.js (`assert`) | Node `v24.19.0`, 12 tests PHP, 14 tests JS |
| **Déploiement** | XAMPP Apache (local) + Vercel static-only | `.htaccess`, `vercel.json`, `scripts/build-vercel-static.js` |

**Dépendances tierces :** Aucun `composer.json` ni `package.json` détecté — le projet repose sur zéro dépendance framework (HTML/CSS/JS/PHP natifs).

## 3. Cartographie synthétique du projet

- `api/` : 30 endpoints PHP (dont 3 fichiers hérités : `auth.php`, `dashboard.php`, `health.php`).
- `app/Core/` : 13 classes métier/infrastructure (`Auth`, `Csrf`, `Response`, `MiaAccess`, `EstablishmentScope`, `MediaAccess`, `ChatAttachment`, `IncidentAcknowledgement`, `OnDutyStaff`, `WorkOrderLifecycle`, `PreventiveService`, `InventoryService`, `ComplianceService`, `UtilityService`). *(Note : `ChatAttachment.php` et `IncidentAcknowledgement.php` confirment une évolution récente du module messagerie d'incident.)*
- `config/` : configuration de connexion PDO (`mia_hotels` et schéma historique).
- `database/` : 7 fichiers SQL historiques + 15 migrations versionnées dans `database/migrations/`.
- `public/` : 24 pages HTML, feuilles CSS dédiées, JS modulaires, proxies `public/api/*.php`, assets PWA et `public/uploads/` (bloqué par `.htaccess`).
- `scripts/` : 13 scripts CLI (migrations, vérifications sauvegarde/restauration, escalade planifiée, build statique Vercel).
- `storage/` : stockage hors web (`storage/docs/` avec les 2 PDF du CDC, `storage/employee-photos/`, `storage/chat-attachments/`, `storage/backups/`, `storage/reports/`).
- `tests/` : 12 tests PHP et 14 tests JS.
- `docs/` : 3 documents de cadrage/exploitation.

## 4. Résultats clés des vérifications automatisées

- **Lint PHP (`php -l`) :** 0 erreur sur l'ensemble des fichiers PHP contrôlés.
- **Tests JavaScript (`node tests/*.js`) :** **13 réussis / 14 exécutés**, **1 échec confirmé** (`tests/pwa_launch_test.js`).
- **Tests PHP (`php tests/*.php`) :** **7 réussis / 12 exécutés**, **5 bloqués (`exit=255`)** car le serveur MySQL local n'était pas démarré au moment de l'audit.

## 5. Référentiels documentaires identifiés

1. **Référence contractuelle principale :** `storage/docs/cahier charge en arabe.pdf` et `storage/docs/cahiers charge projects jestion hotels.pdf` (`CDC / TEC / 001`, V1, 11/12/2026, 11 pages, MIA Hôtel Mazagan).
2. **Document de cadrage interne complémentaire :** `docs/cahier_des_charges_mia_operations_hotelieres.md` (v1.0, 21/12/2026).
3. **Note technique héritée obsolète :** `README.md` (mentionne encore les fonctionnalités PMS génériques « Reservations, Payments and invoicing » qui ne correspondent pas au noyau MIA).

## 6. Conclusion générale

Le projet a dépassé le stade de simple maquette et constitue un **MVP technique avancé** couvrant l'ossature des 8 modules attendus par `CDC / TEC / 001` (sauf le Registre des Avoirs et certains workflows réglementaires). L'enjeu principal avant l'exploitation pilote en janvier à **MIA Mazagan** consiste à **aligner strictement les règles métier (SLA, rôles, sorties stock rattachées, clôture obligatoire, avoirs fournisseurs)** et à **sécuriser le déploiement backend HTTPS**.
