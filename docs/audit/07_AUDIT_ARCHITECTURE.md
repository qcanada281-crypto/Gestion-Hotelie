# 07 — Audit de l'Architecture

## 1. Vue d'ensemble

L'architecture suit un modèle **PHP monolithique modulaire orienté services** couplé à un frontend multi-pages (MPA) en **HTML/CSS/JS Vanilla** :

```mermaid
flowchart LR
  subgraph Client["Navigateur / PWA (public/)"]
    UI["Pages HTML + JS modulaires"]
    SW["Service Worker (offline.html)"]
    IDB["IndexedDB (offline-queue.js)"]
  end
  subgraph Proxy["public/api/"]
    P["Proxies require('../../api/*.php')"]
  end
  subgraph Backend["Backend PHP (api/ & app/Core/)"]
    API["Endpoints api/mia_*.php"]
    SEC["MiaAccess / Auth / Csrf / MediaAccess"]
    SRV["Services métier (WorkOrderLifecycle, PreventiveService, InventoryService, ComplianceService, UtilityService)"]
  end
  subgraph Data["Stockage"]
    DB[("MySQL / MariaDB (mia_hotels)")]
    FS[("storage/ & public/uploads/ (protégés)")]
  end

  UI --> P --> API
  UI -.-> IDB
  SW -.-> UI
  API --> SEC --> SRV --> DB
  API --> FS
```

## 2. Évaluation des principes d'ingénierie

- **Separation of Concerns (Bon) :** la logique métier récente est bien isolée dans `app/Core/*Service.php`, séparée des endpoints `api/*.php` et de l'interface `public/`.
- **DRY (Moyen) :** duplication de fonctions utilitaires d'upload base64 (`storeWorkOrderBase64Image` dans `api/mia_work_orders.php` vs `storeOptionalUtilityPhoto` dans `api/mia_utilities.php` vs `storeReportImage` dans `api/mia_work_order_report.php`), et duplication de blocs de traduction FR/AR et helpers `esc()` dans plusieurs fichiers JS.
- **SOLID / KISS / YAGNI (Bon) :** absence de sur-ingénierie framework ; chaque service reste lisible et testable en PHP pur ou en transaction rollback.
- **Cohérence des routes (Faible/Moyen) :** cohabitation entre `api/mia_*.php` (racine), `public/api/mia_*.php` (proxies) et `api/{auth,dashboard,health}.php` (hérités). Certains scripts frontend appellent `../api/...` (`app.js`, `home.js`), d'autres `api/...` (`utilities.js`, `inventory.js`, `reports.js`, `compliance.js`), ce qui complique le basculement du `DocumentRoot` Apache vers `public/`.
- **Gestion d'erreurs & journalisation (Moyen) :** blocs `try/catch` présents et réponses JSON uniformisées (`Response::error`), mais `error_log` est peu utilisé de manière systématique dans tous les endpoints.

## 3. Recommandations d'architecture

1. Centraliser l'upload/validation d'images et le service média dans une seule classe (`MediaStorage` + `MediaAccess`).
2. Unifier tous les appels `fetch()` frontend sur `api/mia_*.php` afin que le projet puisse être servi proprement avec `DocumentRoot = public/`.
3. Retirer ou déplacer dans un dossier `legacy/` clairement identifié `database/schema.sql`, `api/auth.php`, `api/dashboard.php` et `api/health.php`.
