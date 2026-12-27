# 06 — Fonctionnalités Hors Cahier des Charges

Le projet contient plusieurs modules et raffinements qui ne figurent pas explicitement dans `CDC / TEC / 001` (V1, 11/12/2026).

| Fonctionnalité | Nature | Valeur ajoutée | Qualité / Preuve | Recommandation |
|---|---|---|---|---|
| **1. Page vitrine éditoriale (`landing.html`) & modal de bienvenue** | Expérience utilisateur / Marketing | **Élevée** (présentation client & onboarding FR/AR) | Bonne (`landing-editorial.css`, `welcome-modal.js`, `marquee`) | **Conserver et documenter** (veiller à ne pas promettre de fonctions non livrées) |
| **2. Formulaire public d'urgence client en chambre** | Valeur ajoutée métier | **Élevée** (canal rapide pour clients sans compte) | Bonne (`mia_guest_requests.php`, `media_access_test.php`) | **Conserver** (conforme à l'esprit de rapidité du CDC) |
| **3. Messagerie interne par incident avec pièces jointes et accusés de lecture** | Automatisation / Collaboration | **Élevée** (remplace réellement le fil WhatsApp) | Très bonne (4 fichiers de tests dédiés passés) | **Conserver et valoriser** lors de la recette |
| **4. Animation de lancement PWA (`pwa-launch.js`)** | Expérience utilisateur | **Faible / Moyenne** | **Régression** : `tests/pwa_launch_test.js` échoue | **Corriger** pour rétablir le contrat testé (ne pas afficher dans un onglet standard ou mettre à jour le test après décision) |
| **5. Double module électricité (`electricity-meters.html` + `utilities.html`)** | Redondance fonctionnelle | **Risque de confusion** | Les deux coexistent (`mia_electricity_meters.php` vs `mia_utilities.php`) | **Consolider** à terme pour éviter la double saisie |
| **6. Schéma historique `hotel_saas` (réservations, clients, paiements) + `api/auth.php`, `dashboard.php`, `health.php`** | Code hérité / Hors périmètre | **Nulle** (hors noyau GMAO MIA) | Risque de confusion architecturale | **Archiver / Isoler** ou retirer après confirmation |
| **7. Build statique Vercel (`vercel.json`, `scripts/build-vercel-static.js`)** | Déploiement / Démo | **Moyenne** (utile pour montrer l'UI) | Bonne (`vercel_static_build_test.js` passé) | **Documenter clairement** comme démo statique (sans backend PHP) |
| **8. Inscription en ligne des employés (`employee-register.html` + validation admin)** | Automatisation RH | **Moyenne** (facilite l'onboarding) | Bonne (`mia_employee_registration.php`) | **Conserver** avec contrôle admin obligatoire |
