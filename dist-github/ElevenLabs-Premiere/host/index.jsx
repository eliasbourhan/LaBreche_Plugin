/**
 * host/index.jsx — côté ExtendScript (s'exécute DANS Premiere Pro).
 * Appelé depuis le panneau via CSInterface.evalScript().
 *
 * Convention de retour : toutes les fonctions renvoient une chaîne JSON
 * construite à la main (pas d'objet JSON natif en ExtendScript ES3) :
 *   { "ok": true, ... }  ou  { "ok": false, "error": "..." }
 */

/* eslint-disable */

function ELPP_escape(s) {
  if (s === null || s === undefined) return '';
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')
    .replace(/\t/g, '\\t');
}

function ELPP_ok(extraJson) {
  return '{"ok":true' + (extraJson ? ',' + extraJson : '') + '}';
}

function ELPP_fail(message) {
  return '{"ok":false,"error":"' + ELPP_escape(message) + '"}';
}

/* ------------------------------------------------------------------ */
/*  Infos séquence active                                              */
/* ------------------------------------------------------------------ */

function ELPP_getSequenceInfo() {
  try {
    var seq = app.project.activeSequence;
    if (!seq) {
      return ELPP_ok('"hasSequence":false');
    }
    var pos = seq.getPlayerPosition(); // objet Time
    return ELPP_ok(
      '"hasSequence":true' +
      ',"name":"' + ELPP_escape(seq.name) + '"' +
      ',"playheadSeconds":' + pos.seconds +
      ',"audioTrackCount":' + seq.audioTracks.numTracks
    );
  } catch (e) {
    return ELPP_fail('Infos séquence : ' + e.toString());
  }
}

/* ------------------------------------------------------------------ */
/*  Import de fichiers dans le projet                                  */
/* ------------------------------------------------------------------ */

/**
 * Retrouve un projectItem par chemin média, en profondeur.
 */
function ELPP_findItemByPath(bin, mediaPath) {
  var lower = String(mediaPath).toLowerCase();
  for (var i = 0; i < bin.children.numItems; i++) {
    var child = bin.children[i];
    try {
      if (child.type === ProjectItemType.BIN) {
        var found = ELPP_findItemByPath(child, mediaPath);
        if (found) return found;
      } else {
        var p = child.getMediaPath();
        if (p && String(p).toLowerCase() === lower) return child;
      }
    } catch (e) { /* certains items n'ont pas de chemin */ }
  }
  return null;
}

/**
 * Importe un fichier (MP3, SRT, ...) dans le projet.
 * Le SRT arrive comme élément de sous-titres que le monteur peut
 * glisser sur une piste de légendes.
 */
function ELPP_importFile(filePath) {
  try {
    var f = new File(filePath);
    if (!f.exists) return ELPP_fail('Fichier introuvable : ' + filePath);

    var success = app.project.importFiles(
      [filePath],
      true,                     // supprime l'UI d'import
      app.project.rootItem,     // chutier cible
      false                     // pas une séquence d'images
    );
    if (!success) return ELPP_fail('Premiere a refusé l\'import de : ' + filePath);
    return ELPP_ok('"path":"' + ELPP_escape(filePath) + '"');
  } catch (e) {
    return ELPP_fail('Import : ' + e.toString());
  }
}

/* ------------------------------------------------------------------ */
/*  Import + insertion sur la timeline au playhead                     */
/* ------------------------------------------------------------------ */

/**
 * @param filePath   chemin du MP3 généré
 * @param trackIndex index de piste audio (0 = A1)
 * @param mode       "overwrite" (écrase) ou "insert" (pousse la suite)
 */
function ELPP_importAndInsert(filePath, trackIndex, mode) {
  try {
    var seq = app.project.activeSequence;
    if (!seq) return ELPP_fail('Aucune séquence active. Ouvrez une séquence puis réessayez.');

    var importResult = ELPP_importFile(filePath);
    if (importResult.indexOf('"ok":true') === -1) return importResult;

    var item = ELPP_findItemByPath(app.project.rootItem, filePath);
    if (!item) return ELPP_fail('Fichier importé mais introuvable dans le projet.');

    var idx = parseInt(trackIndex, 10);
    if (isNaN(idx) || idx < 0) idx = 0;
    if (idx >= seq.audioTracks.numTracks) {
      return ELPP_fail('La piste A' + (idx + 1) + ' n\'existe pas (la séquence a ' +
                       seq.audioTracks.numTracks + ' piste(s) audio).');
    }

    var track = seq.audioTracks[idx];
    if (track.isLocked && track.isLocked()) {
      return ELPP_fail('La piste A' + (idx + 1) + ' est verrouillée.');
    }

    var seconds = seq.getPlayerPosition().seconds;

    if (String(mode) === 'insert') {
      track.insertClip(item, seconds);
    } else {
      track.overwriteClip(item, seconds);
    }

    return ELPP_ok(
      '"track":' + idx +
      ',"atSeconds":' + seconds +
      ',"mode":"' + ELPP_escape(mode) + '"'
    );
  } catch (e) {
    return ELPP_fail('Insertion timeline : ' + e.toString());
  }
}

/* ------------------------------------------------------------------ */
/*  Chemin du média sélectionné (panneau Projet OU timeline)           */
/* ------------------------------------------------------------------ */

/** Parcourt des pistes (audio ou vidéo) et renvoie le 1er clip sélectionné
 *  qui pointe vers un média sur disque : { path, name } ou null. */
function ELPP_scanTracksForSelection(tracks) {
  for (var t = 0; t < tracks.numTracks; t++) {
    var track = tracks[t];
    for (var c = 0; c < track.clips.numItems; c++) {
      var clip = track.clips[c];
      try {
        var selected = (typeof clip.isSelected === 'function') ? clip.isSelected() : clip.isSelected;
        if (selected && clip.projectItem) {
          var p = clip.projectItem.getMediaPath();
          if (p) return { path: p, name: clip.name };
        }
      } catch (e) { /* clip sans média (titre, couleur…) : on continue */ }
    }
  }
  return null;
}

function ELPP_getSelectedMediaPath() {
  try {
    // 1) Sélection dans le panneau Projet (chutier)
    var selection = app.getCurrentProjectViewSelection();
    if (selection && selection.length) {
      for (var i = 0; i < selection.length; i++) {
        try {
          if (selection[i].type !== ProjectItemType.BIN) {
            var p = selection[i].getMediaPath();
            if (p) {
              return ELPP_ok(
                '"path":"' + ELPP_escape(p) + '"' +
                ',"name":"' + ELPP_escape(selection[i].name) + '"' +
                ',"source":"chutier"'
              );
            }
          }
        } catch (e) { /* item sans média, on continue */ }
      }
    }

    // 2) Sélection dans la timeline de la séquence active (audio puis vidéo)
    var seq = app.project.activeSequence;
    if (seq) {
      var hit = ELPP_scanTracksForSelection(seq.audioTracks);
      if (!hit) hit = ELPP_scanTracksForSelection(seq.videoTracks);
      if (hit) {
        return ELPP_ok(
          '"path":"' + ELPP_escape(hit.path) + '"' +
          ',"name":"' + ELPP_escape(hit.name) + '"' +
          ',"source":"timeline"'
        );
      }
    }

    return ELPP_fail('Aucun média sélectionné. Cliquez sur un clip dans la timeline, ' +
                     'ou sur un rush dans le panneau Projet, puis réessayez.');
  } catch (e) {
    return ELPP_fail('Sélection : ' + e.toString());
  }
}

/* ------------------------------------------------------------------ */
/*  Export de l'audio de la séquence active (montage complet)          */
/* ------------------------------------------------------------------ */

/** Vrai si le nom de fichier .epr désigne un preset purement audio. */
function ELPP_eprLooksAudio(name) {
  var n = String(name).toLowerCase();
  // écarte les presets vidéo qui contiennent quand même « audio » dans leur nom
  if (/(uhd|dci|prores|dnxh|h264|h\.264|hevc|xdcam|mxf|1080|720|2160|\b4k\b|vr |stock|match source|proxy)/i.test(n)) {
    return false;
  }
  return /(waveform|wave|wav|aiff|aif|aac|mp3|m4a|audio only|audioonly)/i.test(n);
}

/** Score de préférence : WAV d'abord (extension du fichier de sortie = .wav). */
function ELPP_audioPresetScore(name) {
  var n = String(name).toLowerCase();
  if (/waveform|wave|wav/.test(n)) return 0;
  if (/aiff|aif/.test(n)) return 1;
  if (/aac|m4a/.test(n)) return 2;
  if (/mp3/.test(n)) return 3;
  return 4;
}

/** Collecte récursivement les .epr sous un dossier (profondeur limitée). */
function ELPP_collectEpr(folder, depth, out) {
  if (!folder || !folder.exists || depth < 0) return;
  var files;
  try { files = folder.getFiles(); } catch (e) { return; }
  for (var i = 0; i < files.length; i++) {
    var it = files[i];
    if (it instanceof Folder) {
      ELPP_collectEpr(it, depth - 1, out);
    } else if (/\.epr$/i.test(it.name)) {
      out.push(it.fsName);
    }
  }
}

/** Cherche un preset d'export audio : préréglages utilisateur + presets système
 *  livrés avec Premiere. Renvoie le chemin d'un preset audio (WAV en priorité). */
function ELPP_autoFindAudioPreset() {
  var roots = [];
  try { roots.push(Folder.userData.fsName + '/Adobe/Adobe Media Encoder'); } catch (e) {}
  try { roots.push(Folder('~').fsName + '/Documents/Adobe/Adobe Media Encoder'); } catch (e) {}

  // Presets système à l'intérieur des installations de Premiere Pro
  var appBases = ['/Applications', 'C:\\Program Files\\Adobe', 'C:\\Program Files (x86)\\Adobe'];
  for (var a = 0; a < appBases.length; a++) {
    try {
      var base = new Folder(appBases[a]);
      if (!base.exists) continue;
      var subs = base.getFiles();
      for (var s = 0; s < subs.length; s++) {
        if (subs[s] instanceof Folder && /Adobe Premiere Pro/i.test(subs[s].name)) {
          // macOS : .../Nom.app/Contents/MediaIO/systempresets
          roots.push(subs[s].fsName + '/' + subs[s].name + '.app/Contents/MediaIO/systempresets');
          // Windows : .../MediaIO/systempresets
          roots.push(subs[s].fsName + '/MediaIO/systempresets');
        }
      }
    } catch (e) { /* base inaccessible */ }
  }

  var all = [];
  for (var i = 0; i < roots.length; i++) {
    ELPP_collectEpr(new Folder(roots[i]), 3, all);
  }

  var best = null, bestScore = 99;
  for (var j = 0; j < all.length; j++) {
    var baseName = all[j].replace(/^.*[\/\\]/, '');
    if (!ELPP_eprLooksAudio(baseName)) continue;
    var score = ELPP_audioPresetScore(baseName);
    if (score < bestScore) { best = all[j]; bestScore = score; }
  }
  return best;
}

/**
 * Exporte l'audio de la séquence active vers outputPath (montage entier),
 * puis renvoie le chemin. presetPath est facultatif (sinon auto-détection).
 */
function ELPP_exportSequenceAudio(outputPath, presetPath) {
  try {
    var seq = app.project.activeSequence;
    if (!seq) return ELPP_fail('Aucune séquence active. Ouvrez la séquence à sous-titrer.');

    var preset = (presetPath && new File(presetPath).exists) ? presetPath : ELPP_autoFindAudioPreset();
    if (!preset) {
      return ELPP_fail('Aucun preset d\'export audio trouvé. Dans l\'onglet Réglages, choisissez ' +
        'un fichier .epr audio — ou créez-en un une fois : Fichier → Exporter → Média → ' +
        'format « Forme d\'onde », puis « Enregistrer le préréglage ».');
    }

    var out = new File(outputPath);
    if (out.exists) { try { out.remove(); } catch (e) {} }

    // 0 = séquence entière
    seq.exportAsMediaDirect(outputPath, preset, 0);

    var written = new File(outputPath);
    if (!written.exists || written.length === 0) {
      return ELPP_fail('L\'export audio n\'a produit aucun fichier. Le preset choisi est-il bien ' +
                       'un preset audio (Forme d\'onde / AAC) ?');
    }
    return ELPP_ok(
      '"path":"' + ELPP_escape(outputPath) + '"' +
      ',"preset":"' + ELPP_escape(preset) + '"'
    );
  } catch (e) {
    return ELPP_fail('Export audio de la séquence : ' + e.toString());
  }
}

/* ------------------------------------------------------------------ */
/*  Dossier du projet (pour ranger les fichiers générés à côté)        */
/* ------------------------------------------------------------------ */

function ELPP_getProjectDir() {
  try {
    if (app.project && app.project.path) {
      var f = new File(app.project.path);
      return ELPP_ok('"dir":"' + ELPP_escape(f.parent.fsName) + '"');
    }
    return ELPP_fail('Projet non enregistré.');
  } catch (e) {
    return ELPP_fail(e.toString());
  }
}
