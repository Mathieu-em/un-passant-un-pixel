// =============================================================
//  Un passant, un pixel — prototype navigateur
//  Chaque passant choisit une couleur ; un pixel s'ajoute à l'écran.
//  La grille s'agrandit : les premiers pixels restent en haut à
//  gauche, les suivants s'ajoutent autour, par « couronnes ».
//  Pas de serveur : tout est gardé dans ce navigateur.
// =============================================================

// ---------- Nuancier : 12 couleurs nommées ----------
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
const VIDE = '#141414';
const CLE = 'un-passant-un-pixel-v2';
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;

let etat = charger();
let choix = NUANCIER[2];

// ---------- Placement ----------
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

// ---------- Dessin, façon dalles LED ----------
// options.entoure : indice d'un pixel à entourer
// options.eclat : 0 → 1, intensité du halo sur le dernier pixel posé
function dessiner(canvas, pixels, options = {}) {
  const n = cote(pixels.length);
  const ctx = canvas.getContext('2d');
  const largeur = canvas.getBoundingClientRect().width || 300;
  const dpr = Math.min(devicePixelRatio || 1, 2);
  const c = Math.max(1, Math.floor((largeur * dpr) / n));
  canvas.width = canvas.height = c * n;

  // Joint entre les dalles, qui disparaît quand les cases deviennent minuscules
  const joint = c >= 10 ? Math.min(6 * dpr, Math.max(1, Math.round(c * 0.045))) : 0;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let k = 0; k < n * n; k++) {
    const { x, y } = position(k);
    ctx.fillStyle = k < pixels.length ? pixels[k] : VIDE;
    ctx.fillRect(x * c + joint, y * c + joint, c - joint * 2, c - joint * 2);
  }

  if (options.entoure >= 0) {
    const { x, y } = position(options.entoure);
    const e = Math.max(2, Math.round(c * 0.12));
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = e;
    ctx.strokeRect(x * c + e / 2, y * c + e / 2, c - e, c - e);
  }

  if (options.eclat > 0 && pixels.length) {
    const { x, y } = position(pixels.length - 1);
    ctx.fillStyle = `rgba(255,255,255,${0.85 * options.eclat})`;
    ctx.fillRect(x * c, y * c, c, c);
  }
}

// ---------- L'écran public ----------
const canvasEcran = document.getElementById('grille-ecran');
let animation = null;

function majEcran(avecEclat = false) {
  cancelAnimationFrame(animation);
  if (avecEclat && !mouvementReduit) {
    // Le seul mouvement de la page : le pixel qui arrive s'allume puis se pose
    const debut = performance.now();
    const pas = (t) => {
      const p = Math.min(1, (t - debut) / 700);
      dessiner(canvasEcran, etat.pixels, { eclat: 1 - p });
      if (p < 1) animation = requestAnimationFrame(pas);
    };
    animation = requestAnimationFrame(pas);
  } else {
    dessiner(canvasEcran, etat.pixels);
  }

  const nb = etat.pixels.length;
  document.getElementById('nb-passants').textContent = nb;
  document.getElementById('mot-passants').textContent = nb > 1 ? 'passants' : 'passant';
  document.getElementById('taille-grille').textContent =
    nb ? `Grille de ${cote(nb)} × ${cote(nb)}` : 'Écran vide';

  // Le prochain numéro, côté téléphone
  const prochain = nb + 1;
  const plaque = document.getElementById('plaque-num');
  plaque.textContent = prochain;
  plaque.parentElement.classList.toggle('longue', prochain >= 100);
  document.getElementById('rang').innerHTML =
    prochain === 1 ? '1<sup>re</sup> personne' : `${prochain}<sup>e</sup> personne`;
}

function poser(couleur, eclat = true) {
  etat.pixels.push(couleur);
  sauver();
  majEcran(eclat);
}

// Date du jour en haut à droite
function majDate() {
  const d = new Date();
  const jour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  document.getElementById('date').textContent =
    `${jour.charAt(0).toUpperCase() + jour.slice(1)}, ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
}
majDate();
setInterval(majDate, 20000);

// ---------- Le téléphone ----------
function afficher(nom) {
  document.querySelectorAll('.vue').forEach((v) => { v.hidden = v.dataset.vue !== nom; });
  if (nom === 'couleur') majApercu();
  if (nom === 'jours') majJours();
  const titre = document.querySelector(`.vue[data-vue="${nom}"] button`);
  if (titre && document.activeElement?.closest('.tel')) titre.focus();
}

document.querySelectorAll('[data-aller]').forEach((b) =>
  b.addEventListener('click', () => afficher(b.dataset.aller))
);

// Nuancier
const nuancier = document.getElementById('nuancier');
const nomCouleur = document.getElementById('nom-couleur');

NUANCIER.forEach((teinte) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.style.background = teinte.hex;
  b.setAttribute('role', 'radio');
  b.setAttribute('aria-label', teinte.nom);
  b.setAttribute('aria-checked', teinte === choix);
  b.addEventListener('click', () => {
    choix = teinte;
    nuancier.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', x === b));
    majApercu();
  });
  nuancier.appendChild(b);
});

function majApercu() {
  const avecMoi = [...etat.pixels, choix.hex];
  dessiner(document.getElementById('grille-apercu'), avecMoi, { entoure: avecMoi.length - 1 });
  nomCouleur.textContent = choix.nom;
}

document.getElementById('btn-poser').addEventListener('click', () => {
  poser(choix.hex);
  document.getElementById('pastille').style.background = choix.hex;
  document.getElementById('num-pose').textContent = etat.pixels.length;
  afficher('pose');
});

document.getElementById('btn-suivant').addEventListener('click', () => afficher('accueil'));

// Les jours d'avant
const formatJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short' });

function majJours() {
  const liste = document.getElementById('jours');
  liste.innerHTML = '';
  if (!etat.archives.length) {
    liste.innerHTML = '<li class="rien">Le premier portrait apparaîtra ce soir.</li>';
    return;
  }
  [...etat.archives].reverse().forEach((jour) => {
    const li = document.createElement('li');
    const c = document.createElement('canvas');
    const date = formatJour.format(new Date(jour.date));
    const texte = document.createElement('div');
    texte.innerHTML = `<strong>${date.charAt(0).toUpperCase() + date.slice(1)}</strong><span>${jour.pixels.length} passants</span>`;
    li.append(c, texte);
    liste.appendChild(li);
    dessiner(c, jour.pixels);
  });
}

// ---------- Commandes de démonstration ----------
function auHasard() { return NUANCIER[Math.floor(Math.random() * NUANCIER.length)].hex; }

document.getElementById('btn-plus1').addEventListener('click', () => poser(auHasard()));

document.getElementById('btn-plus20').addEventListener('click', () => {
  let reste = 20;
  const t = setInterval(() => {
    poser(auHasard(), reste === 1);
    if (--reste === 0) clearInterval(t);
  }, 80);
});

// Le soir : l'image devient le portrait du jour, et tout recommence
document.getElementById('btn-archiver').addEventListener('click', () => {
  if (!etat.pixels.length) return;
  const derniere = etat.archives.at(-1);
  const date = derniere ? new Date(new Date(derniere.date).getTime() + 864e5) : new Date();
  etat.archives.push({ date: date.toISOString(), pixels: etat.pixels });
  etat.pixels = [];
  sauver();
  majEcran();
  afficher('jours');
});

document.getElementById('btn-reset').addEventListener('click', () => {
  etat = depart();
  sauver();
  majEcran();
  afficher('accueil');
});

// ---------- Sauvegarde ----------
function depart() {
  // Quatre jours d'exemple, pour que « Les jours d'avant » ne soit pas vide
  const archives = [201, 45, 140, 312].map((nb, i) => {
    const d = new Date();
    d.setDate(d.getDate() - (4 - i));
    return { date: d.toISOString(), pixels: Array.from({ length: nb }, auHasard) };
  });
  return { pixels: [], archives };
}

function charger() {
  try {
    const brut = localStorage.getItem(CLE);
    if (brut) return JSON.parse(brut);
  } catch (e) { /* stockage indisponible */ }
  return depart();
}

function sauver() {
  try { localStorage.setItem(CLE, JSON.stringify(etat)); } catch (e) { /* ignoré */ }
}

// ---------- Démarrage ----------
addEventListener('resize', () => {
  majEcran();
  if (!document.querySelector('[data-vue="couleur"]').hidden) majApercu();
});
majEcran();
