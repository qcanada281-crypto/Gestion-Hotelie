# 10 — Audit de Sécurité (OWASP)

## 1. Synthèse des protections vérifiées

| Domaine | État constaté | Preuve |
|---|---|---|
| **Authentification & Sessions** | `session_regenerate_id(true)`, `HttpOnly`, `SameSite=Lax`, rechargement systématique du rôle et du statut actif depuis MySQL à chaque requête | `app/Core/Auth.php`, `app/Core/MiaAccess.php` |
| **Protection CSRF** | Jetons 32 octets aléatoires (`random_bytes`), validation `hash_equals`, injection automatique via `mia-session.js` | `app/Core/Csrf.php`, `public/assets/js/mia-session.js` |
| **Injection SQL (OWASP A03)** | Requêtes préparées PDO utilisées dans les services et APIs examinés | `app/Core/*.php`, `api/mia_*.php` |
| **Cloisonnement multi-tenant (A01)** | Vérification `establishment_id` dans `EstablishmentScope`, `MediaAccess`, `mia_work_orders.php`, `InventoryService`, `UtilityService`, `ComplianceService` | `tests/establishment_scope_test.php`, `tests/media_access_test.php` |
| **Upload de fichiers** | Vérification MIME réelle (`finfo` / `getimagesizefromstring`), taille max 5 Mo, noms aléatoires hexadécimaux, extension forcée | `api/mia_utilities.php`, `api/mia_work_orders.php`, `api/mia_work_order_report.php` |
| **Exposition de documents internes** | PDF du CDC déplacés hors de `public/uploads/` vers `storage/docs/` (protégé par `storage/.htaccess`) | `tests/reports_rbac_test.php` |
| **En-têtes HTTP** | `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `ServerSignature Off`, `Options -Indexes` | `.htaccess` |
| **Secrets** | `.env` présent localement et exclu de Git via `.gitignore` (non affiché dans ce rapport) | `.gitignore` |

## 2. Vulnérabilités et risques classés par sévérité

| ID | Sévérité | Constat | Statut | Preuve | Recommandation |
|---|---|---|---|---|---|
| SEC-F01 | **High** | **Incohérence des codes de rôles RBAC** (`MiaAccess.php` vs `mia_schema.sql`) + 4 APIs restreintes à `super_admin` | Confirmé | `app/Core/MiaAccess.php`, `database/mia_schema.sql`, `api/mia_equipment.php`, `mia_planning.php`, `mia_inventory.php`, `mia_utilities.php` | Unifier les rôles par migration et appliquer `requirePermission()` |
| SEC-F02 | **High** | **Accès médias `utilities` incohérent** : `utilities.js` et `garden-pool.js` pointent directement vers `uploads/utilities/...` (bloqué par `public/uploads/.htaccess` → 403), et `api/mia_media.php` n'autorise pas encore `utilities` | Confirmé | `api/mia_media.php` (l.20), `public/assets/js/utilities.js`, `garden-pool.js` | Étendre `MediaAccess` + `mia_media.php` au dossier `utilities` et supprimer tout chemin direct |
| SEC-F03 | **High** | **Racine web XAMPP exposant la structure parent** : même si `.htaccess` bloque `app|config|database|storage|...`, une mauvaise configuration serveur/nginx ignorerait `.htaccess` | Risque potentiel (déploiement) | `.htaccess`, `README.md` | En production, pointer `DocumentRoot` exclusivement vers `public/` |
| SEC-F04 | **Medium** | **`SESSION_SECURE=false` par défaut** : risque de cookie transmis en clair si HTTPS n'est pas forcé | Risque potentiel | `app/Core/Auth.php` (l.9) | Forcer HTTPS + `SESSION_SECURE=true` en production |
| SEC-F05 | **Medium** | **Absence de `Content-Security-Policy` (CSP)** dans `.htaccess` | Risque potentiel | `.htaccess` | Ajouter une CSP stricte compatible avec les scripts/styles locaux |
| SEC-F06 | **Medium** | **`Permissions-Policy` bloque caméra/micro** (`camera=(), microphone=()`) | Confirmé | `.htaccess` (l.14) | Autoriser `camera=(self)` si scan QR / prise de photo directe requis |
| SEC-F07 | **Low** | **Service QR externe (`api.qrserver.com`)** appelé lors de l'affichage du QR équipement (fuite potentielle du code interne d'équipement vers un tiers) | Confirmé | `public/assets/js/equipment.js` | Générer les QR codes localement (JS ou PHP sans appel externe) |
| SEC-F08 | **Low** | **Absence de rate-limiting** sur la connexion et le formulaire public d'urgence client | Risque potentiel | `api/mia_auth.php`, `api/mia_guest_requests.php` | Ajouter limitation par IP/session et journalisation des tentatives |
| SEC-F09 | **Informational** | `api/mia_reports.php` génère un export JSON non chiffré sans journalisation de l'événement d'export | Confirmé | `api/mia_reports.php` | Journaliser `report.exported` dans `audit_logs` |

## 3. Remarque

Aucun test offensif ni tentative d'exploitation n'a été réalisé. Aucun mot de passe, clé ou contenu `.env` n'est reproduit.
