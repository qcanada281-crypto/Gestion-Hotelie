# 13 — Audit des Tests et de la Fiabilité

## 1. Inventaire exact et résultats d'exécution (27/12/2026)

- **Couverture de code (%) :** *Non mesurée* (Xdebug/PCOV non configuré — aucune estimation fictive n'est avancée).
- **Syntaxe PHP (`php -l`) :** 0 erreur sur tous les fichiers `api/*.php`, `app/Core/*.php`, `app/Controllers/*.php`, `config/*.php`, `scripts/*.php`.

### Tests JavaScript (`node tests/*.js`) — 13 réussis / 1 échoué / 14 total

| Fichier | Résultat | Observation |
|---|---|---|
| `chat_unread_notification_test.js` | **PASS** (`exit=0`) | Badges non lus, guard de session, navigation |
| `employee_pending_count_test.js` | **PASS** (`exit=0`) | Comptage affectations distinct des messages |
| `guest_assignment_refresh_test.js` | **PASS** (`exit=0`) | Rafraîchissement confirmation FR/AR |
| `guest_notifications_live_test.js` | **PASS** (`exit=0`) | Liste live + reconnexion (log offline attendu) |
| `guest_notification_components_test.js` | **PASS** (`exit=0`) | Toast sécurisé, refresh sérialisé |
| `incident_alerts_ui_test.js` | **PASS** (`exit=0`) | Alertes actives, texte échappé, erreur réseau |
| `login_response_test.js` | **PASS** (`exit=0`) | Distingue serveur indisponible vs mauvais identifiants |
| `messages_attachment_ui_test.js` | **PASS** (`exit=0`) | Envoi pièce jointe, aperçus, brouillons |
| `messages_isolation_test.js` | **PASS** (`exit=0`) | Isolation conversations, changement session |
| `messages_read_ui_test.js` | **PASS** (`exit=0`) | Statut lu, historique, scroll |
| `pwa_install_test.js` | **PASS** (`exit=0`) | Prompt Android, manuel iOS/Android, icônes manifest |
| `pwa_launch_test.js` | **FAIL** (`exit=1`) | **Ligne 49 :** `ordinary browser must not show installed-app entrance` (`1 !== 0`) — régression confirmée suite à l'activation sur pages d'entrée ordinaires |
| `service_worker_test.js` | **PASS** (`exit=0`) | Fallback offline, réseau uniquement pour données |
| `vercel_static_build_test.js` | **PASS** (`exit=0`) | Exclut PHP, uploads et fichiers cachés |

### Tests PHP (`php tests/*.php`) — 7 réussis / 5 bloqués (MySQL arrêté) / 12 total

| Fichier | Résultat | Observation |
|---|---|---|
| `chat_attachment_backup_test.php` | **PASS** (`exit=0`) | Sauvegarde pièces jointes |
| `chat_attachment_validation_test.php` | **PASS** (`exit=0`) | Validation type/taille pièces jointes |
| `establishment_scope_test.php` | **PASS** (`exit=0`) | Cloisonnement multi-hôtel / utilisateur actif |
| `incident_acknowledgement_test.php` | **PASS** (`exit=0`) | Accusé réception incident |
| `media_access_test.php` | **PASS** (`exit=0`) | Propriété et isolation média (SQLite in-memory) |
| `reports_rbac_test.php` | **PASS** (`exit=0`) | Matrice RBAC + déplacement PDF hors `public/` |
| `work_order_lifecycle_test.php` | **PASS** (`exit=0`) | Transitions, validation, durées, SLA |
| `compliance_offline_test.php` | **BLOQUÉ** (`exit=255`) | MySQL arrêté (`localhost:10061`) |
| `incident_chat_integration_test.php` | **BLOQUÉ** (`exit=255`) | MySQL arrêté (`localhost:10061`) |
| `inventory_procurement_test.php` | **BLOQUÉ** (`exit=255`) | MySQL arrêté (`localhost:10061`) |
| `preventive_equipment_test.php` | **BLOQUÉ** (`exit=255`) | MySQL arrêté (`localhost:10061`) |
| `utilities_periodic_report_test.php` | **BLOQUÉ** (`exit=255`) | MySQL arrêté (`localhost:10061`) |

## 2. Tests manquants critiques
- Tests End-to-End (E2E) complets dans un navigateur réel couvrant les **12 critères de recette du `CDC / TEC / 001`**.
- Tests de charge / concurrence (double création simultanée d'OT pour vérifier les collisions de numéros `MIA-YYYY-XXXXXX`).
- Tests d'intégration automatisés pour `api/mia_utilities.php` et `api/mia_media.php?type=utilities` (une fois corrigé).
- Pipeline CI automatisé (ex. GitHub Actions exécutant `php -l`, tests JS et tests PHP à chaque push).
