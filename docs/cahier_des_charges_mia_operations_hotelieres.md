# Cahier des charges fonctionnel et analyse approfondie

## Plateforme MIA Operations Hôtelières

**Version :** 1.0  
**Date :** 21 décembre 2026  
**Statut :** document de cadrage, spécification fonctionnelle et feuille de route  
**Périmètre :** opérations techniques et maintenance multi-établissements hôteliers

## 1. Décision de cadrage

Le produit à consolider est une plateforme de gestion des opérations techniques hôtelières, et non un PMS complet de réservation. Le socle actuellement présent couvre déjà la maintenance corrective et préventive, les équipements, les rondes de contrôle, les utilités, le stock et les rapports d’exploitation. Il doit être industrialisé autour d’un modèle multi-établissement, de droits métier réellement appliqués, d’une traçabilité complète et d’une exploitation mobile fiable.

Un ancien schéma « Hotel SaaS » contient chambres, clients, réservations et paiements. Il est distinct du schéma opérationnel MIA et ne doit pas être considéré comme une fonctionnalité active sans décision de convergence, interfaces et tests dédiés. La présente spécification retient donc le domaine MIA comme noyau cible ; une intégration avec un PMS est définie comme une évolution contrôlée.

## 2. Contexte et enjeux

Les établissements hôteliers doivent maintenir disponibles des chambres, installations techniques et espaces clients tout en maîtrisant les coûts, les délais de résolution et les obligations de sécurité. Les échanges informels, relevés manuels et interventions non tracées empêchent de mesurer les pannes récurrentes, de prouver l’exécution des contrôles et d’anticiper les achats.

La plateforme doit donner à chaque hôtel une vision opérationnelle immédiate : incident signalé, responsable affecté, échéance de service, intervention réalisée, pièces consommées, validation réception et historique auditable. Au niveau groupe, elle doit permettre une comparaison homogène entre établissements sans exposer les données d’un hôtel à un autre.

Objectifs métier mesurables :

- Réduire le délai entre un signalement P1 et sa prise en charge à moins de 15 minutes après paramétrage du SLA.
- Atteindre au moins 95 % de réalisation des maintenances préventives planifiées.
- Garantir qu’un ordre de travail, un relevé, un mouvement de stock ou un contrôle sensible possède un auteur, une date, un établissement et un historique non ambigu.
- Réduire les ruptures de pièces critiques grâce aux seuils, alertes et commandes liées aux interventions.
- Offrir une expérience utilisable sur mobile par les équipes terrain, avec français et arabe.

## 3. Analyse de l’existant

### 3.1 Fonctionnalités observées dans le dépôt

| Domaine | Éléments déjà présents | Niveau constaté |
|---|---|---|
| Accès | Connexion par session, régénération de session, cookies HttpOnly/SameSite, jeton CSRF exposé par session | Socle présent ; durcissement de production requis |
| Multi-établissement | Établissements, utilisateurs rattachés, rôles, contrôle de portée dans plusieurs API | Modèle présent ; couverture des droits à homogénéiser |
| Correctif | Ordres de travail, priorités P1/P2/P3, affectation, cycle de vie, SLA, photos, hors-service chambre, validation réception | Fonctionnel et à stabiliser |
| Préventif | Plans, récurrences, occurrences, check-lists, valeurs mesurées, report motivé, génération d’OT | Fonctionnel, administration encore trop restreinte |
| Parc équipements | Équipements, QR code, criticité, documents, composants, contrats de maintenance | Fonctionnel à compléter par import et historique de coûts |
| Rondes et conformité | Rondes matin/soir, mesures, seuils, création d’OT, obligations légales, permis de travail | Base opérationnelle présente |
| Utilités | Compteurs eau/électricité/gaz, index, consommation calculée, reporting périodique | Fonctionnel ; consolidation à clarifier avec l’ancien module électrique |
| Magasin et achats | Articles, fournisseurs, mouvements, prêts d’outils, inventaires, commandes fournisseurs | Modèle et interfaces présents ; workflow financier à finaliser |
| Reporting | KPI, export CSV/JSON, rapport périodique, journal d’audit | Présent ; gouvernance et droits d’export à renforcer |
| Mobilité | PWA, cache du shell, file d’attente hors ligne côté client, interface responsive | Base présente ; tests réseau et reprise à formaliser |

### 3.2 Écarts et risques identifiés

1. **Deux domaines de données coexistent.** `hotel_saas` porte le PMS historique ; `mia_hotels` porte l’opérationnel actif. Sans stratégie, les chambres peuvent être dupliquées et l’état « hors service » ne peut pas être synchronisé de façon fiable.
2. **Les rôles définis ne correspondent pas entièrement aux rôles semés.** Le contrôle d’accès prévoit notamment `general_manager`, `tech_manager` et `procurement`, tandis que le schéma initial contient `group_admin`, `technical_responsible` et `accounting`. Une matrice de droits et une migration de rôles sont indispensables avant une mise en production élargie.
3. **Certaines opérations restent réservées au super administrateur.** Cela limite la délégation aux responsables techniques et crée un goulot d’étranglement. Les permissions doivent remplacer les contrôles directs de rôle lorsque le métier le permet.
4. **Les API héritées et les routes publiques coexistent.** Le déploiement doit utiliser `public/` comme racine web, avec une compatibilité temporaire explicitement testée pour les routes historiques.
5. **Les exports et journaux contiennent des données d’exploitation sensibles.** Les droits d’export, la conservation, l’anonymisation des données de contact client et la journalisation des téléchargements doivent être définis.
6. **Le mode hors connexion doit préserver l’intégrité.** Toute commande différée doit posséder un identifiant client idempotent, une règle de conflit et un retour de synchronisation visible par l’utilisateur.

## 4. Parties prenantes et responsabilités

| Acteur | Besoin principal | Responsabilité dans le système |
|---|---|---|
| Direction groupe | Comparer les établissements, arbitrer budgets et risques | Vue consolidée, gouvernance et export global |
| Direction d’hôtel | Garantir disponibilité et satisfaction client | Lecture des KPI, validation des priorités, arbitrage hors service |
| Responsable technique | Organiser, affecter et contrôler les interventions | Gestion OT, préventif, équipements, conformité |
| Technicien | Exécuter vite et documenter l’intervention | Accepter, démarrer, renseigner temps, causes, photos et pièces |
| Réception / service demandeur | Signaler et vérifier la remise en service | Création de demande, suivi, validation réception |
| Magasinier / achats | Éviter les ruptures et contrôler les coûts | Stock, mouvements, prêts, fournisseurs et commandes |
| Prestataire | Intervenir de façon encadrée | Accès limité à ses OT, documents et permis |
| Client hôtel | Signaler une urgence en chambre | Formulaire public strictement limité, sans accès interne |
| Administrateur applicatif | Maintenir sécurité, paramètres et référentiels | Gestion des comptes, rôles, établissements, audit et sauvegardes |

## 5. Périmètre fonctionnel cible

### 5.1 Gestion des identités, établissements et référentiels

Le système doit permettre la création, activation et désactivation d’établissements. Chaque donnée opérationnelle appartient à un établissement. Un utilisateur peut être rattaché à un ou plusieurs établissements avec un rôle par rattachement. Toute API doit calculer l’établissement autorisé depuis la session et les droits serveur ; elle ne doit jamais faire confiance à un identifiant d’établissement fourni par le navigateur.

Référentiels à gérer : lots techniques, bâtiments, étages, zones, chambres, équipements, fournisseurs, unités, types d’incident, seuils de service et calendriers de fermeture. Les suppressions doivent être remplacées par l’archivage lorsqu’un élément est référencé par un historique.

### 5.2 Demande et ordre de travail correctif

Une demande peut être créée par la réception, un service interne, un responsable ou le formulaire d’urgence client. Elle inclut le titre, la description, la localisation ou chambre, le lot, l’équipement si connu, la priorité, des photos et son origine. La création P1 déclenche une notification immédiate aux destinataires définis.

Le cycle de vie obligatoire est : `nouveau` -> `affecté` -> `accepté` -> `en cours` -> `résolu` -> `clôturé`. Les états `en attente` et `annulé` exigent un motif. Toute transition crée un événement horodaté. La résolution doit renseigner, selon la configuration : cause, action effectuée, pièces utilisées, photo après intervention et temps passé. La réception peut approuver la remise en service ou demander une reprise.

Les SLA sont paramétrables par priorité, établissement et plage horaire. Le calcul distingue le temps de réponse, le temps de résolution net et le temps en attente. Un OT P1 non accepté dans le délai doit être escaladé, puis escaladé à nouveau selon un calendrier configurable.

### 5.3 Maintenances préventives et rondes

Un plan préventif peut cibler un équipement, une zone, un lot ou une rotation de chambres. Il définit fréquence, responsable, date de prochaine échéance, check-list, mesures attendues, photo obligatoire et règles de report. Le système génère des occurrences et, si nécessaire, des OT liés. Une occurrence achevée doit conserver le résultat de chaque contrôle, l’auteur, la date, les mesures et les pièces jointes.

Les rondes terrain matin et soir doivent être réalisables sur mobile. Toute mesure hors plage crée une alerte et peut créer automatiquement un OT P1/P2 selon le seuil. Les valeurs sont historisées et exploitables en graphique.

### 5.4 Équipements, QR code et contrats

Chaque équipement possède un code interne unique dans son établissement, une localisation, un lot, une criticité et un statut. Le QR code ouvre une fiche mobile autorisée permettant de créer une demande ou consulter l’historique utile. La fiche rassemble caractéristiques, composants, pièces compatibles, documents, coûts, indisponibilités, interventions, plan préventif et contrat éventuel.

Les contrats de maintenance doivent alerter avant échéance. Les permis de travail doivent contrôler leur validité, le prestataire, le périmètre, l’OT associé et l’émetteur.

### 5.5 Utilités et énergie

Les compteurs eau, électricité et gaz disposent d’un code unique par établissement, d’une unité, d’une localisation et d’un statut. Un relevé contient une date, un index cumulatif, l’index précédent et une consommation calculée côté serveur. Un index décroissant ou un doublon doit être bloqué ou soumis à un processus de correction immuable motivée.

Le rapport périodique consolide par compteur, type d’utilité, zone et période, compare la période précédente et signale les hausses anormales. L’ancien module exclusivement électrique doit être absorbé ou retiré pour éviter deux sources de vérité.

### 5.6 Stock, achats et coûts

Le magasin gère pièces, consommables, outils, seuils minimums, emplacement, coût unitaire et fournisseur. Chaque mouvement est imputé à un auteur et, si applicable, un technicien et un OT. Une sortie liée à un OT met à jour la consommation de pièces sans permettre de modifier l’historique.

Les commandes fournisseurs suivent le cycle brouillon, en attente d’approbation, approuvée, reçue ou annulée. Les règles de seuil d’approbation, de séparation des tâches et de rapprochement entre commande, réception et facture restent à paramétrer avec la direction financière.

### 5.7 Rapports, alertes et audit

Les tableaux de bord doivent couvrir au minimum : OT ouverts, P1 ouverts, respect SLA, délai moyen de réponse/résolution, taux de préventif réalisé, indisponibilité par équipement/chambre, valeur de stock, ruptures, consommations d’utilités, contrats et obligations proches de l’échéance. Chaque rapport est filtrable par établissement, période, lot, zone et responsable dans la limite des droits.

Le journal d’audit conserve connexion, création, modification, transition, export, consultation de média sensible, changement de droits et action d’administration. Il n’est pas modifiable via l’interface métier. Les exports CSV/JSON consignent l’utilisateur, le filtre, la date et le volume exporté.

## 6. Règles métier critiques

| ID | Règle | Critère de contrôle |
|---|---|---|
| RM-01 | L’établissement est imposé côté serveur par la session et l’autorisation active. | Toute tentative inter-établissement retourne 403 et est journalisée. |
| RM-02 | Un numéro d’OT est unique par établissement. | Contrainte base + test de concurrence. |
| RM-03 | Une transition d’OT respecte la machine d’états. | Les transitions illégales retournent 422 sans écriture partielle. |
| RM-04 | P1 génère une alerte et une échéance de réponse/résolution. | L’alerte et les deux dates sont visibles dès création. |
| RM-05 | Une clôture nécessite une résolution documentée et une validation selon la règle de réception. | Aucune clôture directe non justifiée. |
| RM-06 | Un relevé de compteur ne peut réduire l’index actif antérieur. | Rejet ou correction immuable avec motif et audit. |
| RM-07 | Un mouvement de stock est append-only. | Ajustement compensatoire, pas d’écrasement d’historique. |
| RM-08 | Les médias ne sont servis qu’après authentification et contrôle d’établissement. | L’URL directe non autorisée ne rend aucun fichier. |
| RM-09 | Une action différée mobile est idempotente. | Une répétition du même identifiant client ne crée pas de doublon. |
| RM-10 | Les comptes désactivés perdent l’accès immédiatement. | La session est rejetée au prochain appel serveur. |

## 7. Matrice cible de droits

Les intitulés de rôles doivent être normalisés dans la base. La matrice ci-dessous remplace les contrôles codés directement sur un rôle lorsque la permission est suffisante.

| Permission | Groupe | Direction hôtel | Resp. technique | Technicien | Réception | Achats | Prestataire |
|---|---:|---:|---:|---:|---:|---:|---:|
| Voir rapports consolidés | Oui | Non | Non | Non | Non | Non | Non |
| Voir rapports établissement | Oui | Oui | Oui | Selon affectation | Non | Achats | Non |
| Créer demande / OT | Oui | Oui | Oui | Oui si autorisé | Oui | Non | Non |
| Affecter / modifier OT | Oui | Oui | Oui | Non | Non | Non | Non |
| Exécuter OT | Oui | Non | Oui | Oui | Non | Non | Affectés |
| Valider réception | Oui | Oui | Oui | Non | Oui | Non | Non |
| Gérer préventif / équipements | Oui | Lecture | Oui | Exécution | Non | Non | Lecture limitée |
| Gérer stock / commandes | Oui | Lecture | Lecture | Sorties autorisées | Non | Oui | Non |
| Gérer utilisateurs / rôles | Oui | Non | Non | Non | Non | Non | Non |
| Exporter données | Oui | Oui | Oui | Non | Non | Oui limité | Non |

## 8. Modèle de données cible

Le schéma `mia_hotels` est le référentiel opérationnel cible. Les principaux agrégats sont :

- **Organisation :** `establishments`, `users`, `roles`, `establishment_users`, `establishment_settings`.
- **Référentiel technique :** `technical_lots`, `locations`, `equipment`, `maintenance_contracts`, `legal_obligations`, `work_permits`.
- **Intervention :** `work_orders`, `work_order_events`, rapports d’intervention, pièces jointes, photos et notifications.
- **Préventif et contrôle :** plans préventifs, occurrences, rondes, relevés terrain.
- **Utilités :** compteurs et relevés, avec consommation dérivée et non librement saisie.
- **Magasin :** fournisseurs, articles, mouvements, prêts, inventaires, commandes et lignes de commande.
- **Traçabilité :** `audit_logs` et journal dédié des exports à ajouter.

Les relations doivent être protégées par clés étrangères et indexées au minimum sur `establishment_id`, les dates, les statuts et les clés de filtrage courantes. Les tables de journal et mouvements doivent privilégier l’ajout d’événements aux mises à jour destructrices.

### Décision de convergence PMS

Trois options existent :

1. **Intégration par API avec un PMS tiers ou historique** : recommandée. Les chambres, séjours et statuts arrivent par webhooks signés et sont mis en cache dans un référentiel de synchronisation. MIA garde les données techniques.
2. **Fusion dans une base unique** : possible seulement après cartographie exhaustive, migration de données, droits, sauvegarde de test et plan de retour arrière. Risque élevé à court terme.
3. **Maintien séparé sans intégration** : acceptable temporairement, mais l’état hors-service chambre reste manuel et ne doit pas être promis comme synchronisé.

La recommandation est l’option 1. Le webhook PMS actuellement esquissé doit devenir une API authentifiée par secret, horodatage, signature, idempotency key et file de rejet consultable.

## 9. Architecture et exigences techniques

L’architecture cible conserve un frontend HTML/CSS/JavaScript responsive, des API PHP 8.1+ et MySQL/MariaDB, derrière Apache configuré avec `public/` comme seule racine exposée. Les couches métier centralisent les règles sensibles : accès, portée établissement, cycle OT, préventif, utilités, inventaire et médias.

Exigences obligatoires :

- Tous les appels modifiants exigent une session valide, un jeton CSRF et une autorisation de permission ; les endpoints publics sont explicitement isolés, limités et protégés contre les abus.
- Mots de passe hachés avec une fonction moderne, régénération de session à la connexion, cookie `Secure` en HTTPS, HSTS et HTTPS obligatoire en production.
- Requêtes PDO préparées, validation serveur systématique, liste blanche des valeurs énumérées et messages d’erreur non révélateurs.
- Médias stockés hors accès public direct ou servis par un contrôleur signé et autorisé ; contrôle réel de type, taille, nom généré côté serveur et antivirus si disponible.
- Limitation de débit sur connexion et formulaire client, journalisation des refus, verrouillage progressif contre les tentatives répétées.
- Sauvegardes chiffrées hors racine web : base et pièces jointes, restauration testée périodiquement, rétention documentée et accès minimal.
- Migrations versionnées, additives et testées sur une copie restaurée ; jamais rejouées aveuglément sur une base existante.
- Cache PWA limité au shell et aux ressources publiques ; données privées/API/médias jamais mises en cache par le service worker sans chiffrement et règle explicite.

Objectifs non fonctionnels : disponibilité mensuelle 99,5 % hors maintenance planifiée, réponse p95 des consultations courantes sous 2 secondes sur réseau hôtelier nominal, création d’OT sous 3 secondes hors upload, interface utilisable à 360 px, conformité WCAG 2.1 AA pour les parcours clés, français/arabe avec RTL complet pour l’arabe.

## 10. Parcours d’acceptation prioritaires

1. La réception signale une fuite chambre avec photo ; un OT P1 est créé, l’équipe reçoit l’alerte et les délais SLA sont calculés.
2. Le technicien scanne le QR d’un équipement, accepte l’OT, ajoute diagnostic, pièce et photo après intervention ; la réception valide la remise en service.
3. Le responsable programme un contrôle hebdomadaire avec check-list ; l’occurrence est reportée avec motif puis réalisée ; le tableau de préventif reflète ce statut.
4. Une mesure de chlore hors seuil pendant une ronde crée un OT et une alerte, avec lien bidirectionnel entre mesure et intervention.
5. Le magasinier sort une pièce pour un OT ; le stock et le coût de l’OT sont mis à jour, sans modification possible du mouvement original.
6. Un technicien saisit un index inférieur au précédent ; l’API le rejette. Une correction autorisée conserve l’ancienne trace et le motif.
7. Un utilisateur de l’hôtel A force un identifiant de l’hôtel B dans une requête ; aucune donnée B ne lui est retournée ni modifiée.
8. Une action créée hors ligne est synchronisée une seule fois dès retour réseau et l’utilisateur visualise son état final.
9. Un export est refusé à un utilisateur non autorisé et journalisé lorsqu’il est autorisé.

## 11. Indicateurs de pilotage

| Indicateur | Formule | Périodicité | Cible initiale |
|---|---|---|---|
| Respect SLA | OT résolus dans SLA / OT avec SLA expiré ou résolu | Hebdomadaire | >= 90 %, puis 95 % |
| Délai de prise en charge P1 | Moyenne création -> acceptation | Quotidienne | < 15 min |
| Délai net de résolution | Moyenne création -> résolution hors attente | Hebdomadaire | À fixer par lot |
| Réalisation préventif | Occurrences complétées / occurrences échues | Mensuelle | >= 95 % |
| Taux de réouverture | OT réouverts / OT résolus | Mensuelle | < 5 % |
| Indisponibilité équipement | Minutes d’arrêt / minutes de période | Mensuelle | À définir par criticité |
| Rupture stock critique | Articles sous seuil critiques | Quotidienne | 0 |
| Anomalie énergie | Variation période vs précédente | Mensuelle | Seuil configurable |

## 12. Plan de réalisation recommandé

### Lot 0 — Assainissement et sécurité (2 à 3 semaines)

Cartographier les deux schémas et les routes encore actives ; choisir le référentiel opérationnel ; normaliser les rôles ; remplacer les contrôles de rôle trop larges par des permissions ; vérifier CSRF sur chaque écriture ; interdire les accès directs aux médias et préparer une sauvegarde/restauration validée.

### Lot 1 — Noyau OT et réception (3 à 4 semaines)

Stabiliser la machine d’états, les SLA, l’affectation, les photos, le hors-service et la validation réception. Ajouter les tests d’autorisation, de transitions et d’isolation multi-établissement. Mettre en place les alertes d’escalade.

### Lot 2 — Préventif, QR et conformité (3 à 4 semaines)

Finaliser plans, occurrences, check-lists, QR, rondes, seuils, contrats, obligations et permis. Ajouter import contrôlé du parc équipement et rapport de conformité.

### Lot 3 — Stock, achats et coûts (3 semaines)

Fiabiliser mouvements append-only, sorties liées aux OT, seuils, commandes et approbations. Définir avec finance le rapprochement et les droits de séparation des tâches.

### Lot 4 — Utilités, reporting et mobilité (3 à 4 semaines)

Unifier les compteurs, corrections immuables, comparaisons, rapports consolidés et exports audités. Tester intensivement PWA, file hors ligne et fonctionnement FR/AR/RTL sur téléphones réels.

### Lot 5 — Intégration PMS et généralisation (variable)

Après choix du PMS, implémenter contrats d’API, signature, idempotence, journal de synchronisation et recette sur un hôtel pilote avant déploiement groupe.

## 13. Gouvernance, recette et mise en production

Chaque lot est livré avec : migrations versionnées, tests unitaires/intégration pertinents, scénario de recette métier, contrôle d’autorisation négatif, note de déploiement, plan de retour arrière et mise à jour de la documentation utilisateur. La recette doit être effectuée sur une copie anonymisée/restaurée de la base, jamais directement sur la production.

Le passage en production exige : sauvegarde vérifiée, fenêtre de changement, migrations testées, contrôle des variables d’environnement, HTTPS fonctionnel, comptes de démonstration retirés, vérification des droits, surveillance des erreurs et responsable de retour arrière nommé. Une revue hebdomadaire de KPI et une revue mensuelle des accès, sauvegardes et contrats doivent être planifiées.

## 14. Hors périmètre actuel et décisions à obtenir

Sont hors périmètre du noyau MIA tant qu’ils ne sont pas validés : gestion complète de réservations, facturation client, encaissement, channel manager, CRM marketing et paie. Ils relèvent d’un PMS/ERP ou d’une intégration spécifique.

Décisions attendues du commanditaire :

1. Valider que MIA reste le système opérationnel technique et choisir la stratégie PMS.
2. Valider la nomenclature finale des rôles et le responsable de chaque permission.
3. Fixer les SLA par priorité et les règles d’escalade par établissement.
4. Définir les seuils d’achat, de stock, de consommation et de conformité.
5. Désigner l’hôtel pilote, les responsables de recette et les critères de succès du pilote.
6. Valider la politique de conservation des audits, médias, exports et sauvegardes.

## 15. Conclusion

Le dépôt fournit déjà une base riche pour une plateforme de maintenance hôtelière. La priorité n’est pas d’ajouter un second PMS en parallèle, mais de fiabiliser le noyau MIA : modèle de droits cohérent, isolation multi-établissement, processus OT complet, traçabilité des preuves, gouvernance des données et exploitation mobile. Une fois ce socle accepté et mesuré sur un hôtel pilote, l’intégration PMS pourra enrichir le contexte chambre/séjour sans fragiliser le domaine technique.
