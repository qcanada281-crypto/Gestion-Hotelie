# 00 — Résumé Exécutif (Audit Global)

**Projet :** MIA HOTELS — Gestion des opérations techniques et maintenance hôtelière  
**Répertoire audité :** `d:\xammpp\htdocs\Gestion hoteliers`  
**Cahier des charges de référence :** `CDC / TEC / 001` (V1, 11/12/2026 — 11 pages, rédigé par Alaoui Mohammed, Responsable Technique MIA Hôtel Mazagan)  
**Document de cadrage secondaire :** `docs/cahier_des_charges_mia_operations_hotelieres.md` (v1.0, 21/12/2026)  
**Date de l'audit :** 27 décembre 2026  
**Mode :** Audit strictement en lecture seule (aucun fichier source, configuration ou base de données modifié)

---

## Verdict global

> **Score global pondéré : 57,5 / 100**  
> **Niveau de maturité : MVP avancé / Pré-pilote (non prêt pour la mise en production définitive sans correction des écarts P0/P1)**

Le projet dispose d'une **base technique solide en PHP 8.2 / MySQL (InnoDB) / JS Vanilla / PWA**, d'un réel effort de sécurité (sessions `HttpOnly`, CSRF `hash_equals`, requêtes préparées PDO, isolation par `establishment_id`, média protégé, sauvegardes scriptées) et de **15 migrations versionnées**. Toutefois, une analyse rigoureuse face au `CDC / TEC / 001` révèle **des écarts fonctionnels et contractuels critiques** qui empêchent aujourd'hui de valider l'ensemble des 12 critères de recette.

---

## Indicateurs clés de conformité (`N = 45` exigences évaluées)

| Indicateur | Nombre | Pourcentage |
|---|---:|---:|
| **CONFORME** | 12 | 26,7 % |
| **PARTIELLEMENT CONFORME** | 14 | 31,1 % |
| **NON CONFORME** | 5 | 11,1 % |
| **ABSENTE** | 11 | 24,4 % |
| **NON VÉRIFIABLE** | 3 | 6,7 % |
| **Total (dénominateur)** | **45** | **100,0 %** |

---

## Synthèse des constats majeurs

### Points forts vérifiés
- **Syntaxe PHP irréprochable :** `php -l` retourne 0 erreur sur l'ensemble des fichiers `api/*.php`, `app/Core/*.php`, `app/Controllers/*.php`, `config/*.php`, `scripts/*.php`.
- **Qualité des tests existants :** **20 tests exécutés réussis** (13/14 tests JS + 7/7 tests PHP autonomes).
- **Socle sécurité sérieux :** cookies `HttpOnly` + `SameSite=Lax`, `session_regenerate_id(true)`, jetons CSRF vérifiés par `hash_equals`, requêtes préparées PDO, cloisonnement `EstablishmentScope`, contrôle d'accès média `MediaAccess`, validation MIME réelle (`finfo`/`getimagesizefromstring`), documents CDC retirés de `public/uploads/` vers `storage/docs/`.
- **Modules métier riches :** cycle de vie OT, préventif avec auto-génération et report motivé, équipements avec QR, compteurs eau/électricité/gaz, stock/achats/prêts, rondes et conformité, messagerie d'incident avec pièces jointes et escalade locale, rapports CSV/JSON/PDF.

### Problèmes critiques / P0 à corriger en priorité
1. **Incohérence des codes de rôles (`HIGH / P0`) :** `app/Core/MiaAccess.php` utilise `general_manager`, `tech_manager`, `procurement`, tandis que `database/mia_schema.sql` insère `group_admin`, `technical_responsible`, `accounting`. De plus, 4 API (`mia_equipment.php`, `mia_planning.php`, `mia_inventory.php`, `mia_utilities.php:save_meter`) restent bloquées sur `MiaAccess::superAdmin($pdo)`.
2. **Non-conformité des délais SLA (`HIGH / P0`) :** `app/Core/WorkOrderLifecycle.php` applique `P1: 15m/2h`, `P2: 2h/8h`, `P3: 24h/48h`, alors que `CDC / TEC / 001` exige **`P1` : immédiat (escalade à 3 min)**, **`P2` : ≤ 5 min prise en charge / 10–15 min résolution (rappels à 4 min et 12 min)**, **`P3` : 24–48 h**.
3. **Absence totale du Registre des Avoirs fournisseurs (`ABSENTE / P0`)** et du **contrôle bloquant (stock + avoirs)** avant toute demande d'achat (Module 5, critère de recette n°6).
4. **Sortie de stock libre encore possible (`NON CONFORME / P0`) :** le CDC interdit formellement toute sortie magasin non rattachée à un OT, une chambre ou un équipement (`EXIGENCE 2 – RATTACHER`).
5. **Liens d'images cassés (`HIGH / P1`) :** `public/assets/js/utilities.js` et `garden-pool.js` pointent directement vers `uploads/utilities/...`, bloqué par `public/uploads/.htaccess` (403 Forbidden) et non pris en charge par `api/mia_media.php`.
6. **Régression de test confirmée (`MEDIUM / P1`) :** `tests/pwa_launch_test.js` échoue (1/14 test JS) car l'écran de lancement a été activé sur les navigateurs ordinaires, contrairement au contrat testé.
7. **Déploiement backend absent sur Vercel (`HIGH / P0`) :** `vercel.json` déploie uniquement un frontend statique (`404` sur `/api/*`, `/uploads/*`, `*.php`).

---

## Limites de l'audit

- **MySQL arrêté localement** lors de l'exécution (`ERROR 2002: Can't connect to MySQL server on 'localhost' (10061)`). Par conséquent, les 5 tests PHP dépendant de MySQL n'ont pas pu être exécutés et l'inspection live des tables/données est marquée `NON VÉRIFIABLE`.
- **Aucune navigation visuelle automatisée en direct** n'a été relancée durant cet audit ; l'analyse UI/UX s'appuie sur le code source HTML/CSS/JS et les captures déjà présentes dans `tmp/`.
- **Outils externes non installés** (SonarQube, PHPStan, ESLint, wkhtmltopdf/Playwright) : aucune métrique fictive n'est rapportée.
