# 15 — Scoring Professionnel et Indicateurs de Conformité

## 1. Grille de notation pondérée (sur 100)

| Catégorie | Poids | Note / 100 | Points pondérés | Justification factuelle |
|---|---:|---:|---:|---|
| Conformité au cahier des charges | 20 % | 44 | 8,80 | 12/45 conformes, 14 partielles, 5 non conformes, 11 absentes (SLA, avoirs, sortie libre) |
| Complétude fonctionnelle | 15 % | 52 | 7,80 | 7 modules sur 8 ont une base fonctionnelle ; Module 5 (avoirs) et plusieurs sous-fonctions manquent |
| Architecture logicielle | 10 % | 62 | 6,20 | Bonne séparation `app/Core/*Service.php`, mais duplication uploads et cohabitation `../api/` vs `api/` |
| Qualité du code | 10 % | 60 | 6,00 | `php -l` 0 erreur, `strict_types=1`, mais fallback `demoOrders`, `establishment: 1`, régression `pwa_launch_test.js` |
| Sécurité | 10 % | 65 | 6,50 | Sessions/CSRF/PDO/isolation solides, mais mismatch rôles RBAC, `utilities` photos en 403, `SESSION_SECURE=false` |
| Base de données | 8 % | 68 | 5,44 | 15 migrations SHA-256, InnoDB, FK, idempotence `client_uuid`, mais numérotation `COUNT(*)+1` et MySQL arrêté |
| UI/UX et design | 10 % | 66 | 6,60 | Identité FR/AR RTL soignée, mobile-first, mais 3 styles CSS hétérogènes, `alert/prompt`, navigation non reliée |
| Performance | 5 % | 60 | 3,00 | Stack légère sans bundler, `LIMIT` présents, mais pas de pagination, upload base64, pas de compression photo client |
| Tests et fiabilité | 5 % | 72 | 3,60 | 26 fichiers de tests réels (13/14 JS passés, 7/7 PHP unit passés) ; 5 tests MySQL bloqués (DB arrêtée) |
| Documentation | 3 % | 55 | 1,65 | Bon CDC interne (`docs/`), mais `README.md` encore partiellement sur ancien template PMS |
| DevOps et déploiement | 4 % | 48 | 1,92 | Git propre et backups scriptés, mais pas de CI/CD ni d'hébergement backend PHP en production |
| **Total global pondéré** | **100 %** | — | **57,51 / 100** | **Niveau : MVP avancé / Pré-pilote** |

## 2. Taux de conformité (catégories mutuellement exclusives)

**Formule :** `Taux = Nombre_exigences_statut / 45 × 100` (dénominateur `N = 45` exigences contractuelles consolidées de `02_MATRICE_CONFORMITE_CDC.md`).

| Statut | Nombre | Taux exact |
|---|---:|---:|
| CONFORME (conformité stricte) | 12 | **26,7 %** |
| PARTIELLEMENT CONFORME | 14 | **31,1 %** |
| NON CONFORME | 5 | **11,1 %** |
| ABSENTE | 11 | **24,4 %** |
| NON VÉRIFIABLE | 3 | **6,7 %** |
| **Total** | **45** | **100,0 %** |

- **Fonctionnalités hors périmètre recensées :** **8** (détail dans `06_FONCTIONNALITES_HORS_PERIMETRE.md`).
- **Problèmes de sécurité classés :** **0 Critical**, **3 High**, **3 Medium**, **2 Low**, **1 Informational** (total **9**).

## 3. Classification de maturité

Le projet se situe clairement au niveau **MVP avancé / Pré-pilote** : supérieur à un simple prototype ou projet académique, mais nécessitant la correction des écarts P0/P1 pour devenir **Production Ready** puis **Enterprise Ready**.
