# Plan — Relevés des compteurs électriques

## Objectif

Ajouter un module réservé à l’administration pour créer les compteurs électriques et enregistrer leurs relevés. Le système calcule automatiquement la consommation entre deux relevés afin de conserver une donnée fiable et traçable.

## Parcours utilisateur

1. L’administrateur ouvre la page « Compteurs électriques » depuis le Dashboard.
2. Il crée un compteur : code (ex. C1), zone (ex. Restaurant) et statut actif.
3. Il ajoute un relevé : compteur, date, index affiché en kWh et photo facultative.
4. Avant validation, l’interface affiche le précédent index et la consommation calculée.
5. Le tableau d’historique permet de filtrer par compteur, zone et période.

## Modèle de données

- `electricity_meters` : établissement, code, zone/localisation, statut et dates de création.
- `electricity_meter_readings` : compteur, date du relevé, index cumulatif en kWh, photo facultative, utilisateur ayant saisi le relevé et date de création.

La consommation n’est jamais saisie manuellement : `index actuel - index précédent`. Les relevés restent historiques ; une correction crée un nouveau relevé/audit au lieu d’écraser une donnée existante.

## Fichiers prévus

- `database/YYYYMMDD_electricity_meters.sql` : migration idempotente des deux tables et index.
- `api/mia_electricity_meters.php` : lecture, création de compteurs et saisie sécurisée des relevés.
- `public/api/mia_electricity_meters.php` : relais vers l’API racine.
- `public/electricity-meters.html` : page dédiée et accessible.
- `public/assets/js/electricity-meters.js` : formulaire, calcul affiché, filtres et chargement du tableau.
- `public/assets/css/electricity-meters.css` : tableau responsive, formulaires et états visuels.
- `public/home.html` : lien de navigation et raccourci d’accès.

## Sécurité et règles métier

- Accès backend `super_admin` ; contrôle CSRF pour tout ajout.
- L’établissement est déterminé côté serveur depuis la session, jamais confié au navigateur.
- Code compteur unique par établissement ; validation de la zone, date et valeur numérique.
- Rejet d’un index inférieur au précédent et d’un doublon au même instant.
- Photo facultative JPG/PNG/WebP, taille maximale et contrôle réel du contenu image côté PHP.
- Requêtes PDO préparées, contrôle d’appartenance du compteur, et journalisation dans `audit_logs`.

## Synthèse multi-compteurs et rapports

L’hôtel peut avoir de nombreux compteurs (C1, C2, C3, C4, etc.). Chaque compteur conserve ses index cumulés séparément, tandis que la page additionne automatiquement leurs consommations.

- **Jour** : somme de toutes les consommations des relevés de la date sélectionnée.
- **Semaine** : somme de la semaine civile, avec détail par jour et par compteur.
- **Mois** : somme du mois, avec comparaison au mois précédent.

Le tableau conserve : date, compteur, zone, index précédent, index actuel, consommation, photo et saisi par. La vue de rapport affiche les totaux consolidés, les compteurs sans relevé et le détail justifiant chaque total. Le rapport est imprimable/exportable avec l’établissement, la période, la date de génération et l’auteur.

Les valeurs « 10 kW », « 20 kW », etc. ne doivent être enregistrées que si elles désignent la puissance nominale du compteur. Dans ce cas, elles servent à l’information et aux alertes, pas au calcul : la consommation reste la différence entre deux index en kWh.

## Vérification

1. Exécuter la migration sur une base de test.
2. Tester les rôles autorisés et le refus 403 des autres comptes.
3. Créer C1 / Restaurant, puis deux relevés (600 puis 10 000 kWh) et vérifier le calcul de 9 400 kWh.
4. Vérifier le rejet d’un index décroissant, dupliqué ou invalide.
5. Tester avec et sans photo, puis fichier invalide et fichier trop volumineux.
6. Vérifier les filtres, la consultation photo, l’affichage mobile et le français/arabe.

## Phase 2 proposée — exploitation quotidienne complète

1. Ajouter une gestion des compteurs : modification du code, de la zone et de la puissance, ainsi que désactivation/réactivation sans perte de l’historique.
2. Ajouter une correction immuable des relevés : le relevé erroné est conservé mais marqué corrigé, puis un nouveau relevé actif est créé avec motif obligatoire et audit complet.
3. Remplacer le contrôle actuel semaine/mois par une matrice de complétude quotidienne. Elle compte les relevés attendus/recueillis par compteur, ignore les jours futurs et ne commence qu’à partir de la création du compteur.
4. Ajouter un export CSV UTF-8 compatible Excel, respectant les filtres actifs et incluant métadonnées, totaux, lignes affichées et compteurs manquants. L’impression existante conserve le PDF via le navigateur.
5. Ajouter la comparaison avec la période précédente et une alerte lorsqu’un compteur ou une zone dépasse 30 % et au moins 10 kWh de hausse. L’alerte ne s’affiche que si les deux périodes sont exploitables.

### Migration et fichiers concernés

- Nouvelle migration datée : statut de lecture, raison/auteur/date de correction, contraintes d’un seul relevé actif par compteur et jour, et index utiles au rapport.
- `api/mia_electricity_meters.php` : nouveaux endpoints de gestion, correction, export et synthèses.
- `public/electricity-meters.html`, `public/assets/js/electricity-meters.js`, `public/assets/css/electricity-meters.css` : actions de gestion, matrice quotidienne, alertes et export.
