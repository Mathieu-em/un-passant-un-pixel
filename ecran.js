// =============================================================
//  L'écran public : affiche les pixels du jour.
//  Les nouveaux pixels arrivent en temps réel par WebSocket (Ably).
//  Si le temps réel n'est pas disponible, l'écran demande les
//  nouveaux pixels au serveur toutes les 2,5 secondes.
//  Chaque nouveau pixel « prend l'écran » quelques secondes :
//  tout l'écran se remplit de sa couleur avec son numéro,
//  puis se rétracte jusqu'à sa case dans la grille.
// =============================================================

const canvas = document.getElementById('grille');
const etat = document.getElementById('etat');
const voile = document.getElementById('voile');
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;

let jour = null;
let pixels = [];     // tous les pixels du jour reçus du serveur
let affiches = 0;    // combien sont déjà visibles sur l'écran
let enCours = false; // une prise d'écran est-elle en train de se jouer ?
let eclat = null;

// ---------- QR code vers la page du téléphone ----------
function dessinerQR() {
  const adresse = new URL('telephone', location.href).href;
  document.getElementById('lien-qr').href = adresse;
  const svg = document.getElementById('qr');
  if (typeof qrcode !== 'function') {
    etat.textContent = `QR code indisponible. Adresse : ${adresse}`;
    return;
  }
  const qr = qrcode(0, 'M');
  qr.addData(adresse);
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  }
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.innerHTML = `<path d="${d}" fill="#000"/>`;
}

// ---------- Affichage de la grille et des compteurs ----------
function majCompteurs(nb) {
  document.getElementById('vide').hidden = nb > 0;
  document.getElementById('nb').textContent = nb;
  document.getElementById('mot').textContent = nb > 1 ? 'passants' : 'passant';
  document.getElementById('taille').textContent = nb ? `Grille de ${cote(nb)} × ${cote(nb)}` : '\u00a0';
}

// Dessine les pixels visibles ; avecEclat : le dernier s'allume brièvement en blanc
function rendre(avecEclat = false) {
  cancelAnimationFrame(eclat);
  const visibles = pixels.slice(0, affiches);
  if (avecEclat && !mouvementReduit) {
    const debut = performance.now();
    const pas = (t) => {
      const p = Math.min(1, (t - debut) / 700);
      dessiner(canvas, visibles, { eclat: 1 - p });
      if (p < 1) eclat = requestAnimationFrame(pas);
    };
    eclat = requestAnimationFrame(pas);
  } else {
    dessiner(canvas, visibles);
  }
  majCompteurs(affiches);
}

// ---------- La prise d'écran ----------
// Texte noir sur les couleurs claires, blanc sur les foncées
function estClaire(hex) {
  const v = parseInt(hex.slice(1), 16);
  const r = (v >> 16) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.55;
}

// Position à l'écran de la case n° k dans une grille de « total » pixels
function rectCase(k, total) {
  const r = canvas.getBoundingClientRect();
  const c = r.width / cote(total);
  const { x, y } = position(k);
  return { left: r.left + x * c, top: r.top + y * c, cote: c };
}

function prendreLEcran(k) {
  return new Promise((fini) => {
    cancelAnimationFrame(eclat);
    const couleur = pixels[k];
    const teinte = NUANCIER.find((t) => t.hex === couleur);

    // La grille s'agrandit d'abord : la case du nouveau pixel attend, vide
    dessiner(canvas, [...pixels.slice(0, k), CASE_VIDE]);
    majCompteurs(k + 1);

    voile.style.background = couleur;
    voile.style.color = estClaire(couleur) ? '#000' : '#fff';
    document.getElementById('voile-num').textContent = `n° ${k + 1}`;
    document.getElementById('voile-nom').textContent = teinte ? teinte.nom : '';
    voile.hidden = false;

    const finir = () => { voile.hidden = true; fini(); };

    if (mouvementReduit) {
      setTimeout(finir, 2000);
      return;
    }

    // Le voile s'ouvre depuis le centre, reste, puis se rétracte dans sa case
    const cible = rectCase(k, k + 1);
    const sx = cible.cote / innerWidth;
    const sy = cible.cote / innerHeight;
    const vers = `translate(${cible.left}px, ${cible.top}px) scale(${sx}, ${sy})`;

    const forme = voile.animate([
      { clipPath: 'circle(0% at 50% 50%)', transform: 'none', easing: 'cubic-bezier(.3,0,.1,1)' },
      { clipPath: 'circle(75% at 50% 50%)', transform: 'none', offset: 0.2 },
      { clipPath: 'circle(75% at 50% 50%)', transform: 'none', offset: 0.68, easing: 'cubic-bezier(.7,0,.25,1)' },
      { clipPath: 'circle(75% at 50% 50%)', transform: vers },
    ], { duration: 3200, fill: 'forwards' });

    document.querySelector('.voile-contenu').animate([
      { opacity: 0, transform: 'scale(0.92)' },
      { opacity: 1, transform: 'none', offset: 0.22 },
      { opacity: 1, transform: 'none', offset: 0.6 },
      { opacity: 0, transform: 'none', offset: 0.68 },
      { opacity: 0 },
    ], { duration: 3200, fill: 'forwards' });

    forme.onfinish = () => { finir(); forme.cancel(); };
  });
}

// Joue les prises d'écran une par une. S'il y a du retard (beaucoup
// de passants d'un coup), on affiche directement les plus anciens
// et on ne fait prendre l'écran qu'aux derniers.
async function jouerFile() {
  if (enCours) return;
  enCours = true;
  while (affiches < pixels.length) {
    if (pixels.length - affiches > 3) {
      affiches = pixels.length - 3;
      rendre();
    }
    const k = affiches;
    const jourDeDepart = jour;
    await prendreLEcran(k);
    if (jour !== jourDeDepart) break; // minuit est passé pendant l'animation
    affiches = k + 1;
    rendre(true);
  }
  enCours = false;
}

// ---------- Mise à jour depuis le serveur ----------
async function actualiser() {
  derniereVerification = Date.now();
  try {
    const rep = await fetch(`api/pixels?depuis=${pixels.length}`, { cache: 'no-store' });
    const data = await rep.json();
    if (!rep.ok) throw new Error(data.erreur || `Erreur ${rep.status}`);

    const premierChargement = jour === null;
    if (data.jour !== jour) {
      // Nouveau jour (ou premier chargement) : on repart de la liste complète
      jour = data.jour;
      pixels = [];
      affiches = 0;
      rendre();
      if (data.depuis > 0) return actualiser();
    }

    if (data.depuis === pixels.length && data.pixels.length) {
      pixels.push(...data.pixels);
      if (premierChargement) {
        // À l'ouverture de la page, les pixels déjà posés s'affichent tout de suite
        affiches = pixels.length;
        rendre();
      } else {
        jouerFile();
      }
    }

    etat.textContent = '';
    etat.classList.remove('erreur');
  } catch (e) {
    etat.textContent = e.message.includes('Failed to fetch') || e instanceof SyntaxError
      ? 'Serveur injoignable. Cette page doit être ouverte depuis l’adresse Vercel, pas depuis Live Server.'
      : e.message;
    etat.classList.add('erreur');
  }
}

// ---------- Temps réel ----------
let enDirect = false;
let derniereVerification = 0;
const indicateur = document.getElementById('direct');

function surEtat(etatConnexion) {
  enDirect = etatConnexion === 'connected';
  indicateur.classList.toggle('actif', enDirect);
  indicateur.textContent = enDirect
    ? 'En direct'
    : etatConnexion === 'indisponible'
      ? 'Mise à jour toutes les 2,5 s'
      : 'Reconnexion…';
  // En revenant en ligne, on rattrape ce qui a pu être manqué
  if (enDirect) actualiser();
}

function surMessage(nom, d) {
  if (nom === 'remise-a-zero') {
    jour = null;
    pixels = [];
    affiches = 0;
    rendre();
    actualiser();
    return;
  }
  if (nom === 'lot' || !d || d.jour !== jour) {
    actualiser();
    return;
  }
  if (nom === 'pixel') {
    if (d.numero === pixels.length + 1) {
      pixels.push(d.couleur);
      jouerFile();
    } else if (d.numero > pixels.length + 1) {
      actualiser(); // un message a été manqué : on reprend la liste
    }
  }
}

// ---------- Date et heure ----------
function majDate() {
  const d = new Date();
  const texte = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  document.getElementById('date').textContent =
    `${avecMajuscule(texte)}, ${d.getHours()} h ${String(d.getMinutes()).padStart(2, '0')}`;
}

// ---------- Démarrage ----------
dessinerQR();
majDate();
rendre();
actualiser();
ecouterTempsReel(surMessage, surEtat);
// Sans temps réel : toutes les 2,5 s. En direct : une simple vérification
// toutes les 30 s, au cas où un message se serait perdu.
// Jamais quand l'onglet est caché (quota gratuit d'Upstash).
setInterval(() => {
  if (document.hidden) return;
  if (enDirect && Date.now() - derniereVerification < 30000) return;
  actualiser();
}, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) actualiser(); });
setInterval(majDate, 20000);
addEventListener('resize', () => { if (!enCours) rendre(); });
