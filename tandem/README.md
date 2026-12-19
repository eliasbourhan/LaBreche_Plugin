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
Déjà fait : projet « tandem » sur le compte Supabase personnel, schéma `supabase/schema.sql` appliqué,
fonction `strava-token` déployée, `config.js` rempli.
4. Dans l'app, Profil → Synchro duo → le même code secret sur les deux téléphones.

### 2. Bracelet Google Fitbit Air
Le Fitbit Air se jumelle avec l'app **Google Health**. L'ancienne API Fitbit a été fermée en novembre 2026 ;
ses données se lisent désormais via l'**API Google Health** (OAuth Google). Intégration à finaliser
(`js/integrations.js`, `FITBIT_CLIENT_ID` dans `config.js`). Le bracelet n'a pas de GPS : les footings
s'enregistrent avec le GPS du téléphone, directement dans TANDEM.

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
