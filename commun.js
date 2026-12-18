// =============================================================
//  Code partagé par l'écran et le téléphone
// =============================================================

// Nuancier : 24 carreaux façon mosaïque de rue
const NUANCIER = [
  { nom: 'Carmin',    hex: '#b81d24' },
  { nom: 'Vermillon', hex: '#e63928' },
  { nom: 'Corail',    hex: '#ff6b52' },
  { nom: 'Mandarine', hex: '#f27d16' },
  { nom: 'Ocre',      hex: '#e8a81c' },
  { nom: 'Citron',    hex: '#f5dc33' },
  { nom: 'Anis',      hex: '#9be043' },
  { nom: 'Pomme',     hex: '#39b54a' },
  { nom: 'Émeraude',  hex: '#1b7a48' },
  { nom: 'Menthe',    hex: '#5ed4a8' },
  { nom: 'Turquoise', hex: '#17b2b8' },
  { nom: 'Pétrole',   hex: '#145b73' },
  { nom: 'Ciel',      hex: '#6ec1f5' },
  { nom: 'Azur',      hex: '#1e88e5' },
  { nom: 'Cobalt',    hex: '#2442c7' },
  { nom: 'Outremer',  hex: '#19236b' },
  { nom: 'Indigo',    hex: '#5a2ea6' },
  { nom: 'Lavande',   hex: '#9b72cf' },
  { nom: 'Magenta',   hex: '#d63384' },
  { nom: 'Rose',      hex: '#f48fb1' },
  { nom: 'Sable',     hex: '#e8d6b3' },
  { nom: 'Craie',     hex: '#f4f2eb' },
  { nom: 'Ardoise',   hex: '#6e7885' },
  { nom: 'Charbon',   hex: '#262930' },
];
const CASE_VIDE = '#141414';

// Taille de la grille : le plus petit carré qui contient n pixels
const cote = (n) => Math.max(1, Math.ceil(Math.sqrt(n)));

// Pixel n° k (0, 1, 2…) : la couronne s va de s² à (s+1)² − 1.
// D'abord la nouvelle colonne de droite (de haut en bas),
// puis la nouvelle ligne du bas (de gauche à droite).
// Les pixels déjà posés ne bougent jamais.
function position(k) {
  const s = Math.floor(Math.sqrt(k));
  const o = k - s * s;
  return o < s ? { x: s, y: o } : { x: o - s, y: s };
}

// Dessine une grille façon dalles LED dans un canvas.
// options.entoure : indice d'un pixel à entourer de blanc
// options.eclat   : 0 → 1, halo blanc sur le dernier pixel posé
function dessiner(canvas, pixels, options = {}) {
  const n = cote(pixels.length);
  const ctx = canvas.getContext('2d');
  const largeur = canvas.getBoundingClientRect().width || 300;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = Math.max(1, Math.floor((largeur * dpr) / n));
  if (canvas.width !== c * n) canvas.width = canvas.height = c * n;

  // Joint entre les dalles ; il disparaît quand les cases deviennent minuscules
  const joint = c >= 10 ? Math.min(6 * dpr, Math.max(1, Math.round(c * 0.045))) : 0;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let k = 0; k < n * n; k++) {
    const { x, y } = position(k);
    const estPose = k < pixels.length && pixels[k] !== CASE_VIDE;
    if (options.temps && estPose) {
      ctx.globalAlpha = 0.86 + 0.14 * (0.5 + 0.5 * Math.sin(options.temps / 1100 - (x + y) * 0.45));
    } else {
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = k < pixels.length ? pixels[k] : CASE_VIDE;
    ctx.fillRect(x * c + joint, y * c + joint, c - joint * 2, c - joint * 2);
  }
  ctx.globalAlpha = 1;

  if (options.entoure >= 0) {
    const { x, y } = position(options.entoure);
    const e = Math.max(2, Math.round(c * 0.12));
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = e;
    ctx.strokeRect(x * c + e / 2, y * c + e / 2, c - e, c - e);
  }

  const ke = options.eclatIndice ?? pixels.length - 1;
  if (options.eclat > 0 && ke >= 0) {
    const { x, y } = position(ke);
    ctx.fillStyle = `rgba(255,255,255,${0.85 * options.eclat})`;
    ctx.fillRect(x * c, y * c, c, c);
  }
}

// Remplit la case n° k d'une grille de « total » pixels, avec une opacité
// (sert à la case d'un passant qui choisit, entourée de blanc)
function dessinerCase(canvas, k, total, couleur, opacite = 1, contour = false) {
  const ctx = canvas.getContext('2d');
  const n = cote(total);
  const c = canvas.width / n;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const joint = c >= 10 ? Math.min(6 * dpr, Math.max(1, Math.round(c * 0.045))) : 0;
  const { x, y } = position(k);
  ctx.globalAlpha = opacite;
  ctx.fillStyle = couleur;
  ctx.fillRect(x * c + joint, y * c + joint, c - joint * 2, c - joint * 2);
  ctx.globalAlpha = 1;
  if (contour) {
    const e = Math.max(2, Math.round(c * 0.1));
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = e;
    ctx.strokeRect(x * c + joint + e / 2, y * c + joint + e / 2, c - joint * 2 - e, c - joint * 2 - e);
  }
}

// « 1re personne », « 24e personne »
const rang = (n) => (n === 1 ? '1<sup>re</sup>' : `${n}<sup>e</sup>`);

const avecMajuscule = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// ---------- Outils couleur (sélecteur libre, dégradé, couleur résultante) ----------
const EST_HEX = /^#[0-9a-f]{6}$/;

function hexVersRgb(hex) {
  const v = parseInt(hex.slice(1), 16);
  return { r: (v >> 16) & 255, g: (v >> 8) & 255, b: v & 255 };
}

function rgbVersHex(r, g, b) {
  const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

// h in [0, 360), s in [0, 1], v in [0, 1] (HSV / HSB comme un sélecteur type Photoshop)
function hsvVersHex(h, s, v) {
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbVersHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

function hexVersHsl(hex) {
  const { r, g, b } = hexVersRgb(hex);
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn), min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h * 60, s, l };
}

// Ordre visuel exact pour le dégradé : clairs (Craie, Sable), spectre (Carmin → Rose), sombres (Ardoise, Charbon)
const ORDRE_NUANCIER = new Map([
  ['#f4f2eb', -2], ['#e8d6b3', -1],
  ...NUANCIER.slice(0, 20).map((t, i) => [t.hex, i]),
  ['#6e7885', 22], ['#262930', 23],
]);

// Renvoie pour chaque indice k sa position cible (0..n-1) dans le dégradé
function indicesDegrade(pixels) {
  const avecScore = pixels.map((hex, k) => {
    const connu = ORDRE_NUANCIER.get(hex);
    if (connu !== undefined) return { k, score: connu };
    const { r, g, b } = hexVersRgb(hex);
    const chroma = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    const { h, l } = hexVersHsl(hex);
    let score;
    if (l > 0.78 && chroma < 0.25) score = -20 + (1 - l);
    else if (l < 0.22 || chroma < 0.08) score = 400 + (1 - l);
    else score = 100 + ((h + 15) % 360) + (1 - l) * 0.01;
    return { k, score };
  });
  avecScore.sort((a, b) => a.score - b.score);
  const cible = new Array(pixels.length);
  avecScore.forEach((item, pos) => { cible[item.k] = pos; });
  return cible;
}

// Ordre linéaire de haut en bas (bandes horizontales) pour un dégradé lisible
function casesDiagonales(n) {
  const cases = [];
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) cases.push({ x, y });
  }
  return cases;
}

function trierEnDegrade(pixels) {
  const cible = indicesDegrade(pixels);
  const res = new Array(pixels.length);
  pixels.forEach((hex, k) => { res[cible[k]] = hex; });
  return res;
}

function dessinerDegradeStatique(canvas, pixels) {
  const tries = trierEnDegrade(pixels);
  const n = cote(tries.length);
  const diag = casesDiagonales(n);
  const ctx = canvas.getContext('2d');
  const largeur = canvas.getBoundingClientRect().width || 160;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cell = Math.max(1, Math.floor((largeur * dpr) / n));
  if (canvas.width !== cell * n) canvas.width = canvas.height = cell * n;
  const joint = cell >= 10 ? Math.min(6 * dpr, Math.max(1, Math.round(cell * 0.045))) : 0;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < n * n; i++) {
    const { x, y } = diag[i];
    ctx.fillStyle = i < tries.length ? tries[i] : CASE_VIDE;
    ctx.fillRect(x * cell + joint, y * cell + joint, cell - joint * 2, cell - joint * 2);
  }
}

function couleurMoyenne(pixels) {
  if (!pixels.length) return null;
  let r = 0, g = 0, b = 0;
  for (const hex of pixels) {
    const rgb = hexVersRgb(hex);
    r += rgb.r; g += rgb.g; b += rgb.b;
  }
  const n = pixels.length;
  return rgbVersHex(r / n, g / n, b / n);
}

// ---------- Temps réel (WebSocket via Ably) ----------
// Se connecte au canal « ecran » et appelle surMessage(nom, données)
// à chaque événement : « pixel », « lot » ou « remise-a-zero ».
// surEtat reçoit l'état de la connexion : « connected », « disconnected »…
// ou « indisponible » si le temps réel n'est pas configuré.
// Renvoie le client (pour pouvoir le fermer), ou null.
async function ecouterTempsReel(surMessage, surEtat, role = 'ecran') {
  const adresseJeton = new URL(`api/temps-reel?role=${role}`, location.href).href;
  const aV3 = typeof AblyPubSub !== 'undefined' && typeof AblyPubSub.createClient === 'function';
  const aV2 = typeof Ably !== 'undefined' && typeof Ably.Realtime === 'function';
  if (!aV3 && !aV2) { surEtat('indisponible'); return null; }
  let jetonInitial = null;
  try {
    // On vérifie d'abord que le serveur sait fournir un jeton
    const essai = await fetch(adresseJeton, { cache: 'no-store' });
    const data = await essai.json().catch(() => ({}));
    if (!essai.ok) {
      surEtat('indisponible', data.erreur ? { message: data.erreur } : undefined);
      return null;
    }
    jetonInitial = data;
  } catch (e) {
    surEtat('indisponible');
    return null;
  }

  const options = {
    authCallback: async (_params, callback) => {
      if (jetonInitial) {
        const j = jetonInitial;
        jetonInitial = null;
        callback(null, j);
        return;
      }
      try {
        const rep = await fetch(adresseJeton, { cache: 'no-store' });
        const data = await rep.json();
        if (!rep.ok) callback(data.erreur || `HTTP ${rep.status}`, null);
        else callback(null, data);
      } catch (e) {
        callback(e.message || 'Erreur réseau jeton', null);
      }
    },
    logLevel: 2,
  };
  const client = aV3 ? AblyPubSub.createClient(options) : new Ably.Realtime(options);
  client.connection.on((changement) => surEtat(changement.current, changement.reason));
  const lire = (message) => {
    let donnees = message.data;
    try { donnees = JSON.parse(message.data); } catch (e) { /* déjà un objet */ }
    return donnees;
  };
  client.channels.get('ecran').subscribe((m) => surMessage(m.name, lire(m)));
  // L'écran écoute aussi les aperçus ; les téléphones, eux, y publient
  if (role === 'ecran') {
    client.channels.get('apercu').subscribe((m) => surMessage(`apercu:${m.name}`, lire(m)));
  }
  return client;
}
