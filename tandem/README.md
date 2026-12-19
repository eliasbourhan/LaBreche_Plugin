# TANDEM — courir à deux

Web-app (PWA) gamifiée pour Isaac & Justine : quêtes santé/sommeil, parcours de course sur une carte 3D de Bruxelles, saison à débloquer, duel hebdo, défis avec gages, enregistrement GPS, liens Fitbit et Strava.

Elle s'installe sur iPhone **et** Android depuis le navigateur, sans App Store ni compte Claude.

## Structure

```
index.html            coquille de l'app (PWA)
config.js             identifiants Fitbit / Strava / Supabase (publics, sans secret)
css/app.css           design
js/app.js             écrans : Accueil, Carte, Saison, Duo, Profil
js/map3d.js           carte 3D isométrique de Bruxelles (Three.js)
js/run.js             course GPS en direct + envoi Strava
js/store.js           XP, niveaux, quêtes, séries, défis, données de démo
js/data.js            parcours, saison, badges, gages (facile à modifier)
js/integrations.js    Fitbit (OAuth PKCE), Strava, synchro duo
supabase/             table de synchro + fonction d'échange de jeton Strava
```

## Mise en ligne (une fois)

N'importe quel hébergement HTTPS statique convient : GitHub Pages, Netlify, Vercel… Il n'y a rien à compiler.
L'adresse obtenue (ex. `https://xxx.github.io/tandem/`) est celle à ouvrir sur les téléphones.

**Installer sur iPhone** : ouvrir l'adresse dans Safari → bouton Partager → « Sur l'écran d'accueil ».
**Installer sur Android** : ouvrir dans Chrome → menu ⋮ → « Installer l'application ».

Sans aucune configuration, l'app fonctionne déjà avec des données d'exemple et le GPS du téléphone.

## Brancher les vrais services (optionnel, à faire une fois)

### 1. Synchro entre les deux téléphones (Supabase, gratuit)
1. Créer un projet sur supabase.com.
2. SQL Editor → coller et exécuter `supabase/schema.sql`.
3. Dans `config.js` : `SUPABASE_URL` et `SUPABASE_ANON_KEY` (Settings → API).
4. Dans l'app, Profil → Synchro duo → le même code secret sur les deux téléphones.

### 2. Fitbit
1. https://dev.fitbit.com/apps/new — type d'application **Client**, URL de redirection = l'adresse exacte de l'app.
2. Copier le « OAuth 2.0 Client ID » dans `FITBIT_CLIENT_ID`.
3. Chaque personne : Profil → Fitbit → Connecter.

Le bracelet reste jumelé à l'app officielle Fitbit (Bluetooth) ; TANDEM lit les données depuis le cloud Fitbit.

### 3. Strava
1. https://www.strava.com/settings/api — « Authorization Callback Domain » = le domaine de l'app.
2. `STRAVA_CLIENT_ID` dans `config.js`.
3. Déployer la fonction : `supabase functions deploy strava-token --no-verify-jwt`
   puis `supabase secrets set STRAVA_CLIENT_ID=… STRAVA_CLIENT_SECRET=…`
4. Chaque personne : Profil → Strava → Connecter.

Astuce : dans l'app Fitbit, activer le partage vers Strava ; les courses du bracelet arrivent alors aussi dans TANDEM via Strava.

## Personnaliser
Tout le contenu du jeu est dans `js/data.js` : ajouter un parcours, changer les gages, l'objectif commun, les badges.
Pour Paris : ajouter des parcours avec des coordonnées en km depuis un nouveau point d'origine.
