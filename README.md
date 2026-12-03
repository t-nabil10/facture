# Facturation en masse — auto-entrepreneurs

Application web (PWA) 100 % locale : HTML/CSS/JavaScript, IndexedDB, service worker. Aucune base de données externe, aucun serveur personnel, aucune dépendance (générateur PDF et lecteur CSV intégrés).
Elle fonctionne hors ligne après le premier chargement et sauvegarde automatiquement ses données dans un dépôt GitHub **privé**.

## Fonctions
Entrepreneurs, clients, groupes de facturation · génération individuelle et en masse (récapitulatif, anti-doublons) · numérotation `F-AAAA-MM-001` par entrepreneur et par mois (jamais réutilisée) · PDF au modèle fourni (logo, montant en lettres, signature) · historique filtrable, export CSV, suppression journalisée · tableau de bord · sauvegarde GitHub automatique, restauration automatique, conflits, annulation · export/import JSON · installation sur Android, iPhone, Windows, macOS.

## Règles de facturation
- Montant et nombre de jours d'un groupe = valeurs **par facture**. « Mi-mois et fin de mois » = 2 factures par mois (1–15 et 16–fin).
- Date de facture : mi-mois = le **14 ou le 15** ; fin de mois = dernier jour du mois, ou le **14 / 15 du mois suivant**. Valeurs par défaut dans **Paramètres**, modifiables à chaque génération. Le numéro suit le mois de la **date** de facture (ex. facture du 15/01 → `F-AAAA-01-001`). La ville (« Fait à … ») et la mention légale se règlent aussi dans **Paramètres**.
- La génération en masse utilise le **client par défaut** défini sur chaque groupe.
- **Deux modèles de PDF** : « Classique » (calqué sur votre modèle) et « Pro » (en-tête marine, accent doré, panneau de total), mêmes données. Modèle par défaut dans **Paramètres**, modifiable à chaque génération ; chaque facture garde le modèle choisi à sa création.
- Les factures conservent une copie des informations entrepreneur/client au moment de la création.
- Numéros : un compteur par entrepreneur et par mois ; un numéro supprimé n'est jamais réattribué.

## Import CSV
Boutons **Modèle CSV**, **Importer CSV** et **Exporter CSV** sur les pages Entrepreneurs et Clients. Séparateur `;` (ou `,`), encodage UTF-8. La première ligne contient les en-têtes (libellés du modèle). Obligatoires : Nom, Prénom, ICE (entrepreneurs) ; Nom (clients). L'ICE doit avoir 15 chiffres ; les doublons (même ICE) et les lignes invalides sont ignorés et comptés dans le bilan. Excel supprime les 0 du début : l'import les rétablit pour l'ICE et le téléphone (ex. 648403812 → 0648403812). Supprimez la ligne d'exemple du modèle avant d'importer vos données.

## 1. Déploiement sur GitHub Pages (code public)
1. Créez un dépôt **public** `facturation-app` sur GitHub.
2. Envoyez-y **le contenu** du dossier (index.html, manifest.json, service-worker.js, css/, js/, icons/ à la racine du dépôt) : *Add file > Upload files*.
3. *Settings > Pages* : Source « Deploy from a branch », branche `main`, dossier `/ (root)`. L'adresse sera `https://VOTRE-COMPTE.github.io/facturation-app/` (HTTPS, nécessaire pour la PWA).
4. Ce dépôt ne contient **aucune donnée** : uniquement le code.

## 2. Dépôt privé pour les sauvegardes
1. Créez un dépôt **privé** `facturation-backups` (cochez « Add a README » pour créer la branche `main`).
2. GitHub > *Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token* :
   - *Repository access* : **Only select repositories** → `facturation-backups` uniquement ;
   - *Permissions > Repository permissions > Contents* : **Read and write** ;
   - expiration : 90 jours (à renouveler).
3. Dans l'application : page **Sauvegarde et restauration** → saisissez votre compte, `facturation-backups`, `main`, le token → *Enregistrer et tester*. Un dépôt public est refusé.
4. Cliquez sur *Sauvegarder maintenant* : le dossier `backups/` apparaît dans le dépôt privé.

### Sécurité — à lire
- Le token est stocké **en clair dans la base locale du navigateur** de chaque appareil (jamais dans le code, jamais dans les sauvegardes). Toute personne ayant accès à l'appareil déverrouillé, ou une faille d'injection de script, pourrait le lire. Aucun navigateur sans serveur ne peut garantir mieux.
- Le périmètre limité du token (un seul dépôt, Contents seulement) réduit les dégâts. Révoquez-le sur GitHub en cas de perte d'appareil.
- Les sauvegardes contiennent des données clients : gardez le dépôt privé.
- Limites GitHub : l'API a des limites de débit (largement suffisantes ici) ; l'API « Contents » convient à des fichiers de quelques Mo ; pas de synchronisation en arrière-plan sur iPhone (la sauvegarde se fait application ouverte).

## 3. Sauvegarde et restauration
- **Automatique** : 10 s après une modification, à la fermeture de l'onglet, toutes les 5 min. Hors ligne : « En attente de connexion », reprise automatique au retour d'Internet.
- **Écriture sûre** : fichier daté → relecture + vérification (SHA-256) → `backup-latest.json` → vérification. 30 sauvegardes datées conservées.
- **Au démarrage** : stockage vide → restauration automatique ; sauvegarde distante plus récente et rien de non sauvegardé → mise à jour ; sauvegarde plus ancienne → jamais appliquée ; modifications des deux côtés → **fenêtre de conflit**, rien n'est écrasé sans votre choix.
- Avant toute restauration, une sauvegarde de sécurité locale est faite : **Annuler la dernière restauration** la récupère.
- Manuel : export/import JSON (format, version et intégrité vérifiés), « Restaurer maintenant », « Choisir une sauvegarde ».
- **Nouvel appareil ou stockage effacé** : ouvrez l'application, saisissez le token dans la page Sauvegarde : les données sont restaurées automatiquement. (Effacer les données du navigateur supprime aussi le token : il faut le ressaisir.)
- Ce n'est pas une synchronisation temps réel multi-appareils : utilisez un appareil à la fois, ou résolvez les conflits proposés.

## 4. Installation (PWA)
- **Android (Chrome)** : ouvrez l'adresse GitHub Pages → menu ⋮ → *Installer l'application*.
- **iPhone / iPad (Safari uniquement)** : bouton Partager → *Sur l'écran d'accueil*. Safari peut purger les données de sites non installés après quelques jours d'inactivité : installez l'application et gardez la sauvegarde GitHub active.
- **Windows / macOS (Chrome ou Edge)** : icône d'installation dans la barre d'adresse → *Installer*.

## 5. Mises à jour
Remplacez les fichiers du dépôt public et **changez `VERSION` dans `service-worker.js`** (`v1` → `v2`). À la visite suivante, un bandeau « Nouvelle version disponible » propose la mise à jour. Les données (IndexedDB) ne sont pas touchées.

## 6. Test en local
`python -m http.server 8000` dans le dossier, puis `http://localhost:8000`. Ne pas ouvrir `index.html` en double-clic (`file://` bloque les modules JavaScript). Le logo se remplace en remplaçant `icons/logo-ae.jpg` (JPEG).

## 7. État des tests (réalisés dans Chromium, API GitHub simulée)
Testés : CRUD, import/export CSV, génération individuelle et en masse, doublons, numérotation, PDF, historique, hors ligne (rechargement, données, création de facture et PDF), sauvegarde auto/hors ligne/reprise, restauration automatique, conflit, annulation, sauvegardes corrompues, import JSON corrompu.
**Non testés** : API GitHub réelle, installation sur Android/iPhone/Windows/macOS, rendu sur mobile réel, notification de mise à jour entre deux versions. Vérifiez ces points avec votre propre dépôt et vos appareils.
