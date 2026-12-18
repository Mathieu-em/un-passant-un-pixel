// =============================================================
//  Code partagé par l'écran et le téléphone
// =============================================================

// Nuancier : 12 couleurs nommées (la même liste est vérifiée côté serveur)
const NUANCIER = [
  { nom: 'Brique',   hex: '#d2462f' },
  { nom: 'Corail',   hex: '#ff7a59' },
  { nom: 'Moutarde', hex: '#e8b21c' },
  { nom: 'Citron',   hex: '#f4e85c' },
  { nom: 'Sapin',    hex: '#1f6b4a' },
  { nom: 'Menthe',   hex: '#7fd6b0' },
  { nom: 'Lagon',    hex: '#1aa6b7' },
  { nom: 'Ciel',     hex: '#8ec5ff' },
  { nom: 'Outremer', hex: '#2b44c9' },
  { nom: 'Prune',    hex: '#6e2f6b' },
  { nom: 'Rose thé', hex: '#f3a6bf' },
  { nom: 'Craie',    hex: '#f3f1ea' },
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
    ctx.fillStyle = k < pixels.length ? pixels[k] : CASE_VIDE;
    ctx.fillRect(x * c + joint, y * c + joint, c - joint * 2, c - joint * 2);
  }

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

// ---------- Temps réel (WebSocket via Ably) ----------
// Se connecte au canal « ecran » et appelle surMessage(nom, données)
// à chaque événement : « pixel », « lot » ou « remise-a-zero ».
// surEtat reçoit l'état de la connexion : « connected », « disconnected »…
// ou « indisponible » si le temps réel n'est pas configuré.
// Renvoie le client (pour pouvoir le fermer), ou null.
async function ecouterTempsReel(surMessage, surEtat, role = 'ecran') {
  const adresseJeton = new URL(`api/temps-reel?role=${role}`, location.href).href;
  if (typeof Ably === 'undefined') { surEtat('indisponible'); return null; }
  try {
    // On vérifie d'abord que le serveur sait fournir un jeton
    const essai = await fetch(adresseJeton, { cache: 'no-store' });
    if (!essai.ok) { surEtat('indisponible'); return null; }
  } catch (e) {
    surEtat('indisponible');
    return null;
  }

  const client = new Ably.Realtime({ authUrl: adresseJeton, logLevel: 1 });
  client.connection.on((changement) => surEtat(changement.current));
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
