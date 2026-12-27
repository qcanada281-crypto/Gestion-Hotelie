# 08 — Audit de la Qualité du Code

## 1. Analyse statique exécutée

- **`php -l` (PHP 8.2.12 CLI) :** **0 erreur de syntaxe** sur l'ensemble des fichiers `api/*.php`, `app/Core/*.php`, `app/Controllers/*.php`, `config/*.php`, `scripts/*.php`.
- **Recherche statique `TODO/FIXME/HACK/var_dump/print_r/display_errors` :** **0 occurrence** dans `api/*.php` et `app/Core/*.php`.
- **Outils non installés (non exécutés) :** SonarQube/SonarCloud, PHPStan, ESLint.

## 2. Constats détaillés

| Catégorie | Constat vérifié | Localisation | Sévérité |
|---|---|---|---|
| **Données fictives de fallback** | `demoOrders`, `demoLots`, `demoAudit` utilisés silencieusement en cas d'échec API ou de liste vide | `public/assets/js/app.js` (l.10–18, l.33) | Medium |
| **Établissement codé en dur** | `establishment: 1` par défaut côté client (l'isolation serveur reste assurée sur les endpoints récents mais la page `app.js` suppose l'ID `1`) | `public/assets/js/app.js` (l.3) | Medium |
| **Duplication d'upload image** | 3 fonctions distinctes (`storeWorkOrderBase64Image`, `storeReportImage`, `storeOptionalUtilityPhoto`) | `api/mia_work_orders.php`, `api/mia_work_order_report.php`, `api/mia_utilities.php` | Low |
| **Code minifié / single-line** | `equipment.html`, `planning.html`, `ops-modules.css` (historique) écrits sur une seule ligne, réduisant la lisibilité lors des revues Git | `public/equipment.html`, `public/planning.html` | Low |
| **Références mortes (404 potentiel)** | Aucun fichier `splash.css`/`splash.js` présent sur disque ; vérifier qu'aucune page active ne les référence après nettoyage | `public/assets/css/`, `public/assets/js/` | Informational |
| **Régression dans test existant** | `tests/pwa_launch_test.js` échoue (ligne 49 : *ordinary browser must not show installed-app entrance*) | `public/assets/js/pwa-launch.js`, `tests/pwa_launch_test.js` | Medium |
| **Fichiers de logs racine** | `php-server-live-error.log` (192 Ko) et `php-server-error.log` (15 Ko) présents à la racine du workspace (ignorés par `.gitignore` à vérifier) | Racine du projet | Low |
| **Nommage incohérent des rôles** | `general_manager` / `tech_manager` / `procurement` vs `group_admin` / `technical_responsible` / `accounting` | `app/Core/MiaAccess.php` vs `database/mia_schema.sql` | High |

## 3. Dette technique globale

La dette technique est **maîtrisable** grâce à une base PHP 8.2 propre (`declare(strict_types=1);` présent sur la quasi-totalité des fichiers) et à l'absence de dépendances obsolètes. Les priorités de refactorisation concernent la **centralisation des uploads**, l'**unification des chemins `api/`**, et la **suppression du fallback `demoOrders`** en production.
