/**
 * lib/elevenlabs.js — module Node pur (aucune dépendance npm).
 * Chargé depuis le panneau CEP via cep_node.require().
 *
 * - TTS  : POST /v1/text-to-speech/{voice_id}  → écrit un MP3 sur disque
 * - STT  : POST /v1/speech-to-text (multipart construit à la main)
 * - SRT  : conversion words[] (timestamps mot) → fichier .srt
 */

'use strict';

var https = require('https');
var fs = require('fs');
var path = require('path');

var API_HOST = 'api.elevenlabs.io';
var API_BASE = '/v1';

/* ------------------------------------------------------------------ */
/*  Erreurs lisibles                                                   */
/* ------------------------------------------------------------------ */

function apiError(statusCode, body) {
  var msg;
  switch (statusCode) {
    case 401:
      msg = 'Clé API invalide ou expirée (401). Vérifiez la clé dans l\'onglet Réglages.';
      break;
    case 429:
      msg = 'Limite de requêtes atteinte (429). Attendez quelques instants puis réessayez.';
      break;
    case 400:
      msg = 'Requête refusée par ElevenLabs (400).';
      break;
    case 422:
      msg = 'Paramètres invalides (422).';
      break;
    default:
      msg = 'Erreur ElevenLabs (HTTP ' + statusCode + ').';
  }
  // Tente d'extraire le détail renvoyé par l'API
  try {
    var parsed = JSON.parse(body.toString('utf8'));
    var detail = parsed.detail;
    if (detail) {
      if (typeof detail === 'string') msg += ' Détail : ' + detail;
      else if (detail.message) msg += ' Détail : ' + detail.message;
      else msg += ' Détail : ' + JSON.stringify(detail);
    }
  } catch (e) { /* corps non JSON : on garde le message générique */ }

  var err = new Error(msg);
  err.statusCode = statusCode;
  return err;
}

/* ------------------------------------------------------------------ */
/*  Requête HTTPS générique                                            */
/* ------------------------------------------------------------------ */

/**
 * @param {object} opts    { method, path, headers, timeoutMs }
 * @param {Buffer|null} body
 * @param {function} cb    (err, buffer)
 */
function request(opts, body, cb) {
  var reqOptions = {
    hostname: API_HOST,
    port: 443,
    path: opts.path,
    method: opts.method,
    headers: opts.headers || {}
  };

  var req = https.request(reqOptions, function (res) {
    var chunks = [];
    res.on('data', function (c) { chunks.push(c); });
    res.on('end', function () {
      var buf = Buffer.concat(chunks);
      if (res.statusCode >= 200 && res.statusCode < 300) {
        cb(null, buf);
      } else {
        cb(apiError(res.statusCode, buf));
      }
    });
  });

  req.setTimeout(opts.timeoutMs || 120000, function () {
    req.destroy(new Error('Délai dépassé : ElevenLabs n\'a pas répondu à temps.'));
  });
  req.on('error', function (e) {
    cb(new Error('Erreur réseau : ' + e.message + '. Vérifiez votre connexion internet.'));
  });

  if (body) req.write(body);
  req.end();
}

function getJson(apiKey, endpoint, cb) {
  request({
    method: 'GET',
    path: API_BASE + endpoint,
    headers: { 'xi-api-key': apiKey, 'Accept': 'application/json' }
  }, null, function (err, buf) {
    if (err) return cb(err);
    try { cb(null, JSON.parse(buf.toString('utf8'))); }
    catch (e) { cb(new Error('Réponse ElevenLabs illisible : ' + e.message)); }
  });
}

/* ------------------------------------------------------------------ */
/*  Voix & modèles                                                     */
/* ------------------------------------------------------------------ */

/** Liste des voix : cb(err, [{voice_id, name, category, preview_url}]) */
function getVoices(apiKey, cb) {
  getJson(apiKey, '/voices', function (err, data) {
    if (err) return cb(err);
    var voices = (data.voices || []).map(function (v) {
      var labels = v.labels || {};
      // Langues : celles des labels + celles vérifiées (voix multilingues), dédupliquées.
      var langs = {};
      if (labels.language) langs[String(labels.language).toLowerCase()] = true;
      (v.verified_languages || []).forEach(function (vl) {
        if (vl && vl.language) langs[String(vl.language).toLowerCase()] = true;
      });
      return {
        voice_id: v.voice_id,
        name: v.name,
        category: v.category || '',
        preview_url: v.preview_url || '',
        gender: (labels.gender || '').toLowerCase(),
        age: (labels.age || '').toLowerCase(),
        accent: (labels.accent || '').toLowerCase(),
        languages: Object.keys(langs)
      };
    });
    cb(null, voices);
  });
}

/**
 * Télécharge une URL (http/https) et renvoie son contenu en mémoire.
 * Utilisé pour l'extrait d'écoute d'une voix. Suit les redirections.
 * cb(err, Buffer)
 */
function fetchUrl(url, cb, _redirects) {
  _redirects = _redirects || 0;
  if (_redirects > 5) return cb(new Error('Trop de redirections.'));
  var mod = (url.indexOf('http:') === 0) ? require('http') : https;
  var req = mod.get(url, function (res) {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.resume();
      return fetchUrl(res.headers.location, cb, _redirects + 1);
    }
    if (res.statusCode !== 200) {
      res.resume();
      return cb(new Error('Extrait indisponible (HTTP ' + res.statusCode + ').'));
    }
    var chunks = [];
    res.on('data', function (c) { chunks.push(c); });
    res.on('end', function () { cb(null, Buffer.concat(chunks)); });
  });
  req.on('error', function (e) { cb(new Error('Réseau : ' + e.message)); });
  req.setTimeout(30000, function () { req.destroy(new Error('Délai dépassé.')); });
}

/** Liste des modèles TTS : cb(err, [{model_id, name}]) */
function getModels(apiKey, cb) {
  getJson(apiKey, '/models', function (err, data) {
    if (err) return cb(err);
    var models = (Array.isArray(data) ? data : []).filter(function (m) {
      return m.can_do_text_to_speech !== false;
    }).map(function (m) {
      return { model_id: m.model_id, name: m.name || m.model_id };
    });
    cb(null, models);
  });
}

/* ------------------------------------------------------------------ */
/*  Text-to-Speech                                                     */
/* ------------------------------------------------------------------ */

/**
 * Génère une voix off et l'écrit sur disque.
 * @param {object} opts {
 *   apiKey, voiceId, text, modelId,
 *   stability, similarityBoost, style,   // 0..1
 *   outputPath                            // chemin du .mp3 à écrire
 * }
 * @param {function} cb (err, { filePath, bytes })
 */
function textToSpeech(opts, cb) {
  var payload = JSON.stringify({
    text: opts.text,
    model_id: opts.modelId || 'eleven_multilingual_v2',
    voice_settings: {
      stability: (typeof opts.stability === 'number') ? opts.stability : 0.5,
      similarity_boost: (typeof opts.similarityBoost === 'number') ? opts.similarityBoost : 0.75,
      style: (typeof opts.style === 'number') ? opts.style : 0.0,
      use_speaker_boost: true
    }
  });
  var body = Buffer.from(payload, 'utf8');

  request({
    method: 'POST',
    path: API_BASE + '/text-to-speech/' + encodeURIComponent(opts.voiceId),
    timeoutMs: 300000,
    headers: {
      'xi-api-key': opts.apiKey,
      'Content-Type': 'application/json',
      'Accept': 'audio/mpeg',
      'Content-Length': body.length
    }
  }, body, function (err, audioBuf) {
    if (err) return cb(err);
    if (!audioBuf || audioBuf.length === 0) {
      return cb(new Error('ElevenLabs a renvoyé un fichier audio vide.'));
    }
    try {
      ensureDir(path.dirname(opts.outputPath));
      fs.writeFileSync(opts.outputPath, audioBuf);
    } catch (e) {
      return cb(new Error('Impossible d\'écrire le MP3 : ' + e.message));
    }
    cb(null, { filePath: opts.outputPath, bytes: audioBuf.length });
  });
}

/* ------------------------------------------------------------------ */
/*  Speech-to-Text (multipart/form-data construit à la main)           */
/* ------------------------------------------------------------------ */

function buildMultipart(fields, fileField, filePath, fileBuf) {
  var boundary = '----ElevenLabsCEP' + Date.now().toString(36) +
                 Math.floor(Math.random() * 1e9).toString(36);
  var parts = [];

  Object.keys(fields).forEach(function (name) {
    var value = fields[name];
    if (value === undefined || value === null || value === '') return;
    parts.push(Buffer.from(
      '--' + boundary + '\r\n' +
      'Content-Disposition: form-data; name="' + name + '"\r\n\r\n' +
      String(value) + '\r\n', 'utf8'));
  });

  parts.push(Buffer.from(
    '--' + boundary + '\r\n' +
    'Content-Disposition: form-data; name="' + fileField + '"; filename="' +
    path.basename(filePath).replace(/"/g, '') + '"\r\n' +
    'Content-Type: application/octet-stream\r\n\r\n', 'utf8'));
  parts.push(fileBuf);
  parts.push(Buffer.from('\r\n--' + boundary + '--\r\n', 'utf8'));

  return { boundary: boundary, body: Buffer.concat(parts) };
}

/**
 * Transcrit un média (audio ou vidéo) avec Scribe.
 * @param {object} opts {
 *   apiKey, filePath,
 *   modelId        (défaut 'scribe_v2'),
 *   languageCode   (ex 'fr', optionnel),
 *   diarize        (bool, optionnel)
 * }
 * @param {function} cb (err, { text, words })
 */
function speechToText(opts, cb) {
  var fileBuf;
  try {
    fileBuf = fs.readFileSync(opts.filePath);
  } catch (e) {
    return cb(new Error('Impossible de lire le fichier : ' + opts.filePath));
  }
  if (fileBuf.length > 1024 * 1024 * 1024) {
    return cb(new Error('Fichier trop volumineux (max ~1 Go). Exportez d\'abord un audio plus léger.'));
  }

  var mp = buildMultipart({
    model_id: opts.modelId || 'scribe_v2',
    timestamps_granularity: 'word',
    language_code: opts.languageCode || '',
    diarize: opts.diarize ? 'true' : ''
  }, 'file', opts.filePath, fileBuf);

  request({
    method: 'POST',
    path: API_BASE + '/speech-to-text',
    timeoutMs: 600000, // les longs médias prennent du temps
    headers: {
      'xi-api-key': opts.apiKey,
      'Content-Type': 'multipart/form-data; boundary=' + mp.boundary,
      'Content-Length': mp.body.length,
      'Accept': 'application/json'
    }
  }, mp.body, function (err, buf) {
    if (err) return cb(err);
    var data;
    try { data = JSON.parse(buf.toString('utf8')); }
    catch (e) { return cb(new Error('Réponse de transcription illisible : ' + e.message)); }
    cb(null, { text: data.text || '', words: data.words || [] });
  });
}

/* ------------------------------------------------------------------ */
/*  Isolation / nettoyage de la voix (AI Voice Isolator)               */
/* ------------------------------------------------------------------ */

/**
 * Isole la voix d'un média (supprime le bruit de fond) et écrit un MP3.
 * @param {object} opts { apiKey, filePath, outputPath }
 * @param {function} cb (err, { filePath, bytes })
 */
function isolateAudio(opts, cb) {
  var fileBuf;
  try {
    fileBuf = fs.readFileSync(opts.filePath);
  } catch (e) {
    return cb(new Error('Impossible de lire le fichier : ' + opts.filePath));
  }
  if (fileBuf.length > 1024 * 1024 * 1024) {
    return cb(new Error('Fichier trop volumineux (max ~1 Go). Exportez d\'abord un audio plus léger.'));
  }

  var mp = buildMultipart({}, 'audio', opts.filePath, fileBuf);

  request({
    method: 'POST',
    path: API_BASE + '/audio-isolation',
    timeoutMs: 600000,
    headers: {
      'xi-api-key': opts.apiKey,
      'Content-Type': 'multipart/form-data; boundary=' + mp.boundary,
      'Content-Length': mp.body.length,
      'Accept': 'audio/mpeg'
    }
  }, mp.body, function (err, audioBuf) {
    if (err) return cb(err);
    if (!audioBuf || audioBuf.length === 0) {
      return cb(new Error('ElevenLabs a renvoyé un audio vide.'));
    }
    try {
      ensureDir(path.dirname(opts.outputPath));
      fs.writeFileSync(opts.outputPath, audioBuf);
    } catch (e) {
      return cb(new Error('Impossible d\'écrire l\'audio nettoyé : ' + e.message));
    }
    cb(null, { filePath: opts.outputPath, bytes: audioBuf.length });
  });
}

/* ------------------------------------------------------------------ */
/*  Génération SRT                                                     */
/* ------------------------------------------------------------------ */

/* Réglages de sous-titres (inspirés du paramétrage de Premiere Pro).
   Tous surchargeables via l'objet passé à wordsToSrt / transcribeToSrt. */
var SRT_DEFAULTS = {
  maxCharsPerLine: 42,  // caractères max par ligne
  maxLines: 2,          // lignes max par sous-titre (1 ou 2 typiquement)
  maxWordsPerCue: 0,    // mots max par sous-titre (0 = illimité)
  maxCueSeconds: 6,     // durée max d'un sous-titre
  minCueSeconds: 1,     // durée min d'un sous-titre
  gapBreak: 0.7         // silence (s) qui force une coupe
};

function resolveSrtOpts(o) {
  o = o || {};
  function pos(v, d) { v = parseFloat(v); return (isFinite(v) && v > 0) ? v : d; }
  function int0(v) { v = parseInt(v, 10); return (isFinite(v) && v > 0) ? v : 0; }
  return {
    maxCharsPerLine: Math.round(pos(o.maxCharsPerLine, SRT_DEFAULTS.maxCharsPerLine)),
    maxLines: Math.max(1, Math.round(pos(o.maxLines, SRT_DEFAULTS.maxLines))),
    maxWordsPerCue: int0(o.maxWordsPerCue),
    maxCueSeconds: pos(o.maxCueSeconds, SRT_DEFAULTS.maxCueSeconds),
    minCueSeconds: pos(o.minCueSeconds, SRT_DEFAULTS.minCueSeconds),
    gapBreak: pos(o.gapBreak, SRT_DEFAULTS.gapBreak)
  };
}

function pad(n, len) {
  var s = String(n);
  while (s.length < len) s = '0' + s;
  return s;
}

/** 12.345 → "00:00:12,345" */
function formatSrtTime(seconds) {
  if (seconds < 0) seconds = 0;
  var ms = Math.round(seconds * 1000);
  var h = Math.floor(ms / 3600000);
  var m = Math.floor((ms % 3600000) / 60000);
  var s = Math.floor((ms % 60000) / 1000);
  return pad(h, 2) + ':' + pad(m, 2) + ':' + pad(s, 2) + ',' + pad(ms % 1000, 3);
}

function endsSentence(text) { return /[.!?…]$/.test(text); }
function endsClause(text) { return /[,;:]$/.test(text); }

/** Répartit un texte en lignes (glouton) sans dépasser maxChars par ligne. */
function greedyWrap(text, maxChars) {
  var words = text.split(' ');
  var lines = [], cur = '';
  for (var i = 0; i < words.length; i++) {
    var wd = words[i];
    if (!cur) cur = wd;
    else if ((cur.length + 1 + wd.length) <= maxChars) cur += ' ' + wd;
    else { lines.push(cur); cur = wd; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Vrai si le texte tient dans maxLines lignes de maxChars caractères. */
function fitsLines(text, maxChars, maxLines) {
  if (maxLines <= 1) return text.length <= maxChars;
  return greedyWrap(text, maxChars).length <= maxLines;
}

/**
 * Regroupe les mots Scribe en cues de sous-titres selon les réglages S.
 * words[] : { text, start, end, type, speaker_id }
 * Retourne [ { start, end, text } ]
 */
function groupWordsIntoCues(allWords, S) {
  var words = (allWords || []).filter(function (w) {
    return w.type === 'word' && w.text && String(w.text).trim() !== '';
  });
  if (words.length === 0) return [];

  var cues = [];
  var current = null;

  function push() {
    if (current && current.words.length) {
      cues.push({
        start: current.start,
        end: current.end,
        text: current.words.join(' ')
      });
    }
    current = null;
  }

  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    var token = String(w.text).trim();

    if (!current) {
      current = { start: w.start, end: w.end, words: [token], speaker: w.speaker_id };
      continue;
    }

    var gap = w.start - current.end;
    var candidateText = current.words.join(' ') + ' ' + token;
    var candidateLen = candidateText.length;
    var duration = w.end - current.start;
    var lastWord = current.words[current.words.length - 1];

    var mustBreak =
      gap > S.gapBreak ||                                                    // silence
      !fitsLines(candidateText, S.maxCharsPerLine, S.maxLines) ||            // ne rentre plus
      (S.maxWordsPerCue && current.words.length >= S.maxWordsPerCue) ||      // plafond de mots
      duration > S.maxCueSeconds ||                                          // trop long dans le temps
      (w.speaker_id && current.speaker && w.speaker_id !== current.speaker) || // changement de locuteur
      (endsSentence(lastWord) && candidateLen > S.maxCharsPerLine) ||        // fin de phrase, ligne pleine
      (endsClause(lastWord) && candidateLen > S.maxCharsPerLine * 1.5);      // virgule tardive

    if (mustBreak) {
      push();
      current = { start: w.start, end: w.end, words: [token], speaker: w.speaker_id };
    } else {
      current.words.push(token);
      current.end = w.end;
    }
  }
  push();
  return cues;
}

/** Coupe équilibrée en 2 lignes ≤ maxChars, en privilégiant la ponctuation. */
function wrapTwoLines(text, maxChars) {
  var best = -1, bestScore = Infinity, fallback = -1, fallbackScore = Infinity;
  for (var i = 1; i < text.length; i++) {
    if (text[i] !== ' ') continue;
    var len1 = i;
    var len2 = text.length - i - 1;
    var isPunct = /[.!?…,;:]/.test(text[i - 1]);
    var score = Math.max(len1, len2) - (isPunct ? 3 : 0);
    if (len1 <= maxChars && len2 <= maxChars && score < bestScore) { best = i; bestScore = score; }
    if (score < fallbackScore) { fallback = i; fallbackScore = score; }
  }
  var breakAt = (best !== -1) ? best : fallback;
  if (breakAt <= 0) return text;
  return text.slice(0, breakAt).trim() + '\n' + text.slice(breakAt).trim();
}

/** Met en forme le texte d'une cue sur maxLines lignes de maxChars. */
function wrapCueText(text, maxChars, maxLines) {
  if (maxLines <= 1) return text;              // une seule ligne : pas de coupe
  if (text.length <= maxChars) return text;
  if (maxLines === 2) return wrapTwoLines(text, maxChars);
  return greedyWrap(text, maxChars).slice(0, maxLines).join('\n');
}

/**
 * Convertit les words[] Scribe en contenu SRT selon les réglages fournis.
 * @param {Array}  words
 * @param {object} o  réglages de sous-titres (voir SRT_DEFAULTS)
 * @returns {string}
 */
function wordsToSrt(words, o) {
  var S = resolveSrtOpts(o);
  var cues = groupWordsIntoCues(words, S);
  var out = [];
  for (var i = 0; i < cues.length; i++) {
    var c = cues[i];
    var end = Math.max(c.end, c.start + S.minCueSeconds);   // durée min lisible
    if (i + 1 < cues.length && end > cues[i + 1].start) end = cues[i + 1].start;
    out.push(String(i + 1));
    out.push(formatSrtTime(c.start) + ' --> ' + formatSrtTime(end));
    out.push(wrapCueText(c.text, S.maxCharsPerLine, S.maxLines));
    out.push('');
  }
  return out.join('\n');
}

/**
 * Transcrit un média et écrit directement le .srt.
 * cb(err, { srtPath, cueCount, text })
 */
function transcribeToSrt(opts, cb) {
  speechToText(opts, function (err, result) {
    if (err) return cb(err);
    if (!result.words.length) {
      return cb(new Error('Aucune parole détectée dans ce média.'));
    }
    var srt = wordsToSrt(result.words, opts);
    try {
      ensureDir(path.dirname(opts.srtPath));
      fs.writeFileSync(opts.srtPath, srt, 'utf8');
    } catch (e) {
      return cb(new Error('Impossible d\'écrire le fichier SRT : ' + e.message));
    }
    var cueCount = srt.split(/\r\n\r\n/).filter(function (b) { return b.trim(); }).length;
    cb(null, { srtPath: opts.srtPath, cueCount: cueCount, text: result.text });
  });
}

/* ------------------------------------------------------------------ */
/*  Mise à jour du plugin (depuis un dépôt GitHub public)              */
/* ------------------------------------------------------------------ */

/** Compare deux versions "x.y.z". Renvoie 1 si a>b, -1 si a<b, 0 si égales. */
function compareVersions(a, b) {
  var pa = String(a || '0').split('.'), pb = String(b || '0').split('.');
  var n = Math.max(pa.length, pb.length);
  for (var i = 0; i < n; i++) {
    var x = parseInt(pa[i] || '0', 10) || 0;
    var y = parseInt(pb[i] || '0', 10) || 0;
    if (x > y) return 1;
    if (x < y) return -1;
  }
  return 0;
}

/** Lit la version installée (version.txt dans le dossier de l'extension). */
function readLocalVersion(extPath) {
  try {
    return fs.readFileSync(path.join(extPath, 'version.txt'), 'utf8').trim() || '0.0.0';
  } catch (e) {
    return '0.0.0';
  }
}

/**
 * Vérifie s'il existe une version plus récente.
 * baseUrl = racine RAW du dépôt (ex. https://raw.githubusercontent.com/USER/REPO/main)
 * cb(err, { hasUpdate, localVersion, remoteVersion, files, notes })
 */
function checkUpdate(baseUrl, localVersion, cb) {
  var root = baseUrl.replace(/\/+$/, '');
  // Cherche le manifeste à la racine, puis dans dist-github/ (selon la façon
  // dont le dossier a été envoyé sur GitHub). Le sous-chemin trouvé sert ensuite
  // à télécharger les fichiers.
  var candidates = ['', '/dist-github'];
  var idx = 0;

  function tryNext() {
    if (idx >= candidates.length) {
      return cb(new Error('Manifeste introuvable sur le dépôt. Vérifiez que manifest.json ' +
                          'et le dossier ElevenLabs-Premiere sont bien en ligne.'));
    }
    var contentBase = root + candidates[idx++];
    fetchUrl(contentBase + '/manifest.json?_=' + Date.now(), function (err, buf) {
      if (err) return tryNext();
      var m;
      try { m = JSON.parse(buf.toString('utf8')); } catch (e) { return tryNext(); }
      if (!m.version || !Array.isArray(m.files)) return tryNext();
      cb(null, {
        hasUpdate: compareVersions(m.version, localVersion) > 0,
        localVersion: localVersion,
        remoteVersion: m.version,
        files: m.files,
        notes: m.notes || '',
        contentBase: contentBase
      });
    });
  }
  tryNext();
}

/**
 * Télécharge les fichiers listés et les écrit dans le dossier de l'extension.
 * Écrit dans un dossier temporaire d'abord, puis bascule fichier par fichier
 * (pour ne pas laisser l'extension à moitié mise à jour en cas d'échec réseau).
 * cb(err, { count, version })
 */
function applyUpdate(contentBase, extPath, files, version, cb) {
  var root = contentBase.replace(/\/+$/, '');
  var downloaded = [];
  var i = 0;

  function fail(msg) { cb(new Error(msg)); }

  function next() {
    if (i >= files.length) return commit();
    var rel = String(files[i++]).replace(/^\/+/, '');
    var fileUrl = root + '/ElevenLabs-Premiere/' + rel.split('/').map(encodeURIComponent).join('/') + '?_=' + Date.now();
    fetchUrl(fileUrl, function (err, buf) {
      if (err) return fail('Échec du téléchargement de « ' + rel +' » : ' + err.message);
      downloaded.push({ rel: rel, buf: buf });
      next();
    });
  }

  // Une fois TOUT téléchargé sans erreur, on écrit sur disque.
  function commit() {
    try {
      for (var k = 0; k < downloaded.length; k++) {
        var dest = path.join(extPath, downloaded[k].rel);
        ensureDir(path.dirname(dest));
        fs.writeFileSync(dest, downloaded[k].buf);
      }
      fs.writeFileSync(path.join(extPath, 'version.txt'), String(version));
    } catch (e) {
      return fail('Écriture impossible (droits sur le dossier de l\'extension ?) : ' + e.message);
    }
    cb(null, { count: downloaded.length, version: version });
  }

  if (!files.length) return fail('Aucun fichier à mettre à jour.');
  next();
}

/* ------------------------------------------------------------------ */
/*  Config locale (clé API, préférences)                               */
/* ------------------------------------------------------------------ */

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function loadConfig(configPath) {
  try {
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (e) {
    return {};
  }
}

function saveConfig(configPath, config) {
  ensureDir(path.dirname(configPath));
  fs.writeFileSync(configPath, JSON.stringify(config, null, 2), 'utf8');
}

/* ------------------------------------------------------------------ */

module.exports = {
  getVoices: getVoices,
  fetchUrl: fetchUrl,
  getModels: getModels,
  textToSpeech: textToSpeech,
  speechToText: speechToText,
  isolateAudio: isolateAudio,
  wordsToSrt: wordsToSrt,
  transcribeToSrt: transcribeToSrt,
  formatSrtTime: formatSrtTime,
  loadConfig: loadConfig,
  saveConfig: saveConfig,
  ensureDir: ensureDir,
  compareVersions: compareVersions,
  readLocalVersion: readLocalVersion,
  checkUpdate: checkUpdate,
  applyUpdate: applyUpdate
};
