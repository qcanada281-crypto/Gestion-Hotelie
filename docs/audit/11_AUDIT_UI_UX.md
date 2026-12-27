# 11 — Audit UI/UX et Design Professionnel

> **Précision méthodologique :** Cet audit s'appuie sur l'inspection du code HTML/CSS/JS et sur les captures d'écran déjà enregistrées dans `tmp/` (`tmp/mia-landing-review/`, `tmp/mia-splash-preview-Gef0kh/`). Aucune nouvelle session navigateur automatisée n'a été exécutée durant cet audit.

## 1. Points forts visuels et ergonomiques

- **Identité visuelle cohérente et haut de gamme :** palette hôtelière raffinée (bleu marine `#0e2439` / `#102b40`, or `#c9a25e` / `#d7b36c`, vert émeraude `#146d63` / `#167b70`, papier ivoire `#f7f5ef`).
- **Support bilingue `FR / AR` avec `RTL` natif :** `text-align: start`, inversions d'icônes fléchées en arabe, adaptation des polices et alignements dans `landing-editorial.css`, `ops-modules.css`, `utilities.js`, `garden-pool.js`, `reports.js`, `inventory.js`.
- **Saisie terrain simplifiée (`Mobile-First`) :**
  - Onglets horizontaux dédiés (`Eau potable`, `Électricité`, `Gaz`, séparés de `Jardin & Piscine`).
  - Champs de saisie larges (`min-height: 44–46px`, `font-size: 16px` évitant le zoom forcé iOS).
  - Aperçu immédiat de la consommation calculée avant enregistrement.
- **Écran iPhone / Safe Area corrigé :** `env(safe-area-inset-top)` et `env(safe-area-inset-bottom)` ajoutés sur `landing.html`, plus messages d'installation Safari clairs.
- **Accessibilité de base :** attributs `aria-label`, `aria-live`, `role="status"`, `focus-visible`, prise en charge de `prefers-reduced-motion` sur la landing page et le marquee.

## 2. Faiblesses et incohérences UI/UX constatées

1. **Fragmentation de la navigation (`Critique UX`) :** `home.html` et `dashboard.html` n'exposent pas encore les nouveaux modules (`utilities.html`, `garden-pool.html`, `inventory.html`, `compliance.html`, `reports.html`, `staff-shifts.html`, `messages.html`) dans leur barre latérale.
2. **Coexistence de deux langages visuels :**
   - `landing.html` utilise le thème éditorial (`landing-editorial.css` : fond papier ivoire + marine + or).
   - `home.html` / `dashboard.html` / `electricity-meters.html` utilisent `app.css`.
   - `utilities.html` / `garden-pool.html` / `inventory.html` / `reports.html` / `compliance.html` utilisent `ops-modules.css`.
   → Harmoniser les tokens CSS (`--color-*`) et le menu latéral commun améliorerait nettement la perception « produit SaaS unifié ».
3. **Utilisation de `alert()` / `prompt()` natifs** dans `planning.js` (report), `inventory.js` (mouvements/inventaire), `equipment.js` (historique), `app.js` (erreurs). À remplacer par des modales HTML `<dialog>` stylisées et des toasts non bloquants.
4. **Absence d'états `Loading` (skeletons) homogènes** sur les nouveaux tableaux (`utilities.js`, `garden-pool.js`, `inventory.js`, `reports.js`).
5. **Images brisées attendues sur `utilities.html` et `garden-pool.html`** tant que `mia_media.php` ne sert pas le sous-dossier `uploads/utilities/`.
6. **Contraste et lisibilité du texte en mode `marquee` :** vérifier que le contraste or/marine reste confortable sur mobile en plein soleil.
7. **Absence de liens/modales UI pour créer un contrat, une obligation légale ou un permis de travail** dans `compliance.html`.

## 3. Captures de référence présentes dans le workspace

- `tmp/mia-landing-review/fr-1440.png` et `ar-1440.png` (desktop FR/AR).
- `tmp/mia-landing-review/fr-390.png` et `ar-390.png` (mobile FR/AR).
- `tmp/mia-splash-preview-Gef0kh/mobile-first.png`, `mobile-second.png`, `desktop.png` (animation `pwa-launch`).
