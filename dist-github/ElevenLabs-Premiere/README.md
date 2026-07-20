# ElevenLabs pour Premiere Pro

Panneau CEP qui permet de **générer des voix off** (Text-to-Speech) et de
**transcrire des sous-titres** (Speech-to-Text, modèle Scribe) directement
dans Adobe Premiere Pro, sans passer par le site d'ElevenLabs.

Aucune installation de logiciel supplémentaire n'est nécessaire : il suffit de
copier un dossier et d'activer une option. Comptez 5 minutes.

---

## 1. Installation

### Étape A — Copier le dossier de l'extension

Copiez le dossier complet `ElevenLabs-Premiere` dans le dossier des extensions
CEP d'Adobe :

- **Windows** : `%APPDATA%\Adobe\CEP\extensions\`
  (collez ce chemin tel quel dans la barre d'adresse de l'Explorateur)
- **macOS** : `~/Library/Application Support/Adobe/CEP/extensions/`
  (dans le Finder : menu Aller → Aller au dossier… et collez le chemin)

Si le dossier `extensions` n'existe pas, créez-le.

Résultat attendu, par exemple sur Mac :
`~/Library/Application Support/Adobe/CEP/extensions/ElevenLabs-Premiere/CSXS/manifest.xml`

### Étape B — Activer le mode debug CEP (obligatoire, une seule fois)

L'extension n'étant pas signée par Adobe, il faut autoriser les extensions
« non signées ». C'est sans danger et réversible.

**macOS** — ouvrez le Terminal (Applications → Utilitaires) et collez :

```bash
defaults write com.adobe.CSXS.11 PlayerDebugMode 1
defaults write com.adobe.CSXS.12 PlayerDebugMode 1
```

**Windows** — touche Windows + R, tapez `regedit`, puis :

1. Naviguez vers `HKEY_CURRENT_USER\Software\Adobe\CSXS.11`
   (et aussi `CSXS.12` si présent).
2. Clic droit → Nouveau → Valeur chaîne. Nom : `PlayerDebugMode`, valeur : `1`.

> CSXS.11 couvre Premiere 2022–2023, CSXS.12 les versions plus récentes.
> Activer les deux ne pose aucun problème.

### Étape C — Redémarrer Premiere

Fermez complètement Premiere Pro et relancez-le. Le panneau apparaît dans
**Fenêtre → Extensions → ElevenLabs**.

---

## 2. Première utilisation : la clé API

1. Récupérez la clé API du compte ElevenLabs de l'équipe
   (sur elevenlabs.io : icône de profil → *API Keys*).
2. Dans le panneau, onglet **Réglages** : collez la clé, puis
   **Enregistrer et tester la clé**.
3. Si tout va bien : « Clé valide, enregistrée » et la liste des voix se charge.

La clé est stockée **uniquement sur votre machine**, dans le dossier de données
utilisateur de l'extension (hors du dossier de l'extension elle-même — elle ne
peut donc jamais se retrouver dans le code ni sur un dépôt Git).

---

## 3. Générer une voix off

1. Ouvrez votre séquence et placez la **tête de lecture** là où la voix off
   doit commencer.
2. Onglet **Voix off** : écrivez ou collez le texte.
3. Choisissez la **voix** et le **modèle** :
   - *Multilingual v2* : le meilleur rendu pour une voix off classique ;
   - *Eleven v3* : plus expressif ;
   - *Flash v2.5* : plus rapide, pour les brouillons.
4. Ajustez si besoin les curseurs (les valeurs par défaut vont très bien) :
   - **Stabilité** : bas = plus vivant, haut = plus régulier ;
   - **Similarité** : fidélité à la voix d'origine ;
   - **Style** : exagération du style (laisser à 0 en général).
5. Laissez cochée l'option **Insérer à la tête de lecture**, choisissez la
   piste (A1…A4) et le mode :
   - **Écraser** : le clip se pose sur la piste et recouvre ce qui s'y trouve ;
   - **Insérer** : le clip pousse la suite de la piste vers la droite.
6. Cliquez **Générer la voix off**. Le MP3 est créé, importé dans le projet
   et posé sur la timeline.

Si l'option d'insertion est décochée, le MP3 est simplement ajouté au chutier.

---

## 4. Transcrire des sous-titres

Choisissez d'abord la **langue** (ou laissez la détection automatique) et, si
la vidéo contient plusieurs intervenants, cochez **Séparer les locuteurs**.
Deux modes de transcription :

### a) Le montage complet (recommandé, calé sur la timeline)

À utiliser quand votre montage est terminé, pour sous-titrer tout ce qu'on
entend dans la séquence, dans l'ordre, avec les coupes.

1. Onglet **Sous-titres** → **Transcrire l'audio de la séquence**.
2. L'extension exporte automatiquement l'audio de la séquence active, l'envoie
   à Scribe, puis importe le `.srt`. Les timecodes sont **calés sur la
   séquence** (départ à 0 = début de séquence).
3. **Glissez le .srt du chutier sur la timeline** : les sous-titres tombent en
   face de votre montage.

> Cet export a besoin d'un **preset audio**. L'extension en cherche un
> automatiquement ; si elle n'en trouve pas, créez-en un une seule fois
> (Fichier → Exporter → Média → format « Forme d'onde » → *Enregistrer le
> préréglage*), ou désignez un fichier `.epr` dans l'onglet Réglages.

### b) Un fichier ou un clip précis

1. **Choisir un fichier…** : n'importe quelle vidéo ou audio du disque ; **ou**
   **Clip sélectionné (timeline ou projet)** : cliquez sur un clip dans la
   timeline (ou un rush dans le panneau Projet) puis sur ce bouton.
2. Cliquez **Transcrire ce fichier**.

> Ce mode transcrit le **fichier source complet** du clip, pas seulement la
> partie rognée dans la séquence, et les timecodes sont ceux du fichier source.
> Pour des sous-titres calés sur le montage, préférez le mode (a).

Dans les deux cas, le `.srt` est généré avec des lignes ≤ 42 caractères,
2 lignes max, coupées sur la ponctuation et les silences. Après l'avoir posé
sur la timeline, vous pouvez corriger chaque sous-titre dans la fenêtre Texte
(Fenêtre → Texte) et appliquer votre style graphique. La transcription d'une
vidéo longue peut prendre plusieurs minutes — la barre de progression reste
active pendant ce temps.

---

## 5. En cas de problème

| Symptôme | Solution |
|---|---|
| Le panneau n'apparaît pas dans Fenêtre → Extensions | Vérifiez l'étape B (PlayerDebugMode) et que le dossier est bien au bon endroit, puis redémarrez Premiere. |
| « Clé API invalide (401) » | La clé a été mal copiée ou révoquée : recollez-la dans Réglages. |
| « Limite de requêtes atteinte (429) » | Le quota ElevenLabs est momentanément saturé : attendez une minute et réessayez. |
| « Aucun preset d'export audio trouvé » | Créez un preset audio (Exporter → Média → « Forme d'onde » → Enregistrer le préréglage), ou désignez un `.epr` dans Réglages. |
| L'export de la séquence produit un fichier vide | Le preset choisi n'est pas un preset audio : choisissez-en un de type Forme d'onde / AAC dans Réglages. |
| « Aucune séquence active » | Ouvrez (double-cliquez) une séquence avant de générer avec insertion. |
| « La piste A2 n'existe pas » | Ajoutez une piste audio à la séquence ou choisissez A1. |
| Le panneau est blanc/vide | Fermez Premiere, vérifiez que `lib/CSInterface.js` est présent, relancez. |

### Où sont rangés les fichiers générés (MP3, SRT)

Vous choisissez la destination dans l'onglet **Réglages**, section
« Destination des fichiers générés » :

- **À côté du projet Premiere** (par défaut) : les fichiers vont dans un
  sous-dossier `ElevenLabs` à côté de votre `.prproj` — ils suivent donc le
  projet quand vous l'archivez ou le déplacez. Tant que le projet n'est pas
  encore enregistré, ils atterrissent dans le dossier de données de l'extension
  (repli automatique) ; enregistrez le projet avant de générer pour qu'ils
  aillent directement à côté.
- **Dossier personnalisé** : cliquez sur **Choisir…** et sélectionnez le
  dossier de votre choix (ex. un dossier « Rushs audio » sur un disque partagé).
  Tous les fichiers y seront écrits, quel que soit le projet ouvert.

Le chemin réellement utilisé est rappelé en bas de l'onglet Réglages.

---

## 6. Structure technique (pour les curieux)

```
ElevenLabs-Premiere/
├── CSXS/manifest.xml      Déclaration CEP (Premiere, Node activé)
├── client/                Interface du panneau (HTML/CSS/JS)
├── host/index.jsx         Actions dans Premiere (import, timeline)
├── lib/CSInterface.js     Bibliothèque officielle Adobe
├── lib/elevenlabs.js      Appels API ElevenLabs + génération SRT (Node natif)
└── .debug                 Debug à l'adresse localhost:8092
```

Aucune dépendance externe : uniquement les modules Node intégrés à CEP.
