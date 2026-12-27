# 04 — Fonctionnalités Manquantes

## 1. Modules et fonctionnalités obligatoires absents (CDC / TEC / 001)

| Element | Module CDC | Impact | Complexité | Dépendances |
|---|---|---|---|---|
| **Registre des avoirs fournisseurs** (création depuis retour, imputations partielles, commande directe sans DA, alerte 2 mois avant expiration, export mensuel compta) | Module 5 §7.2 (Recette n°6) | **Critique (Bloquant)** | Élevée | `suppliers`, `purchase_orders`, `notifications` |
| **Contrôle bloquant avant demande d'achat** (affichage obligatoire stock disponible + avoirs fournisseur) | Module 5 §7.1 | **Critique (Bloquant)** | Moyenne | Registre des avoirs |
| **Réparation définitive / provisoire** avec auto-génération d'un OT de suite | Module 1 §3.4 | **Élevé** | Faible | `work_orders`, `WorkOrderLifecycle` |
| **Case obligatoire « Zone nettoyée et remise en état »** avant résolution | Module 1 §3.4 | **Moyen** | Faible | `api/mia_work_orders.php`, `app.js` |
| **Moteur d'escalade automatique `P1 (3 min)` / `P2 (4 & 12 min)` / `P3 (48 h)`** | Module 1 §3.3 (Recette n°3) | **Critique** | Moyenne | Scheduler CLI + `notifications` |
| **Stock dormant (6 mois sans mouvement)** + 4 propositions de traitement | Module 4 §VI | **Moyen** | Moyenne | `stock_movements`, `inventory_items` |
| **Preuve de passage par QR code** (verrouillage ouverture de ronde) | Module 6 §VIII | **Élevé** | Moyenne | Scanner QR caméra + `field_rounds` |
| **Cahier de passation de consignes numérique** (fin de garde → prise de garde) | Module 6 §VIII | **Moyen** | Moyenne | `staff_shifts`, `users` |
| **Registres réglementaires automatiques** (piscine, incendie, températures cuisine contresignées, GE) | Module 6 §VIII | **Moyen** | Moyenne | `field_readings`, PDF |
| **Contrainte dératisation ≥ 21h00** + validation préalable chefs de service | Module 7 §IX | **Moyen** | Faible | `maintenance_contracts` / planning |
| **Suivi des réserves** de rapports prestataires + évaluation annuelle | Module 7 §IX | **Moyen** | Moyenne | `maintenance_contracts` |
| **Notifications Push (application fermée)** | Exigences tech §XI | **Élevé** | Élevée | Web Push VAPID, `public/sw.js` |
| **KPIs par nuitée / par chambre occupée** & coût par lot | Module 8 §X | **Moyen** | Moyenne | Données d'occupation / PMS |

## 2. Éléments incomplets ou manquants dans les écrans / APIs

- **Navigation principale incomplète :** `public/home.html` et `public/dashboard.html` n'affichent pas de liens vers `utilities.html`, `garden-pool.html`, `inventory.html`, `compliance.html`, `reports.html`, `staff-shifts.html`, `messages.html`.
- **Upload `after_photo` dans le modal OT (`public/assets/js/app.js`) :** supporté par l'API mais absent de l'interface.
- **Modales UI manquantes dans `public/compliance.html` :** `save_contract`, `save_obligation`, `issue_permit`, `close_permit` existent dans `api/mia_compliance.php` mais ne sont pas accessibles depuis l'UI.
- **Ajout direct d'article depuis `public/garden-pool.html` :** oblige actuellement à passer par `inventory.html`.
- **Scanner QR caméra :** inexistant sur `equipment.html`, `dashboard.html` et `compliance.html`.
- **File hors ligne IndexedDB non généralisée :** absente de `utilities.js`, `garden-pool.js` et de la création/clôture OT.
- **Absence d'outil d'analyse statique configuré** (ex. `phpstan.neon`, `.eslintrc`, workflow CI GitHub Actions).
