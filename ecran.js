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
  document.getElementById('vide').hidden = nb > 0 || apercus.size > 0;
  document.getElementById('nb').textContent = nb;
  document.getElementById('mot').textContent = nb > 1 ? 'passants' : 'passant';
  document.getElementById('taille').textContent = nb ? `Grille de ${cote(nb)} × ${cote(nb)}` : '\u00a0';
}

// ---------- Les passants en train de choisir & mode dégradé ----------
// id du téléphone → { couleur, vu, changeA } ; reçu en direct par WebSocket
const apercus = new Map();
let eclatValeur = 0;
let animApercu = null;
let degradeDebut = 0;
const DUREE_DEGRADE = 8500;
const DUREE_TRANSITION = 1100;
const degradeInfo = document.getElementById('degrade-info');

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function progressionDegrade(temps) {
  if (!degradeDebut || affiches === 0) return 0;
  const dt = temps - degradeDebut;
  if (dt < 0 || dt >= DUREE_DEGRADE) {
    degradeDebut = 0;
    return 0;
  }
  if (mouvementReduit) return 1;
  if (dt < DUREE_TRANSITION) return easeInOut(dt / DUREE_TRANSITION);
  if (dt > DUREE_DEGRADE - DUREE_TRANSITION) return easeInOut((DUREE_DEGRADE - dt) / DUREE_TRANSITION);
  return 1;
}

function dessinerDegradeAnime(visibles, p) {
  const n = cote(visibles.length);
  const ctx = canvas.getContext('2d');
  const largeur = canvas.getBoundingClientRect().width || 300;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const c = Math.max(1, Math.floor((largeur * dpr) / n));
  if (canvas.width !== c * n) canvas.width = canvas.height = c * n;
  const joint = c >= 10 ? Math.min(6 * dpr, Math.max(1, Math.round(c * 0.045))) : 0;

  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Fond de grille discret pendant la transition
  ctx.fillStyle = CASE_VIDE;
  for (let k = 0; k < n * n; k++) {
    const { x, y } = position(k);
    ctx.fillRect(x * c + joint, y * c + joint, c - joint * 2, c - joint * 2);
  }

  const cibles = indicesDegrade(visibles);
  const diag = casesDiagonales(n);
  for (let k = 0; k < visibles.length; k++) {
    const depart = position(k);
    const arrivee = diag[cibles[k]];
    const x = depart.x + (arrivee.x - depart.x) * p;
    const y = depart.y + (arrivee.y - depart.y) * p;
    ctx.fillStyle = visibles[k];
    ctx.fillRect(x * c + joint, y * c + joint, c - joint * 2, c - joint * 2);
  }
}

// Dessine l'écran : les pixels visibles (ou le dégradé temporaire), puis les aperçus en direct
function dessinerEcran(temps = performance.now()) {
  const visibles = pixels.slice(0, affiches);
  const pDegrade = progressionDegrade(temps);

  if (pDegrade > 0) {
    dessinerDegradeAnime(visibles, pDegrade);
    if (degradeInfo.hidden) {
      const moy = couleurMoyenne(visibles);
      if (moy) {
        degradeInfo.innerHTML = `<span class="degrade-pastille" style="background:${moy}"></span><span class="degrade-texte"><small>Couleur résultante du jour</small><span>${moy.toUpperCase()}</span></span>`;
        degradeInfo.hidden = false;
      }
    }
    return;
  }
  if (!degradeInfo.hidden) degradeInfo.hidden = true;

  const enAttente = [...apercus.values()];
  const tous = [...visibles, ...enAttente.map(() => CASE_VIDE)];
  dessiner(canvas, tous, {
    eclat: eclatValeur,
    eclatIndice: visibles.length - 1,
    temps: mouvementReduit ? 0 : temps,
  });
  // Chaque passant qui choisit : sa case respire doucement avec un contour blanc
  enAttente.forEach((x, i) => {
    const dt = Math.max(0, temps - x.changeA);
    const opacite = mouvementReduit ? 1 : 0.72 + 0.28 * (0.5 + 0.5 * Math.cos(dt / 260));
    dessinerCase(canvas, visibles.length + i, tous.length, x.couleur, opacite, true);
  });
}

function lancerAnimationApercus() {
  cancelAnimationFrame(animApercu);
  if (mouvementReduit || enCours || (apercus.size === 0 && affiches === 0 && !degradeDebut) || document.hidden) return;
  const pas = (t) => {
    if (enCours || (apercus.size === 0 && affiches === 0 && !degradeDebut) || document.hidden) {
      animApercu = null;
      return;
    }
    dessinerEcran(t);
    animApercu = requestAnimationFrame(pas);
  };
  animApercu = requestAnimationFrame(pas);
}

function majChoix() {
  const n = apercus.size;
  document.getElementById('choix').textContent = n === 0 ? ''
    : n === 1 ? 'Quelqu’un choisit sa couleur…'
    : `${n} personnes choisissent leur couleur…`;
  document.getElementById('vide').hidden = affiches > 0 || n > 0;
}

// Un téléphone qui ne donne plus signe de vie depuis 20 s est oublié
function nettoyerApercus() {
  const limite = Date.now() - 20000;
  let change = false;
  for (const [id, a] of apercus) if (a.vu < limite) { apercus.delete(id); change = true; }
  if (change) {
    majChoix();
    if (!enCours) {
      dessinerEcran();
      if (apercus.size === 0) cancelAnimationFrame(animApercu);
    }
  }
}
setInterval(nettoyerApercus, 4000);

function surApercu(nom, d) {
  if (!d || typeof d.id !== 'string' || d.id.length > 40) return;
  if (nom === 'apercu:degrade') {
    if (affiches > 0 && !enCours) {
      degradeDebut = performance.now();
      dessinerEcran(degradeDebut);
      if (mouvementReduit) {
        setTimeout(() => { degradeDebut = 0; dessinerEcran(); }, DUREE_DEGRADE);
      } else {
        lancerAnimationApercus();
      }
    }
    return;
  }
  if (nom === 'apercu:choix' && typeof d.couleur === 'string' && EST_HEX.test(d.couleur)) {
    const precedent = apercus.get(d.id);
    if (!precedent && apercus.size >= 12) return; // garde-fou
    const changeA = !precedent || precedent.couleur !== d.couleur ? performance.now() : precedent.changeA;
    apercus.set(d.id, { couleur: d.couleur, vu: Date.now(), changeA });
  } else if (nom === 'apercu:parti') {
    apercus.delete(d.id);
  } else {
    return;
  }
  majChoix();
  if (!enCours) {
    dessinerEcran();
    if (apercus.size > 0 || affiches > 0) lancerAnimationApercus();
    else cancelAnimationFrame(animApercu);
  }
}

// Dessine les pixels visibles ; avecEclat : le dernier s'allume brièvement en blanc
function rendre(avecEclat = false) {
  cancelAnimationFrame(eclat);
  cancelAnimationFrame(animApercu);
  if (avecEclat && !mouvementReduit) {
    const debut = performance.now();
    const pas = (t) => {
      const p = Math.min(1, (t - debut) / 700);
      eclatValeur = 1 - p;
      dessinerEcran(t);
      if (p < 1) eclat = requestAnimationFrame(pas);
      else lancerAnimationApercus();
    };
    eclat = requestAnimationFrame(pas);
  } else {
    eclatValeur = 0;
    dessinerEcran();
    lancerAnimationApercus();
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

    // La grille affiche tout de suite le nouveau pixel dans sa case pendant la prise d'écran
    const total = k + 1 + apercus.size;
    dessiner(canvas, [...pixels.slice(0, k + 1), ...Array(apercus.size).fill(CASE_VIDE)]);
    majCompteurs(k + 1);

    voile.style.background = couleur;
    voile.style.color = estClaire(couleur) ? '#000' : '#fff';
    document.getElementById('voile-num').textContent = `n° ${k + 1}`;
    document.getElementById('voile-nom').textContent = teinte ? teinte.nom : couleur.toUpperCase();
    voile.hidden = false;

    const finir = () => { voile.hidden = true; fini(); };

    if (mouvementReduit) {
      setTimeout(finir, 2000);
      return;
    }

    // Le voile s'ouvre depuis le centre, reste, puis se rétracte dans sa case
    const cible = rectCase(k, total);
    const sx = cible.cote / innerWidth;
    const sy = cible.cote / innerHeight;
    const vers = `translate(${cible.left}px, ${cible.top}px) scale(${sx}, ${sy})`;

    const forme = voile.animate([
      { clipPath: 'circle(15% at 50% 50%)', transform: 'none', easing: 'cubic-bezier(.3,0,.1,1)' },
      { clipPath: 'circle(75% at 50% 50%)', transform: 'none', offset: 0.14 },
      { clipPath: 'circle(75% at 50% 50%)', transform: 'none', offset: 0.65, easing: 'cubic-bezier(.7,0,.25,1)' },
      { clipPath: 'circle(75% at 50% 50%)', transform: vers },
    ], { duration: 1800, fill: 'forwards' });

    document.querySelector('.voile-contenu').animate([
      { opacity: 0, transform: 'scale(0.92)' },
      { opacity: 1, transform: 'none', offset: 0.16 },
      { opacity: 1, transform: 'none', offset: 0.56 },
      { opacity: 0, transform: 'none', offset: 0.65 },
      { opacity: 0 },
    ], { duration: 1800, fill: 'forwards' });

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
  majChoix();
  lancerAnimationApercus();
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

function surEtat(etatConnexion, raison) {
  enDirect = etatConnexion === 'connected';
  indicateur.classList.toggle('actif', enDirect);
  const detail = !enDirect && raison
    ? ` (${raison.code ? `${raison.code} : ` : ''}${raison.message || raison})`
    : '';
  indicateur.textContent = enDirect
    ? 'En direct'
    : etatConnexion === 'indisponible'
      ? `Mise à jour toutes les 2,5 s${detail}`
      : etatConnexion === 'failed'
        ? `Temps réel bloqué${detail}`
        : `Reconnexion…${detail}`;
  // En revenant en ligne, on rattrape ce qui a pu être manqué
  if (enDirect) actualiser();
}

function surMessage(nom, d) {
  if (nom === 'apercu:pose' && d && d.jour === jour && EST_HEX.test(d.couleur || '')) {
    if (d.id) { apercus.delete(d.id); majChoix(); }
    if (d.numero === pixels.length + 1) {
      pixels.push(d.couleur);
      jouerFile();
    } else if (d.numero > pixels.length + 1) {
      actualiser();
    }
    return;
  }
  if (nom.startsWith('apercu:')) return surApercu(nom, d);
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
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    actualiser();
    lancerAnimationApercus();
  }
});
setInterval(majDate, 20000);
addEventListener('resize', () => { if (!enCours) rendre(); });
