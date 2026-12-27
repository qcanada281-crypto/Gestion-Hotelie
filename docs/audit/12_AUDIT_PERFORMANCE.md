# 12 — Audit des Performances

> **Distinction faits / estimations :** MySQL étant arrêté lors de cet audit, aucune mesure de temps de réponse SQL ou TTFB réel n'a été générée. Les constats ci-dessous reposent uniquement sur l'analyse statique du code et des ressources.

## 1. Forces vérifiées
- **Zéro framework JS lourd :** aucune dépendance npm / bundler volumineux ; les pages chargent uniquement du HTML/CSS/JS natifs légers.
- **Image hero optimisée :** `public/assets/images/maintenance-hero-optimized.jpg` utilisée avec `fetchpriority="high"` et dimensions explicites (`width="1672" height="941"`), réduisant le CLS.
- **Requête limitée (`LIMIT`)** sur la plupart des listes (`LIMIT 100` sur OT, `LIMIT 50–60` sur mouvements, relevés, contrats, permis).
- **Index SQL pertinents** présents sur `work_orders`, `field_readings`, `utility_readings`, `stock_movements`, `preventive_maintenance_plans`.

## 2. Goulots d'étranglement potentiels identifiés dans le code
1. **Absence de pagination côté serveur :** `api/mia_work_orders.php` (`LIMIT 100`), `api/mia_inventory.php` (`LIMIT 50`), `api/mia_reports.php?action=export_json` (`LIMIT 1000`). Au-delà de quelques milliers de lignes, les enregistrements anciens ne sont plus navigables.
2. **Sous-requêtes corrélées** dans `api/mia_utilities.php` (`SELECT r.index_value ...` exécuté pour chaque compteur).
3. **Upload d'images en base64 dans le JSON** (`api/mia_work_orders.php`, `api/mia_utilities.php`) : augmente la taille utile d'environ +33 % et la consommation mémoire PHP par rapport à un `multipart/form-data`.
4. **Absence de compression automatique des photos côté client** avant upload (exigence CDC p.10 §XI : « compression automatique »).
5. **Absence de cache HTTP/CDN** configuré sur les assets statiques versionnés (`?v=...`) côté Apache `.htaccess`.
6. **Requêtes multiples au chargement de `dashboard.html` / `home.html`** (dashboard + OT + guest requests + alerts).

## 3. Recommandations
- Implémenter la pagination par curseur ou `page`/`limit` sur les listes d'historique et d'audit.
- Compresser les photos côté navigateur (`canvas.toBlob` en JPEG/WebP max 1280px) avant envoi `multipart/form-data`.
- Ajouter `mod_deflate` et `Cache-Control` sur les assets statiques dans la configuration serveur de production.
- Remplacer les sous-requêtes corrélées de `mia_utilities.php` par une jointure sur `MAX(id)` ou fonction fenêtre (`ROW_NUMBER()`).
