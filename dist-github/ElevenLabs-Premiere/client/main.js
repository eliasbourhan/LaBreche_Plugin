/**
 * client/main.js — logique du panneau.
 * - CSInterface pour parler à Premiere (ExtendScript, host/index.jsx)
 * - cep_node.require pour charger lib/elevenlabs.js (Node : réseau + fichiers)
 */

(function () {
  'use strict';

  /* -------------------------------------------------------------- */
  /*  Helpers UI (attachés avant tout, même si CEP est absent)       */
  /* -------------------------------------------------------------- */

  function $(id) { return document.getElementById(id); }

  var statusEl = $('status');
  var progressEl = $('progress');

  function switchTab(name) {
    document.querySelectorAll('.tab').forEach(function (t) {
      t.classList.toggle('active', t.dataset.tab === name);
    });
    document.querySelectorAll('.tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.id === 'tab-' + name);
    });
  }

  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { switchTab(t.dataset.tab); });
  });

  /* -------------------------------------------------------------- */
  /*  Menu déroulant maison (remplace le <select> natif, peu fiable  */
  /*  dans les petits panneaux CEP). Conserve le <select> pour la    */
  /*  valeur ; l'UI est rendue dans le panneau et positionnée en     */
  /*  fixed (aucun popup système, aucun clipping).                   */
  /* -------------------------------------------------------------- */

  var csControls = {};

  function enhanceSelect(select) {
    var wrap = document.createElement('span');
    wrap.className = 'cs-wrap';
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add('cs-hidden');

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'cs-button';
    wrap.appendChild(button);

    var list = null;

    function currentText() {
      var o = select.options[select.selectedIndex];
      return o ? o.textContent : '';
    }
    function updateButton() { button.textContent = currentText(); }
    updateButton();

    function positionList() {
      if (!list) return;
      var r = button.getBoundingClientRect();
      var listH = Math.min(list.scrollHeight, 240);
      var spaceBelow = window.innerHeight - r.bottom;
      list.style.left = Math.round(r.left) + 'px';
      list.style.width = Math.round(r.width) + 'px';
      if (spaceBelow < listH && r.top > spaceBelow) {
        list.style.top = Math.max(4, Math.round(r.top - listH)) + 'px'; // ouvre vers le haut
      } else {
        list.style.top = Math.round(r.bottom) + 'px';
      }
    }

    // Vrai si le point (x,y) est dans le rectangle de l'élément.
    function pointIn(elm, x, y) {
      if (!elm) return false;
      var r = elm.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }

    // Ferme seulement si le clic est HORS de la liste ET hors du bouton
    // (par coordonnées → un clic sur la barre de défilement reste « dedans »).
    function onDocDown(e) {
      if (pointIn(list, e.clientX, e.clientY) || pointIn(button, e.clientX, e.clientY)) return;
      closeList();
    }

    function closeList() {
      if (list && list.parentNode) list.parentNode.removeChild(list);
      list = null;
      button.classList.remove('open');
      document.removeEventListener('mousedown', onDocDown, true);
      window.removeEventListener('scroll', positionList, true);
      window.removeEventListener('resize', positionList, true);
    }

    function openList() {
      list = document.createElement('div');
      list.className = 'cs-list';
      for (var i = 0; i < select.options.length; i++) {
        (function (opt) {
          var row = document.createElement('div');
          row.className = 'cs-option' + (opt.selected ? ' selected' : '');
          row.textContent = opt.textContent;
          // mousedown (pas click) pour agir avant que le focus ne bouge
          row.addEventListener('mousedown', function (e) {
            e.preventDefault();
            if (select.value !== opt.value) {
              select.value = opt.value;
              select.dispatchEvent(new Event('change', { bubbles: true }));
            }
            updateButton();
            closeList();
          });
          list.appendChild(row);
        })(select.options[i]);
      }
      document.body.appendChild(list);
      positionList();
      button.classList.add('open');
      var sel = list.querySelector('.cs-option.selected');
      if (sel) sel.scrollIntoView({ block: 'nearest' });

      document.addEventListener('mousedown', onDocDown, true);
      // au scroll (panneau OU liste) on repositionne, on ne ferme pas
      window.addEventListener('scroll', positionList, true);
      window.addEventListener('resize', positionList, true);
    }

    // Bascule sur mousedown : ouvre si fermé, ferme si ouvert (robuste).
    button.addEventListener('mousedown', function (e) {
      e.preventDefault();
      if (list) closeList(); else openList();
    });
    select.addEventListener('change', updateButton);

    return { update: updateButton };
  }

  // Applique les menus maison à tous les <select> (indépendant de CEP).
  ['tts-voice', 'tts-model', 'tts-track', 'tts-mode',
   'tts-filter-gender', 'tts-filter-age', 'tts-filter-lang',
   'stt-language', 'srt-lines', 'settings-dest-mode'].forEach(function (id) {
    var sel = $(id);
    if (sel) csControls[id] = enhanceSelect(sel);
  });

  /* -------------------------------------------------------------- */
  /*  Environnement CEP + Node                                       */
  /* -------------------------------------------------------------- */

  var csInterface, extPath, path, el;
  try {
    csInterface = new CSInterface();
    extPath = csInterface.getSystemPath(SystemPath.EXTENSION);

    // --mixed-context expose require directement ; cep_node est le fallback sûr.
    var nodeRequire = (typeof cep_node !== 'undefined' && cep_node.require) ? cep_node.require
                    : (typeof require !== 'undefined') ? require
                    : null;
    if (!nodeRequire) throw new Error('Node désactivé');

    path = nodeRequire('path');
    el = nodeRequire(path.join(extPath, 'lib', 'elevenlabs.js'));
  } catch (e) {
    statusEl.textContent = 'Environnement CEP/Node indisponible. Ouvrez ce panneau dans ' +
      'Premiere Pro (Fenêtre → Extensions) et vérifiez PlayerDebugMode + le manifeste (--enable-nodejs).';
    statusEl.className = 'status error';
    return;
  }

  /* -------------------------------------------------------------- */
  /*  Config locale (clé API) — dossier user data de l'extension     */
  /* -------------------------------------------------------------- */

  var userDataDir = path.join(
    csInterface.getSystemPath(SystemPath.USER_DATA),
    'com.labreche.elevenlabs'
  );
  var configPath = path.join(userDataDir, 'config.json');
  var outputDir = path.join(userDataDir, 'output');

  var config = el.loadConfig(configPath);

  function setStatus(message, kind) {
    statusEl.textContent = message;
    statusEl.className = 'status' + (kind ? ' ' + kind : '');
  }

  function setBusy(busy, message) {
    progressEl.classList.toggle('hidden', !busy);
    ['tts-generate', 'stt-transcribe', 'stt-transcribe-sequence', 'settings-save',
     'tts-refresh-voices', 'stt-pick-file', 'stt-use-selection',
     'iso-run', 'iso-pick-file', 'iso-use-selection'].forEach(function (id) {
      var b = $(id);
      if (b) b.disabled = busy ||
        (id === 'stt-transcribe' && !sttFilePath) ||
        (id === 'iso-run' && !isoFilePath);
    });
    if (message) setStatus(message);
  }

  function timestamp() {
    var d = new Date();
    function p(n) { return (n < 10 ? '0' : '') + n; }
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' +
           p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  /** evalScript promisifié ; le .jsx renvoie toujours du JSON {ok:...}. */
  function callHost(fnCall) {
    return new Promise(function (resolve, reject) {
      csInterface.evalScript(fnCall, function (result) {
        if (result === 'EvalScript error.' || !result) {
          return reject(new Error('Erreur ExtendScript. La séquence/le projet est-il ouvert ?'));
        }
        var parsed;
        try { parsed = JSON.parse(result); }
        catch (e) { return reject(new Error('Réponse Premiere illisible : ' + result)); }
        if (!parsed.ok) return reject(new Error(parsed.error || 'Erreur Premiere inconnue.'));
        resolve(parsed);
      });
    });
  }

  /** Encode une chaîne pour l'injecter en argument ExtendScript. */
  function jsxStr(s) { return JSON.stringify(String(s)); }

  function requireApiKey() {
    if (!config.apiKey) {
      setStatus('Aucune clé API. Renseignez-la dans l\'onglet Réglages.', 'error');
      switchTab('settings');
      return null;
    }
    return config.apiKey;
  }

  /**
   * Résout le dossier de destination des fichiers générés selon le réglage :
   *  - 'custom'  : dossier choisi par l'utilisateur ;
   *  - 'project' : sous-dossier "ElevenLabs" à côté du projet Premiere,
   *                avec repli sur le dossier user-data si le projet n'est pas enregistré.
   * cb(dir)
   */
  function resolveWorkDir(cb) {
    if (config.destMode === 'custom' && config.customDir) {
      return cb(config.customDir);
    }
    callHost('ELPP_getProjectDir()').then(function (res) {
      cb(path.join(res.dir, 'ElevenLabs'));
    }).catch(function () {
      cb(outputDir); // projet non enregistré : repli sur le dossier user-data
    });
  }

  /* -------------------------------------------------------------- */
  /*  Sliders TTS : affichage de la valeur                           */
  /* -------------------------------------------------------------- */

  [['tts-stability', 'tts-stability-val'],
   ['tts-similarity', 'tts-similarity-val'],
   ['tts-style', 'tts-style-val']].forEach(function (pair) {
    var input = $(pair[0]), label = $(pair[1]);
    input.addEventListener('input', function () {
      label.textContent = parseFloat(input.value).toFixed(2);
    });
  });

  $('tts-insert').addEventListener('change', function () {
    $('tts-insert-options').style.display = this.checked ? 'flex' : 'none';
  });

  /* -------------------------------------------------------------- */
  /*  Chargement des voix                                            */
  /* -------------------------------------------------------------- */

  var voicePreviews = {}; // voice_id -> URL d'extrait
  var allVoices = [];     // toutes les voix chargées (avant filtrage)

  var GENDER_LABELS = { male: 'Homme', female: 'Femme', neutral: 'Neutre' };
  var AGE_LABELS = { young: 'Jeune', middle_aged: 'Âge moyen', old: 'Âgé' };
  var LANG_LABELS = {
    en: 'Anglais', fr: 'Français', es: 'Espagnol', de: 'Allemand', it: 'Italien',
    pt: 'Portugais', pl: 'Polonais', nl: 'Néerlandais', sv: 'Suédois', da: 'Danois',
    no: 'Norvégien', fi: 'Finnois', ro: 'Roumain', el: 'Grec', tr: 'Turc',
    ru: 'Russe', uk: 'Ukrainien', ar: 'Arabe', hi: 'Hindi', id: 'Indonésien',
    ms: 'Malais', vi: 'Vietnamien', th: 'Thaï', ja: 'Japonais', ko: 'Coréen',
    zh: 'Chinois', cs: 'Tchèque', sk: 'Slovaque', bg: 'Bulgare', hr: 'Croate',
    tl: 'Tagalog', hu: 'Hongrois', ta: 'Tamoul'
  };

  /** Remplit un <select> de filtre avec les valeurs réellement présentes dans les voix. */
  function fillFilterOptions(selectEl, values, labelMap, allLabel) {
    var current = selectEl.value;
    selectEl.innerHTML = '';
    var optAll = document.createElement('option');
    optAll.value = '';
    optAll.textContent = allLabel;
    selectEl.appendChild(optAll);
    values.sort().forEach(function (v) {
      var opt = document.createElement('option');
      opt.value = v;
      opt.textContent = (labelMap[v] || (v.charAt(0).toUpperCase() + v.slice(1)));
      selectEl.appendChild(opt);
    });
    if (values.indexOf(current) !== -1) selectEl.value = current;
  }

  /** Reconstruit les 3 menus de filtre à partir des voix chargées. */
  function buildVoiceFilters() {
    var genders = {}, ages = {}, langs = {};
    allVoices.forEach(function (v) {
      if (v.gender) genders[v.gender] = true;
      if (v.age) ages[v.age] = true;
      (v.languages || []).forEach(function (l) { langs[l] = true; });
    });
    fillFilterOptions($('tts-filter-gender'), Object.keys(genders), GENDER_LABELS, 'Tous');
    fillFilterOptions($('tts-filter-age'), Object.keys(ages), AGE_LABELS, 'Tous');
    fillFilterOptions($('tts-filter-lang'), Object.keys(langs), LANG_LABELS, 'Toutes');
    ['tts-filter-gender', 'tts-filter-age', 'tts-filter-lang'].forEach(function (id) {
      if (csControls[id]) csControls[id].update();
    });
  }

  /** Applique les filtres actifs et repeuple le menu Voix. */
  function applyVoiceFilters() {
    var gender = $('tts-filter-gender').value;
    var age = $('tts-filter-age').value;
    var lang = $('tts-filter-lang').value;

    var filtered = allVoices.filter(function (v) {
      if (gender && v.gender !== gender) return false;
      if (age && v.age !== age) return false;
      if (lang && (v.languages || []).indexOf(lang) === -1) return false;
      return true;
    });

    var select = $('tts-voice');
    var previousValue = select.value;
    select.innerHTML = '';
    voicePreviews = {};

    if (!filtered.length) {
      var optNone = document.createElement('option');
      optNone.value = '';
      optNone.textContent = 'Aucune voix ne correspond à ces filtres';
      select.appendChild(optNone);
    } else {
      filtered.forEach(function (v) {
        var opt = document.createElement('option');
        opt.value = v.voice_id;
        opt.textContent = v.name + (v.category === 'cloned' ? ' (clonée)' : '');
        select.appendChild(opt);
        voicePreviews[v.voice_id] = v.preview_url;
      });
      var keep = filtered.some(function (v) { return v.voice_id === previousValue; });
      if (keep) select.value = previousValue;
      else if (config.lastVoiceId && filtered.some(function (v) { return v.voice_id === config.lastVoiceId; })) {
        select.value = config.lastVoiceId;
      }
    }

    if (csControls['tts-voice']) csControls['tts-voice'].update();
    $('tts-voice-count').textContent = filtered.length ? '(' + filtered.length + ')' : '';
  }

  ['tts-filter-gender', 'tts-filter-age', 'tts-filter-lang'].forEach(function (id) {
    $(id).addEventListener('change', applyVoiceFilters);
  });

  function loadVoices() {
    var key = config.apiKey;
    if (!key) return;
    setBusy(true, 'Chargement des voix…');
    el.getVoices(key, function (err, voices) {
      setBusy(false);
      if (err) return setStatus(err.message, 'error');
      allVoices = voices;
      buildVoiceFilters();
      applyVoiceFilters();
      setStatus(voices.length + ' voix chargées.', 'ok');
    });
  }

  $('tts-refresh-voices').addEventListener('click', loadVoices);

  /* ---- Aperçu audio de la voix sélectionnée (comme sur ElevenLabs) ---- */

  var previewAudio = null;

  function stopPreview() {
    if (previewAudio) {
      try { previewAudio.pause(); } catch (e) {}
      previewAudio = null;
    }
    $('tts-preview').textContent = '▶';
  }

  $('tts-preview').addEventListener('click', function () {
    if (previewAudio && !previewAudio.paused) {
      stopPreview();
      setStatus('Aperçu arrêté.');
      return;
    }
    var voiceId = $('tts-voice').value;
    if (!voiceId) return setStatus('Choisissez d\'abord une voix.', 'error');
    var url = voicePreviews[voiceId];
    if (!url) return setStatus('Aucun extrait disponible pour cette voix.', 'error');

    $('tts-preview').textContent = '…';
    setStatus('Chargement de l\'extrait…');
    el.fetchUrl(url, function (err, buf) {
      if (err) { stopPreview(); return setStatus('Extrait indisponible : ' + err.message, 'error'); }
      previewAudio = new Audio('data:audio/mpeg;base64,' + buf.toString('base64'));
      $('tts-preview').textContent = '⏸';
      setStatus('Lecture de l\'extrait…');
      previewAudio.onended = function () { stopPreview(); setStatus('Aperçu terminé.'); };
      previewAudio.onerror = function () { stopPreview(); setStatus('Lecture de l\'extrait impossible.', 'error'); };
      previewAudio.play().catch(function (e) { stopPreview(); setStatus('Lecture impossible : ' + e.message, 'error'); });
    });
  });

  // Changer de voix stoppe l'aperçu en cours.
  $('tts-voice').addEventListener('change', stopPreview);

  /* -------------------------------------------------------------- */
  /*  Fonctionnalité 1 — Voix off (TTS)                              */
  /* -------------------------------------------------------------- */

  $('tts-generate').addEventListener('click', function () {
    var key = requireApiKey();
    if (!key) return;

    var text = $('tts-text').value.trim();
    if (!text) return setStatus('Écrivez d\'abord le texte de la voix off.', 'error');

    var voiceId = $('tts-voice').value;
    if (!voiceId) return setStatus('Choisissez une voix (bouton ⟳ pour recharger la liste).', 'error');

    config.lastVoiceId = voiceId;
    el.saveConfig(configPath, config);

    setBusy(true, 'Génération de la voix off…');
    resolveWorkDir(function (workDir) {
      var mp3Path = path.join(workDir, 'voixoff-' + timestamp() + '.mp3');

      el.textToSpeech({
        apiKey: key,
        voiceId: voiceId,
        text: text,
        modelId: $('tts-model').value,
        stability: parseFloat($('tts-stability').value),
        similarityBoost: parseFloat($('tts-similarity').value),
        style: parseFloat($('tts-style').value),
        outputPath: mp3Path
      }, function (err, result) {
        if (err) { setBusy(false); return setStatus(err.message, 'error'); }

        setStatus('Audio généré (' + Math.round(result.bytes / 1024) + ' Ko). Import dans Premiere…');

        var insert = $('tts-insert').checked;
        var hostCall = insert
          ? 'ELPP_importAndInsert(' + jsxStr(mp3Path) + ',' + jsxStr($('tts-track').value) +
            ',' + jsxStr($('tts-mode').value) + ')'
          : 'ELPP_importFile(' + jsxStr(mp3Path) + ')';

        callHost(hostCall).then(function (res) {
          setBusy(false);
          if (insert) {
            setStatus('Voix off posée sur A' + (res.track + 1) + ' à la tête de lecture. ✓', 'ok');
          } else {
            setStatus('Voix off importée dans le projet. ✓', 'ok');
          }
        }).catch(function (e) {
          setBusy(false);
          setStatus('MP3 généré (' + mp3Path + ') mais : ' + e.message, 'error');
        });
      });
    });
  });

  /* -------------------------------------------------------------- */
  /*  Fonctionnalité 2 — Sous-titres (STT)                           */
  /* -------------------------------------------------------------- */

  var sttFilePath = null;

  /** Lit les réglages de sous-titres depuis l'UI (et les persiste). */
  function srtSettings() {
    var s = {
      maxCharsPerLine: $('srt-chars').value,
      maxLines: $('srt-lines').value,
      maxWordsPerCue: $('srt-words').value,
      minCueSeconds: $('srt-mindur').value
    };
    config.srt = s;
    el.saveConfig(configPath, config);
    return s;
  }

  /** Transcrit audioPath → écrit srtPath → importe dans Premiere. Gère busy/erreurs. */
  function transcribeAndImport(audioPath, srtPath, alignedNote) {
    var s = srtSettings();
    el.transcribeToSrt({
      apiKey: config.apiKey,
      filePath: audioPath,
      modelId: 'scribe_v2',
      languageCode: $('stt-language').value,
      diarize: $('stt-diarize').checked,
      srtPath: srtPath,
      maxCharsPerLine: s.maxCharsPerLine,
      maxLines: s.maxLines,
      maxWordsPerCue: s.maxWordsPerCue,
      minCueSeconds: s.minCueSeconds
    }, function (err, result) {
      if (err) { setBusy(false); return setStatus(err.message, 'error'); }

      setStatus(result.cueCount + ' sous-titres générés. Import dans Premiere…');
      callHost('ELPP_importFile(' + jsxStr(srtPath) + ')').then(function () {
        setBusy(false);
        setStatus(result.cueCount + ' sous-titres importés' + (alignedNote || '') +
                  '. Glissez le .srt du chutier sur la timeline pour créer la piste de légendes. ✓', 'ok');
      }).catch(function (e) {
        setBusy(false);
        setStatus('SRT généré (' + srtPath + ') mais : ' + e.message, 'error');
      });
    });
  }

  function setSttFile(filePath, label) {
    sttFilePath = filePath;
    var labelEl = $('stt-file-label');
    labelEl.textContent = label || filePath || 'Aucun média choisi';
    labelEl.classList.toggle('has-file', !!filePath);
    $('stt-transcribe').disabled = !filePath;
  }

  $('stt-pick-file').addEventListener('click', function () {
    var result = window.cep.fs.showOpenDialogEx(
      false, false, 'Choisir un média à transcrire', null,
      ['mp4', 'mov', 'mxf', 'avi', 'wav', 'mp3', 'aif', 'aiff', 'm4a', 'flac']
    );
    if (result.err === 0 && result.data && result.data.length > 0) {
      setSttFile(result.data[0]);
      setStatus('Média prêt à transcrire.');
    }
  });

  $('stt-use-selection').addEventListener('click', function () {
    callHost('ELPP_getSelectedMediaPath()').then(function (res) {
      var origin = (res.source === 'timeline') ? 'timeline' : 'panneau Projet';
      setSttFile(res.path, res.name + '  —  ' + res.path);
      setStatus('Média (' + origin + ') prêt à transcrire.');
    }).catch(function (e) {
      setStatus(e.message, 'error');
    });
  });

  $('stt-transcribe').addEventListener('click', function () {
    var key = requireApiKey();
    if (!key || !sttFilePath) return;

    var base = path.basename(sttFilePath).replace(/\.[^.]+$/, '');

    setBusy(true, 'Transcription en cours (Scribe)… Cela peut prendre plusieurs minutes.');
    resolveWorkDir(function (workDir) {
      var srtPath = path.join(workDir, base + '-' + timestamp() + '.srt');
      transcribeAndImport(sttFilePath, srtPath, '');
    });
  });

  /* ---- Transcription du montage complet (audio de la séquence) ---- */

  $('stt-transcribe-sequence').addEventListener('click', function () {
    var key = requireApiKey();
    if (!key) return;

    setBusy(true, 'Export de l\'audio de la séquence…');
    resolveWorkDir(function (workDir) {
      var ts = timestamp();
      var audioPath = path.join(workDir, 'sequence-audio-' + ts + '.wav');
      var srtPath = path.join(workDir, 'sequence-' + ts + '.srt');

      callHost('ELPP_exportSequenceAudio(' + jsxStr(audioPath) + ',' +
               jsxStr(config.audioPresetPath || '') + ')').then(function () {
        setStatus('Audio de la séquence exporté. Transcription (Scribe)… ' +
                  'Cela peut prendre plusieurs minutes.');
        transcribeAndImport(audioPath, srtPath, ', calés sur la séquence');
      }).catch(function (e) {
        setBusy(false);
        setStatus(e.message, 'error');
      });
    });
  });

  /* -------------------------------------------------------------- */
  /*  Onglet Audio — isolation / nettoyage de la voix                */
  /* -------------------------------------------------------------- */

  var isoFilePath = null;

  function setIsoFile(filePath, label) {
    isoFilePath = filePath;
    var labelEl = $('iso-file-label');
    labelEl.textContent = label || filePath || 'Aucun média choisi';
    labelEl.classList.toggle('has-file', !!filePath);
    $('iso-run').disabled = !filePath;
  }

  $('iso-pick-file').addEventListener('click', function () {
    var result = window.cep.fs.showOpenDialogEx(
      false, false, 'Choisir un média à nettoyer', null,
      ['mp4', 'mov', 'mxf', 'avi', 'wav', 'mp3', 'aif', 'aiff', 'm4a', 'flac']
    );
    if (result.err === 0 && result.data && result.data.length > 0) {
      setIsoFile(result.data[0]);
      setStatus('Média prêt à nettoyer.');
    }
  });

  $('iso-use-selection').addEventListener('click', function () {
    callHost('ELPP_getSelectedMediaPath()').then(function (res) {
      var origin = (res.source === 'timeline') ? 'timeline' : 'panneau Projet';
      setIsoFile(res.path, res.name + '  —  ' + res.path);
      setStatus('Média (' + origin + ') prêt à nettoyer.');
    }).catch(function (e) {
      setStatus(e.message, 'error');
    });
  });

  $('iso-run').addEventListener('click', function () {
    var key = requireApiKey();
    if (!key || !isoFilePath) return;

    var base = path.basename(isoFilePath).replace(/\.[^.]+$/, '');

    setBusy(true, 'Nettoyage de la voix (Voice Isolator)… Cela peut prendre un moment.');
    resolveWorkDir(function (workDir) {
      var outPath = path.join(workDir, base + '-clean-' + timestamp() + '.mp3');
      el.isolateAudio({
        apiKey: key,
        filePath: isoFilePath,
        outputPath: outPath
      }, function (err, result) {
        if (err) { setBusy(false); return setStatus(err.message, 'error'); }
        setStatus('Voix nettoyée (' + Math.round(result.bytes / 1024) + ' Ko). Import dans Premiere…');
        callHost('ELPP_importFile(' + jsxStr(outPath) + ')').then(function () {
          setBusy(false);
          setStatus('Audio nettoyé importé dans le projet. ✓', 'ok');
        }).catch(function (e) {
          setBusy(false);
          setStatus('Audio nettoyé (' + outPath + ') mais : ' + e.message, 'error');
        });
      });
    });
  });

  /* -------------------------------------------------------------- */
  /*  Onglet Réglages                                                */
  /* -------------------------------------------------------------- */

  $('settings-toggle-key').addEventListener('click', function () {
    var input = $('settings-key');
    input.type = (input.type === 'password') ? 'text' : 'password';
  });

  $('settings-save').addEventListener('click', function () {
    var key = $('settings-key').value.trim();
    if (!key) return setStatus('Collez votre clé API ElevenLabs.', 'error');

    setBusy(true, 'Vérification de la clé…');
    el.getVoices(key, function (err, voices) {
      setBusy(false);
      if (err) return setStatus(err.message, 'error');
      config.apiKey = key;
      el.saveConfig(configPath, config);
      setStatus('Clé valide, enregistrée. ' + voices.length + ' voix disponibles. ✓', 'ok');
      loadVoices();
    });
  });

  /* ---- Destination des fichiers générés ---- */

  function refreshDestUI() {
    var mode = config.destMode || 'project';
    $('settings-dest-mode').value = mode;
    if (csControls['settings-dest-mode']) csControls['settings-dest-mode'].update();
    $('settings-custom-dest').style.display = (mode === 'custom') ? 'flex' : 'none';

    var customLabel = $('settings-custom-path');
    customLabel.textContent = config.customDir || 'Aucun dossier choisi';
    customLabel.classList.toggle('has-file', !!config.customDir);

    if (mode === 'custom' && config.customDir) {
      $('settings-paths').textContent = 'Fichiers générés dans : ' + config.customDir;
    } else if (mode === 'custom') {
      $('settings-paths').textContent =
        'Choisissez un dossier ci-dessus. En attendant, repli sur : ' + outputDir;
    } else {
      $('settings-paths').textContent =
        'Fichiers générés dans un sous-dossier « ElevenLabs » à côté du projet Premiere ' +
        'enregistré. Projet non enregistré : repli sur ' + outputDir;
    }
  }

  $('settings-dest-mode').addEventListener('change', function () {
    config.destMode = this.value;
    el.saveConfig(configPath, config);
    refreshDestUI();
  });

  $('settings-pick-dir').addEventListener('click', function () {
    var result = window.cep.fs.showOpenDialog(
      false, true, 'Choisir le dossier de destination', config.customDir || ''
    );
    if (result.err === 0 && result.data && result.data.length > 0) {
      config.customDir = result.data[0];
      el.saveConfig(configPath, config);
      refreshDestUI();
      setStatus('Dossier de destination enregistré.', 'ok');
    }
  });

  refreshDestUI();

  /* ---- Preset d'export audio (pour la transcription de séquence) ---- */

  function refreshPresetUI() {
    var lbl = $('settings-preset-path');
    lbl.textContent = config.audioPresetPath || 'Détection automatique';
    lbl.classList.toggle('has-file', !!config.audioPresetPath);
  }

  $('settings-pick-preset').addEventListener('click', function () {
    var result = window.cep.fs.showOpenDialog(
      false, false, 'Choisir un preset d\'export audio (.epr)', '', ['epr']
    );
    if (result.err === 0 && result.data && result.data.length > 0) {
      config.audioPresetPath = result.data[0];
      el.saveConfig(configPath, config);
      refreshPresetUI();
      setStatus('Preset d\'export audio enregistré.', 'ok');
    }
  });

  $('settings-reset-preset').addEventListener('click', function () {
    delete config.audioPresetPath;
    el.saveConfig(configPath, config);
    refreshPresetUI();
    setStatus('Preset : retour à la détection automatique.', 'ok');
  });

  refreshPresetUI();

  /* ---- Mises à jour du plugin (dépôt GitHub public) ---- */

  var localVersion = el.readLocalVersion(extPath);
  $('app-version').textContent = 'v' + localVersion;
  $('update-current').textContent = 'Version installée : ' + localVersion;

  // Dépôt : réglage utilisateur, sinon valeur livrée dans update.json
  var bundledRepo = '';
  try { bundledRepo = (el.loadConfig(path.join(extPath, 'update.json')).repo) || ''; } catch (e) {}
  var updateRepo = config.updateRepo || bundledRepo;
  var updateBranch = 'main';
  $('update-repo').value = updateRepo;

  function updateBaseUrl() {
    var repo = ($('update-repo').value || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\/+$/, '');
    if (!repo) return null;
    return 'https://raw.githubusercontent.com/' + repo + '/' + updateBranch;
  }

  $('update-repo').addEventListener('change', function () {
    config.updateRepo = ($('update-repo').value || '').trim();
    el.saveConfig(configPath, config);
  });

  $('update-check').addEventListener('click', function () {
    var base = updateBaseUrl();
    if (!base) {
      switchTab('settings');
      return setStatus('Renseignez d\'abord le dépôt GitHub (section « Source des mises à jour »).', 'error');
    }
    config.updateRepo = ($('update-repo').value || '').trim();
    el.saveConfig(configPath, config);

    setBusy(true, 'Recherche de mises à jour…');
    el.checkUpdate(base, localVersion, function (err, info) {
      if (err) { setBusy(false); return setStatus(err.message, 'error'); }
      if (!info.hasUpdate) {
        setBusy(false);
        return setStatus('Vous êtes à jour (v' + info.localVersion + ').', 'ok');
      }
      setBusy(false);
      var msg = 'Nouvelle version disponible : v' + info.remoteVersion +
                ' (installée : v' + info.localVersion + ').' +
                (info.notes ? '\n\n' + info.notes : '') +
                '\n\nInstaller maintenant ?';
      if (!window.confirm(msg)) { setStatus('Mise à jour annulée.'); return; }

      setBusy(true, 'Téléchargement et installation de la v' + info.remoteVersion + '…');
      el.applyUpdate(info.contentBase, extPath, info.files, info.remoteVersion, function (err2, res) {
        setBusy(false);
        if (err2) return setStatus(err2.message, 'error');
        localVersion = res.version;
        $('app-version').textContent = 'v' + res.version;
        $('update-current').textContent = 'Version installée : ' + res.version;
        setStatus('Mis à jour en v' + res.version + ' (' + res.count + ' fichiers). ' +
                  'Fermez et rouvrez le panneau (ou redémarrez Premiere) pour appliquer. ✓', 'ok');
      });
    });
  });

  /* ---- Réglages de sous-titres : restauration + persistance ---- */

  if (config.srt) {
    if (config.srt.maxCharsPerLine) $('srt-chars').value = config.srt.maxCharsPerLine;
    if (config.srt.maxLines) $('srt-lines').value = config.srt.maxLines;
    if (config.srt.maxWordsPerCue !== undefined) $('srt-words').value = config.srt.maxWordsPerCue;
    if (config.srt.minCueSeconds) $('srt-mindur').value = config.srt.minCueSeconds;
    if (csControls['srt-lines']) csControls['srt-lines'].update();
  }
  ['srt-chars', 'srt-lines', 'srt-words', 'srt-mindur'].forEach(function (id) {
    $(id).addEventListener('change', srtSettings);
  });

  /* -------------------------------------------------------------- */
  /*  Init                                                           */
  /* -------------------------------------------------------------- */

  el.ensureDir(outputDir);

  if (config.apiKey) {
    $('settings-key').value = config.apiKey;
    loadVoices();
  } else {
    setStatus('Bienvenue ! Renseignez votre clé API dans l\'onglet Réglages.');
    switchTab('settings');
  }
})();
