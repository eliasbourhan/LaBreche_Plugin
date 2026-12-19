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

### 2. Bracelet Google Fitbit Air (API Google Health)
Le Fitbit Air se jumelle avec l'app **Google Health**. TANDEM lit ses données (pas, sommeil, FC au repos,
minutes en zone active, courses) via l'**API Google Health**, avec une connexion Google faite dans le navigateur.
À faire une fois, avec un **compte Google personnel** :
1. https://console.cloud.google.com → nouveau projet « tandem ».
2. « API et services » → Bibliothèque → activer **Google Health API**.
3. « Écran de consentement OAuth » : type **Externe**, statut **Test**, et ajouter en *utilisateurs test*
   les adresses Gmail qu'Isaac et Justine utilisent dans l'app Google Health (limite : 100).
4. « Identifiants » → Créer → **ID client OAuth** → *Application Web* :
   origine JavaScript autorisée = domaine de l'app ; URI de redirection = adresse exacte de l'app.
5. Copier l'ID client dans `GOOGLE_CLIENT_ID` (`config.js`).

En mode Test, Google affiche un écran « application non validée » (normal, c'est votre propre app) et le
jeton dure 1 h : le bouton « Synchro » repasse simplement par Google quand il a expiré.
Le bracelet n'a pas de GPS : les footings s'enregistrent avec le GPS du téléphone, directement dans TANDEM.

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
