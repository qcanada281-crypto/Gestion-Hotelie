# SECURITY AND CODE QUALITY AUDIT — **MIA HOTELS (`Gestion hoteliers`)**

- **Date de l’audit :** 2026-12-30
- **Référence Git (HEAD) :** `635852c` — *Harden guest requests, employee registration, and disable legacy auth endpoint*
- **Mode d’exécution :** `AUDIT ONLY` (lecture seule stricte — aucun fichier source modifié, aucun commit/push/déploiement effectué, aucun secret divulgué)
- **Périmètre :** `api/`, `public/api/`, `app/Core/`, `config/`, `database/migrations/`, `public/*.html`, `public/assets/js/`, `public/assets/css/`, `.htaccess`, `.gitignore`, `scripts/deploy/`, `tests/`

---

## A. Executive Summary

### 1. État général du projet
**MIA HOTELS (`Gestion hoteliers`)** est une plateforme SaaS / GMAO de gestion de la maintenance hôtelière développée en **PHP 8.2 vanilla + MySQL/MariaDB (PDO)** côté backend et **HTML/CSS/JavaScript vanilla (PWA)** côté frontend, **sans aucune dépendance runtime tierce** (`composer.json` : absent, `package.json` : absent).

### 2. Niveau de sécurité actuel (après les correctifs `c18150f` et `635852c`)
- **Niveau global :** **Bon / Intermédiaire solide (76 / 100)**.
- **Vulnérabilités critiques actives :** **0**.
- Les risques majeurs identifiés précédemment (IDOR sur `api/mia_users.php`, absence de rate limiting sur `login` / `guest_requests` / `employee_registration`, absence de validation binaire des images base64, exposition de `temporary_password`, `Csrf::start()` sans flags cookie, endpoint legacy `api/auth.php`, suivi Git de `tmp/` et `backups/`) ont été **corrigés et vérifiés en local** dans les commits `c18150f` et `635852c`.
- **Risque opérationnel principal restant :** Les **7 fichiers durcis** ne sont **pas encore déployés sur InfinityFree** (le live possède toujours l’ancienne version sur ces fichiers) et les en-têtes `HSTS` / `CSP-Report-Only` ne sont pas encore reportés dans `/htdocs/.htaccess` sur InfinityFree.

### 3. Niveau de qualité du code et dette technique
- **Syntaxe PHP :** **78 / 78 fichiers** (`api/`, `public/api/`, `app/Core/`) passent `php -l` avec **0 erreur**.
- **Tests PHP hors MySQL :** **8 / 8 PASS**.
- **Tests JS :** **15 / 16 PASS** (`tests/pwa_launch_test.js` échoue sur une assertion `data-i18n="officialSite"` devenue obsolète après modification de `public/landing.html`).
- **Dette technique principale :** duplication de `esc()` dans **13 fichiers JS**, **33 appels** codés en dur `database('mia_hotels')` (atténués dans `config/database.php`), fichiers JS/PHP volumineux (`messages.js` : 548 lignes, `mia_work_orders.php` : 423 lignes), et `innerHTML` largement utilisé avec échappement manuel.

### 4. Préparation à la production
- **Démonstration / Staging sur InfinityFree :** **Oui**, dès que les 7 fichiers durcis de `scripts/deploy/upload-security-fixes.ps1` sont publiés via FTPS et que `HSTS`/`CSP-Report-Only` sont ajoutés dans `/htdocs/.htaccess`.
- **Production réelle multi-hôtels :** **Conditionnel** — il faudra migrer vers un hébergement PHP 8.2+ / MySQL permettant **`DocumentRoot = public/`**, passer la **CSP de `Report-Only` à `Enforce`**, activer les sauvegardes automatiques testées, et exécuter les **5 tests d’intégration MySQL** en environnement isolé.

---

## B. Cartographie du projet & inventaire des outils

### 1. Stack réelle & volumétrie vérifiée

| Composant | Nombre de fichiers | Technologie / Rôle |
|---|---:|---|
| `api/*.php` | 32 | Endpoints REST/JSON backend (auth, OT, équipements, stock, conformité, utilitaires, rapports, chat, utilisateurs) |
| `public/api/*.php` | 30 | Wrappers exposant `api/*.php` sous `public/` + `public/api/mia_home.php` (agrégateur tableau de bord) |
| `app/Core/*.php` | 16 | Services métier & sécurité (`Auth`, `Csrf`, `MiaAccess`, `EmployeePassword`, `ChatAttachment`, `MediaAccess`, `WorkOrderLifecycle`, etc.) |
| `public/*.html` | 24 | Pages web / PWA (admin, employé, landing, login, messagerie, utilitaires, inventaire, conformité, rapports) |
| `public/assets/js/*.js` | 48 | Modules JS vanilla (appels `fetch`, i18n FR/AR, file offline, QR SVG local, polling notifications) |
| `public/assets/css/*.css` | 35 | Feuilles de style modulaires LTR/RTL |
| `database/migrations/*.php` | 17 | Migrations PHP idempotentes |
| `tests/*.php` | 13 | Tests unitaires et d’intégration PHP |
| `tests/*.js` | 16 | Tests unitaires et de build JS |
| Dépendances tierces | 0 | Aucun `composer.json`, aucun `package.json`, aucun `vendor/` ou `node_modules/` |

### 2. Outils réellement exécutés vs indisponibles

| Outil | Statut | Résultat |
|---|---|---|
| `php -l` (PHP 8.2.12 XAMPP) | Exécuté | **78 / 78 fichiers OK, 0 erreur** |
| PHP CLI (8 tests hors MySQL) | Exécuté | **8 / 8 PASS** (`chat_attachment_backup_test.php`, `chat_attachment_validation_test.php`, `employee_password_test.php`, `establishment_scope_test.php`, `incident_acknowledgement_test.php`, `media_access_test.php`, `reports_rbac_test.php`, `work_order_lifecycle_test.php`) |
| Node.js `v24.19.0` (16 tests JS) | Exécuté | **15 / 16 PASS** (`pwa_launch_test.js` : FAIL sur `officialSite`) |
| PowerShell static scans (`Select-String`, `git ls-files`) | Exécuté | 0 secret provider regex détecté, 0 fichier `.env`/`tmp/`/`backups/`/`*.log` suivi par Git |
| `phpstan`, `psalm`, `semgrep`, `gitleaks`, `trivy`, `eslint`, `jscpd`, `openssl`, `OWASP ZAP` | Indisponibles | Non installés sur la machine — aucune installation effectuée conformément aux règles |
| Tests PHP dépendant de MySQL (5 tests) | Non exécutés | Base MySQL locale non requise/non vérifiée dans ce run en lecture seule |

---

## C. Tableau des vulnérabilités et constats vérifiés

> **Classification :** `CRITICAL` / `HIGH` / `MEDIUM` / `LOW` / `INFORMATIONAL`.  
> **Note :** Les vulnérabilités marquées **`[CORRIGÉ EN LOCAL]`** sont corrigées dans le dépôt Git (`c18150f` / `635852c`) mais restent **en attente de déploiement FTPS sur InfinityFree**.

| ID | Titre | Sévérité | CWE / OWASP | Fichier & ligne | Statut / Confiance | Description, impact & recommandation |
|---|---|---|---|---|---|---|
| `SEC-01` | Dérive sécurité entre Git et InfinityFree (7 fichiers durcis non publiés) | **HIGH** | CWE-1021 / A05:2021 | `scripts/deploy/upload-security-fixes.ps1` | **Confirmé** (Élevée) | Les correctifs `mia_auth.php`, `mia_users.php`, `mia_guest_requests.php`, `mia_employee_registration.php`, `auth.php`, `Csrf.php`, `home-data.js` sont sur GitHub mais pas encore déployés sur InfinityFree. **Action :** exécuter le déploiement FTPS TLS 1.2 + ajouter `HSTS`/`CSP-Report-Only` dans `/htdocs/.htaccess`. |
| `SEC-02` | `DocumentRoot = htdocs/` sur InfinityFree (hébergement partagé) | **HIGH** | CWE-200 / A05:2021 | `.htaccess` (InfinityFree) | **Confirmé** (Élevée) | Sur InfinityFree, `.env`, `config/`, `app/`, `database/` vivent sous `htdocs/` et leur protection dépend uniquement de `.htaccess`. **Recommandation :** pour la production réelle, migrer vers un hébergement configuré avec **`DocumentRoot = public/`**. |
| `SEC-03` | CSP en mode `Report-Only` uniquement & absence de nonce/hash | **MEDIUM** | CWE-79 / A05:2021 | `.htaccess:20` | **Confirmé** (Élevée) | La politique CSP est en `Content-Security-Policy-Report-Only` avec `'unsafe-inline'`. Elle n’empêche pas l’exécution d’un script injecté. **Recommandation :** observer les rapports puis migrer vers `Content-Security-Policy` en mode bloquant sans `'unsafe-inline'` sur `script-src`. |
| `SEC-04` | Surface XSS DOM étendue (`innerHTML` dans 32 fichiers JS) | **MEDIUM** | CWE-79 / A03:2021 | `app.js` (15), `inventory.js` (10), `home-modern.js` (9), `messages.js` (9) | **Risque potentiel** (Moyenne) | La plupart des fichiers utilisent une fonction `esc()`, mais un seul oubli combiné à `'unsafe-inline'` créerait un XSS stocké. **Recommandation :** mutualiser `esc()` dans un helper unique et migrer progressivement vers `textContent` / `createElement`. |
| `SEC-05` | Rate limiting adossé à `audit_logs` + `REMOTE_ADDR` brut | **MEDIUM** | CWE-307 / API4:2023 | `api/mia_auth.php:20-34`, `api/mia_guest_requests.php:28-36` | **Risque potentiel** (Moyenne) | L’anti-brute-force s’appuie sur `audit_logs` (pas d’index dédié `(action, ip_address, created_at)` vérifié en prod) et sur `REMOTE_ADDR`. Sous NAT partagé (hôtel/mobile), 15 échecs IP peuvent bloquer d’autres utilisateurs ; un `audit_logs` volumineux peut ralentir le login. **Recommandation :** table dédiée `rate_limits` avec index et nettoyage périodique. |
| `SEC-06` | `api/dashboard.php` legacy toujours présent (inutilisé) | **LOW** | CWE-1059 / API9:2023 | `api/dashboard.php:1-31` | **Confirmé** (Élevée) | Aucune référence dans `public/` ou `tests/`. Utilise l’ancien format `Auth::requireLogin()` (`$_SESSION['user']`) et la table legacy `rooms`/`hotel_users`. **Recommandation :** désactiver en `410 Gone` ou supprimer dans un commit de nettoyage. |
| `SEC-07` | Coexistence de deux systèmes de session (`user` vs `mia_user`) | **LOW** | CWE-287 / A07:2021 | `app/Core/Auth.php:16-32`, `app/Core/MiaAccess.php:28` | **Confirmé** (Élevée) | `Auth::login()` alimente `$_SESSION['user']` tandis que `MiaAccess::user()` lit `$_SESSION['mia_user']`. Source potentielle de confusion. **Recommandation :** conserver uniquement `mia_user` et retirer les helpers legacy. |
| `SEC-08` | `technical_lots` global (non isolé par `establishment_id`) | **LOW** | CWE-639 / API1:2023 | `api/mia_lots.php:21-118` | **Confirmé** (Élevée) | Table partagée entre tous les établissements : la modification/suppression par un `super_admin` d’un hôtel impacte tous les autres. **Recommandation :** restreindre l’édition globale au `admin_profile === 'principal'` ou ajouter une isolation par établissement. |
| `SEC-09` | 33 appels codés en dur `database('mia_hotels')` | **INFORMATIONAL** | CWE-1188 | `api/*.php` (32), `public/api/mia_home.php:12` | **Confirmé** (Élevée) | Atténué par `config/database.php:21-26` qui redirige `'mia_hotels'` vers `DB_DATABASE` du `.env`. **Recommandation :** remplacer progressivement par `database()`. |
| `SEC-10` | `localStorage` / `sessionStorage` utilisés dans 20 fichiers JS | **INFORMATIONAL** | CWE-922 | `public/assets/js/*.js` | **Confirmé** (Élevée) | Usage majoritairement bénin (langue, état UI, `mia-session-revision`). À surveiller pour ne jamais y stocker de jeton d’auth ou donnée sensible client. |
| `FIX-01` | IDOR `establishment_id` & absence d’audit `action=status` | **HIGH** | CWE-639 / API1:2023 | `api/mia_users.php` | **`[CORRIGÉ EN LOCAL]`** (`c18150f`) | Corrigé : `establishment_id` forcé depuis la session, blocage des modifications multi-établissements, journalisation `employee.status_changed`, `temporary_password` retiré, anciennes photos supprimées. |
| `FIX-02` | Absence de rate limiting sur `login`, `guest_requests`, `employee_registration` | **HIGH** | CWE-307 / API4:2023 | `api/mia_auth.php`, `api/mia_guest_requests.php`, `api/mia_employee_registration.php` | **`[CORRIGÉ EN LOCAL]`** (`c18150f`, `635852c`) | Corrigé : `429` après 5 échecs compte/IP ou 15/IP (15 min) sur login, 10 requêtes/15 min sur `guest_requests`, 5/heure sur `employee_registration`. |
| `FIX-03` | Upload base64 sans vérification réelle du contenu binaire | **HIGH** | CWE-434 / A04:2021 | `api/mia_guest_requests.php:12-26` | **`[CORRIGÉ EN LOCAL]`** (`635852c`) | Corrigé : vérification stricte via `getimagesizefromstring($data)` et extension dérivée du vrai MIME. |
| `FIX-04` | `tmp/` et `backups/` suivis par Git (232 fichiers) | **HIGH** | CWE-538 / A05:2021 | `.gitignore`, Git index | **`[CORRIGÉ EN LOCAL]`** (`c18150f`) | Corrigé : ajout à `.gitignore` + `git rm -r --cached tmp backups` (`0` fichier suivi restant). |
| `FIX-05` | `Csrf::start()` sans flags cookie | **MEDIUM** | CWE-614 / CWE-1004 | `app/Core/Csrf.php:6` | **`[CORRIGÉ EN LOCAL]`** (`c18150f`) | Corrigé : délègue à `Auth::start()` (`httponly`, `samesite=Lax`, `secure` selon `SESSION_SECURE`). |
| `FIX-06` | Endpoint legacy `api/auth.php` exposé sans CSRF/rate limit | **MEDIUM** | CWE-352 / API9:2023 | `api/auth.php:1-5` | **`[CORRIGÉ EN LOCAL]`** (`635852c`) | Corrigé : désactivé en `410 Gone`. |

---

## D. Rapport de duplication & dette technique

| Duplication / Dette | Fichiers concernés | Type | Impact | Stratégie de refactoring | Risque de régression |
|---|---|---|---|---|---|
| Fonction d’échappement HTML `esc()` dupliquée **13 fois** | `admin-activity.js`, `compliance.js`, `electricity-meters-phase2.js`, `equipment.js`, `garden-pool.js`, `guest-assignment.js`, `home-actions.js`, `home-modern.js`, `inventory.js`, `planning.js`, `reports.js`, `staff-shifts-summary.js`, `utilities.js` | Exacte / Fonctionnelle | Maintenance difficile, risque d’incohérence XSS | Extraire dans un petit module partagé `public/assets/js/dom-utils.js` | Faible |
| Bootstrap répétitif des endpoints (`require_once` + `database('mia_hotels')` + `Response::error` catch) | 32 fichiers `api/*.php` | Structurelle | Verbosité, 33 occurrences de `'mia_hotels'` codé en dur | Créer `app/Core/bootstrap.php` (ou helper `mia_boot()`) | Moyen |
| Fichiers volumineux (complexité élevée) | `public/assets/js/messages.js` (548 lignes), `api/mia_work_orders.php` (423 lignes), `public/assets/js/qr-code.js` (285 lignes), `public/assets/js/inventory.js` (279 lignes) | Complexité | Lisibilité et testabilité réduites | Découper `messages.js` (UI / API / pièces jointes) et `mia_work_orders.php` (actions dans un service) | Moyen |
| Endpoint mort + test obsolète | `api/dashboard.php` (mort), `tests/pwa_launch_test.js` (`officialSite`) | Code mort / test désynchronisé | Faux positifs CI | Retirer `api/dashboard.php` et aligner `pwa_launch_test.js` sur `public/landing.html` | Faible |

---

## E. Audit des dépendances & Supply Chain

- **Dépendances runtime tierces :** **0** (ni `composer.json`, ni `package.json`).
- **Avantage :** surface d’attaque supply-chain quasi nulle (aucune CVE `npm` / `composer` transitive).
- **Point d’attention :** l’absence de dépendances impose de maintenir en interne `public/assets/js/qr-code.js` (générateur SVG maison), `app/Core/Auth.php`, `app/Core/Csrf.php` et les helpers XSS/rate-limit — d’où l’importance de tests unitaires stricts.
- **Externe :** le déploiement Vercel est statique uniquement (`vercel.json` + `scripts/build-vercel-static.js`).

---

## F. Security Scorecard (sur 100)

| Catégorie | Score | Justification & limites |
|---|---:|---|
| **Sécurité globale** | **76 / 100** | Solide en local après `c18150f`/`635852c`, pénalisé par les 7 fichiers non déployés sur InfinityFree et CSP en `Report-Only` |
| **Authentification** | **82 / 100** | `password_hash`, `session_regenerate_id(true)`, rate limit login, `EmployeePassword` exemplaire ; reste double format session legacy |
| **Autorisation (RBAC/IDOR)** | **80 / 100** | `MiaAccess` recharge le rôle depuis la DB, `mia_users.php` et `mia_guest_requests.php` durcis ; `technical_lots` reste global |
| **Protection des données** | **80 / 100** | `public/uploads/.htaccess` en `Require all denied`, `temporary_password` retiré, `.env` hors Git, 0 secret détecté |
| **Sécurité des API** | **78 / 100** | PDO paramétré (`ATTR_EMULATE_PREPARES => false`), CSRF systématique, validation uploads ; `api/dashboard.php` mort à retirer |
| **Sécurité des dépendances** | **95 / 100** | 0 dépendance runtime tierce (surface CVE minimale) |
| **Sécurité de l’infrastructure** | **62 / 100** | Pipeline FTPS TLS 1.2 + SHA-256 très propre, mais InfinityFree impose `htdocs/` et CSP/HSTS ne sont pas encore en production |
| **Architecture** | **72 / 100** | Bonne séparation `app/Core/` + `api/` + `public/`, mais duplication du bootstrap PHP et `esc()` JS |
| **Qualité du code** | **74 / 100** | `declare(strict_types=1)` cohérent, 78/78 `php -l` OK ; quelques fichiers longs (`messages.js`, `mia_work_orders.php`) |
| **Maintenabilité** | **72 / 100** | Claire et sans sur-ingénierie, mais manque de mutualisation (`esc()`, `database()`) |
| **Couverture des tests** | **70 / 100** | 8/8 PHP hors MySQL PASS, 15/16 JS PASS ; 5 tests MySQL non exécutés ici et 1 test JS obsolète |
| **Préparation à la production** | **68 / 100** | Prêt pour **Demo/Staging** après FTPS deploy ; production réelle nécessite `DocumentRoot = public/`, CSP enforce et sauvegardes automatiques |

> **Limites des scores :** audit statique en lecture seule sans test d’intrusion dynamique (OWASP ZAP), sans Semgrep/PHPStan/Gitleaks et sans exécution live de la suite MySQL.

---

## G. Plan de remédiation priorisé

| Priorité | ID | Action | Fichiers concernés | Effort | Risque de régression |
|---|---|---|---|---|---|
| **P0** | `REM-01` | Déployer les **7 fichiers durcis** sur InfinityFree via FTPS (TLS 1.2 + SHA-256) | `scripts/deploy/upload-security-fixes.ps1` | 5 min | Faible |
| **P0** | `REM-02` | Ajouter `HSTS` et `Content-Security-Policy-Report-Only` dans `/htdocs/.htaccess` sur InfinityFree (sans écraser `RewriteBase /`) | `/htdocs/.htaccess` (distant) | 5 min | Faible |
| **P1** | `REM-03` | Désactiver `api/dashboard.php` (`410 Gone`) et corriger `tests/pwa_launch_test.js` | `api/dashboard.php`, `tests/pwa_launch_test.js` | 15 min | Faible |
| **P1** | `REM-04` | Déplacer le rate limiting dans une table dédiée `rate_limits` avec index `(scope, bucket, created_at)` et purge | `database/migrations/`, `api/mia_auth.php`, `api/mia_guest_requests.php`, `api/mia_employee_registration.php` | 2 h | Faible |
| **P1** | `REM-05` | Migrer vers un hébergement de production avec **`DocumentRoot = public/`** et passer la **CSP en mode bloquant** | Infrastructure / `.htaccess` | 1–2 h | Moyen |
| **P2** | `REM-06` | Unifier les sessions (retirer `$_SESSION['user']` legacy) et restreindre l’édition globale de `technical_lots` | `app/Core/Auth.php`, `api/mia_lots.php` | 1 h | Moyen |
| **P2** | `REM-07` | Mutualiser `esc()` dans un helper partagé et remplacer les `database('mia_hotels')` par `database()` | `public/assets/js/*.js`, `api/*.php` | 2 h | Faible |
| **P3** | `REM-08` | Découper `messages.js` et `mia_work_orders.php`, et exécuter les 5 tests MySQL en CI/local | `public/assets/js/messages.js`, `api/mia_work_orders.php`, `tests/` | 4 h | Moyen |

---

## H. Éléments non vérifiés / limites

- Aucun test dynamique offensif (CSRF replay, brute-force réel, fuzzing HTTP) n’a été lancé sur InfinityFree.
- Les 5 tests PHP nécessitant MySQL actif n’ont pas été relancés lors de cet audit en lecture seule.
- L’historique Git antérieur à `635852c` contient les anciens commits `tmp/` (notamment `8eb1702`) ; seule une réécriture d’historique (non recommandée sans coordination) les effacerait des anciens commits.
- L’absence de vulnérabilités critiques détectées ne constitue jamais une garantie absolue de sécurité.

---

*Rapport généré en mode `AUDIT ONLY`. En attente de votre autorisation explicite avant toute modification ou déploiement.*
