# 09 — Audit de la Base de Données

> **Limite explicite :** Le service MySQL/MariaDB local était arrêté lors de cet audit (`ERROR 2002 (HY000): Can't connect to MySQL server on 'localhost' (10061)`). L'audit ci-dessous porte donc sur l'analyse statique complète des schémas SQL (`database/*.sql`) et des **15 migrations PHP** dans `database/migrations/`.

## 1. Inventaire des migrations versionnées (15 fichiers)

1. `20261217140000_work_order_guest_photos.php`
2. `20261218100000_work_order_lifecycle_sla.php`
3. `20261218110000_equipment_qr_and_preventive.php`
4. `20261218120000_inventory_and_procurement.php`
5. `20261218130000_rounds_compliance_and_contracts.php`
6. `20261218140000_utilities_and_periodic_reports.php`
7. `20261218150000_utility_and_movement_photos.php`
8. `20261221100000_employee_registration_requests.php`
9. `20261221110000_establishment_settings.php`
10. `20261221120000_weekly_staff_shifts.php`
11. `20261221130000_repair_corrupted_lot_names.php`
12. `20261222160000_incident_conversations.php`
13. `20261222170000_incident_escalation_log.php`
14. `20261226130000_incident_message_reads.php`
15. `20261226140000_incident_message_attachments.php`

## 2. Diagramme Entité-Relation (ERD) — Noyau `mia_hotels`

```mermaid
erDiagram
  ESTABLISHMENTS ||--o{ ESTABLISHMENT_USERS : "rattache"
  USERS ||--o{ ESTABLISHMENT_USERS : "appartient"
  ROLES ||--o{ ESTABLISHMENT_USERS : "définit"
  ESTABLISHMENTS ||--o{ LOCATIONS : "contient"
  ESTABLISHMENTS ||--o{ EQUIPMENT : "possède"
  TECHNICAL_LOTS ||--o{ EQUIPMENT : "classe"
  LOCATIONS ||--o{ EQUIPMENT : "situe"
  ESTABLISHMENTS ||--o{ WORK_ORDERS : "enregistre"
  EQUIPMENT ||--o{ WORK_ORDERS : "concerne"
  LOCATIONS ||--o{ WORK_ORDERS : "localise"
  WORK_ORDERS ||--o{ WORK_ORDER_EVENTS : "trace"
  WORK_ORDERS ||--o| WORK_ORDER_GUEST_PHOTOS : "joint"
  ESTABLISHMENTS ||--o{ PREVENTIVE_MAINTENANCE_PLANS : "planifie"
  PREVENTIVE_MAINTENANCE_PLANS ||--o{ PREVENTIVE_MAINTENANCE_OCCURRENCES : "génère"
  PREVENTIVE_MAINTENANCE_OCCURRENCES o|--|| WORK_ORDERS : "crée"
  SUPPLIERS ||--o{ INVENTORY_ITEMS : "fournit"
  INVENTORY_ITEMS ||--o{ STOCK_MOVEMENTS : "historise"
  WORK_ORDERS o|--o{ STOCK_MOVEMENTS : "consomme"
  SUPPLIERS ||--o{ PURCHASE_ORDERS : "reçoit"
  PURCHASE_ORDERS ||--o{ PURCHASE_ORDER_ITEMS : "détaille"
  ESTABLISHMENTS ||--o{ FIELD_ROUNDS : "exécute"
  FIELD_ROUNDS o|--o{ FIELD_READINGS : "regroupe"
  UTILITY_METERS ||--o{ UTILITY_READINGS : "mesure"
  ESTABLISHMENTS ||--o{ MAINTENANCE_CONTRACTS : "suit"
  ESTABLISHMENTS ||--o{ LEGAL_OBLIGATIONS : "contrôle"
  ESTABLISHMENTS ||--o{ WORK_PERMITS : "délivre"
  ESTABLISHMENTS ||--o{ AUDIT_LOGS : "audite"
```

## 3. Forces et points de vigilance

### Forces
- **Moteur InnoDB + `utf8mb4`**, clés étrangères et index composites présents (`idx_status_priority`, `idx_created`, `idx_utility_reading_date`, `uq_utility_reading_uuid`, `uq_round_client_uuid`, `uq_reading_client_uuid`).
- **Runner de migrations sécurisé (`scripts/migrate.php`)** avec empreinte SHA-256, détection de modification de migration appliquée, blocage sur échec et mode `--isolated-test`.
- **Idempotence hors ligne** via contraintes `UNIQUE KEY (establishment_id, client_uuid)` sur `field_rounds`, `field_readings` et `utility_readings`.
- **Transactions PDO** utilisées sur les écritures critiques (`InventoryService`, `PreventiveService`, `mia_work_orders.php`).

### Points de vigilance / Risques
1. **Concurrence sur la numérotation `MIA-YYYY-XXXXXX` / `PO-YYYY-XXXXX` :** générée par `SELECT COUNT(*) + 1` ; sous deux créations simultanées, risque de collision sur `UNIQUE KEY uq_work_order`. Recommandation : table de compteurs dédiée ou `SELECT ... FOR UPDATE`.
2. **Coexistence de deux bases / schémas :** `database/schema.sql` (`hotel_saas`) et `database/mia_schema.sql` (`mia_hotels`).
3. **Tables manquantes pour le CDC :** `supplier_credits` (registre des avoirs), `supplier_credit_imputations`, `fault_causes` (causes par lot), `shift_handovers` (passation de consignes), `contractor_reserves`.
4. **Suppression en cascade (`ON DELETE CASCADE`)** sur certaines tables liées à `establishments` ou `work_orders` : en production, le CDC interdit toute suppression d'historique → privilégier `ON DELETE RESTRICT` + archivage logique (`status = 'inactive'`).
5. **Requête à surveiller (N+1 léger) :** dans `api/mia_utilities.php`, sous-requêtes corrélées `SELECT r.index_value ...` par compteur (acceptable pour < 50 compteurs, à optimiser si parc > 200).
