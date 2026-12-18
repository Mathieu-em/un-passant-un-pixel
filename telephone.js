// =============================================================
//  La page du téléphone : choisir une couleur, poser son pixel.
//  Un pixel par téléphone et par jour (mémorisé sur le téléphone,
//  sans compte). Pour tester plusieurs fois : ajouter ?encore à l'adresse.
// =============================================================

let pixels = [];
let jour = null;
let teinte = 28;
let sat = 0.75;
let lum = 0.88;
let choix = hsvVersHex(teinte, sat, lum);
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;
let animApercuTel = null;
let choixChangeA = 0;

const memoire = {
  lire(cle) { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } },
  ecrire(cle, val) { try { localStorage.setItem(cle, JSON.stringify(val)); } catch (e) { /* ignoré */ } },
  effacer(cle) { try { localStorage.removeItem(cle); } catch (e) { /* ignoré */ } },
};

// ---------- Navigation ----------
function afficher(nom) {
  document.querySelectorAll('.vue').forEach((v) => { v.hidden = v.dataset.vue !== nom; });
  if (nom === 'fin' && typeof couperTempsReel === 'function') couperTempsReel();
  if (typeof commencerAnnonces === 'function') {
    if (nom === 'couleur') commencerAnnonces(); else arreterAnnonces();
  }
  if (nom === 'couleur') {
    choixChangeA = performance.now();
    majApercu();
    lancerApercuTel();
  } else {
    cancelAnimationFrame(animApercuTel);
    animApercuTel = null;
  }
  if (nom === 'jours') chargerJours();
  window.scrollTo(0, 0);
}

document.querySelectorAll('[data-aller]').forEach((b) =>
  b.addEventListener('click', () => afficher(b.dataset.aller))
);
document.querySelector('[data-action="reessayer"]').addEventListener('click', demarrer);

// ---------- Appels au serveur ----------
async function api(chemin, options) {
  let rep;
  try {
    rep = await fetch(chemin, { cache: 'no-store', ...options });
  } catch (e) {
    throw new Error('Pas de connexion. Vérifie ton réseau et réessaie.');
  }
  let data = {};
  try { data = await rep.json(); } catch (e) { /* réponse vide */ }
  if (!rep.ok) throw new Error(data.erreur || 'Le serveur ne répond pas comme prévu.');
  return data;
}

// ---------- Démarrage ----------
async function demarrer() {
  afficher('chargement');
  try {
    const data = await api('api/pixels');
    pixels = data.pixels;
    jour = data.jour;

    if (new URLSearchParams(location.search).has('encore')) memoire.effacer(`pose:${jour}`);

    // Déjà posé aujourd'hui avec ce téléphone ?
    const deja = memoire.lire(`pose:${jour}`);
    if (deja) {
      montrerPose(deja.numero, deja.couleur, true);
      brancherTempsReel();
      return;
    }

    majNumero();
    afficher('accueil');
    brancherTempsReel();
  } catch (e) {
    document.getElementById('message-erreur').textContent = e.message;
    afficher('erreur');
  }
}

function majNumero() {
  const prochain = pixels.length + 1;
  const plaque = document.getElementById('plaque-num');
  plaque.textContent = prochain;
  plaque.parentElement.classList.toggle('longue', prochain >= 100);
  document.getElementById('rang').innerHTML = rang(prochain);
}

// ---------- Temps réel : l'aperçu bouge si d'autres posent en même temps ----------
let client = null;
let dejaPose = false;

async function brancherTempsReel() {
  if (client) return;
  const nouveau = await ecouterTempsReel(async (nom, d) => {
    if (nom === 'pixel' && d && d.jour === jour && d.numero === pixels.length + 1) {
      pixels.push(d.couleur);
    } else if (nom !== 'pixel' || !d || d.jour !== jour || d.numero > pixels.length + 1) {
      try {
        const data = await api('api/pixels');
        pixels = data.pixels;
        jour = data.jour;
      } catch (e) { return; }
    } else {
      return;
    }
    if (dejaPose) return;
    majNumero();
    if (!document.querySelector('[data-vue="couleur"]').hidden) majApercu();
  }, () => {}, 'telephone');
  client = nouveau;
  if (client && !document.querySelector('[data-vue="couleur"]').hidden) commencerAnnonces();
}

// ---------- Ce que je regarde, envoyé à l'écran en direct (WebSocket) ----------
// Pendant le choix, l'écran fait clignoter ma future case dans la couleur touchée.
// Rien n'est enregistré : c'est un simple aperçu.
const monId = Math.random().toString(36).slice(2, 12);
let battement = null;

function envoyer(nom, donnees) {
  if (!client) return;
  try {
    const envoi = client.channels.get('apercu').publish(nom, JSON.stringify({ id: monId, ...donnees }));
    if (envoi && envoi.catch) envoi.catch(() => {});
  } catch (e) { /* l'aperçu est facultatif */ }
}

let dernierEnvoiChoix = 0;
let timerEnvoiChoix = null;

function annoncerChoix(urgent = false) {
  if (!battement) return;
  const maintenant = Date.now();
  const reste = 75 - (maintenant - dernierEnvoiChoix);
  if (urgent || reste <= 0) {
    clearTimeout(timerEnvoiChoix);
    timerEnvoiChoix = null;
    dernierEnvoiChoix = maintenant;
    envoyer('choix', { couleur: choix });
  } else if (!timerEnvoiChoix) {
    timerEnvoiChoix = setTimeout(() => {
      timerEnvoiChoix = null;
      dernierEnvoiChoix = Date.now();
      if (battement) envoyer('choix', { couleur: choix });
    }, reste);
  }
}

function commencerAnnonces() {
  clearInterval(battement);
  battement = setInterval(annoncerChoix, 8000); // « je suis toujours là »
  annoncerChoix();
}

function arreterAnnonces() {
  if (!battement) return;
  clearInterval(battement);
  battement = null;
  envoyer('parti', {});
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    arreterAnnonces();
    cancelAnimationFrame(animApercuTel);
    animApercuTel = null;
  } else if (!document.querySelector('[data-vue="couleur"]').hidden) {
    commencerAnnonces();
    lancerApercuTel();
  }
});
addEventListener('pagehide', arreterAnnonces);

// Quand le passant a fini, on coupe la connexion
function couperTempsReel() {
  arreterAnnonces();
  if (client) { client.close(); client = null; }
}

// ---------- Sélecteur de couleur libre ----------
const pad = document.getElementById('pad');
const padCurseur = document.getElementById('pad-curseur');
const sliderTeinte = document.getElementById('teinte');
const echantillon = document.getElementById('echantillon');

function majSelecteurUI() {
  choix = hsvVersHex(teinte, sat, lum);
  pad.style.background = `
    linear-gradient(to top, #000, transparent),
    linear-gradient(to right, #fff, transparent),
    hsl(${teinte}, 100%, 50%)`;
  padCurseur.style.left = `${sat * 100}%`;
  padCurseur.style.top = `${(1 - lum) * 100}%`;
  padCurseur.style.background = choix;
  sliderTeinte.value = teinte;
  echantillon.style.background = choix;
  document.getElementById('nom-couleur').textContent = choix.toUpperCase();
}

function depuisPad(e) {
  const r = pad.getBoundingClientRect();
  sat = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
  lum = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height));
  choixChangeA = performance.now();
  majSelecteurUI();
  majApercu();
  annoncerChoix(false);
}

let enGlissementPad = false;
pad.addEventListener('pointerdown', (e) => {
  enGlissementPad = true;
  pad.setPointerCapture(e.pointerId);
  depuisPad(e);
});
pad.addEventListener('pointermove', (e) => { if (enGlissementPad) depuisPad(e); });
pad.addEventListener('pointerup', () => { enGlissementPad = false; annoncerChoix(true); });
pad.addEventListener('pointercancel', () => { enGlissementPad = false; });

pad.addEventListener('keydown', (e) => {
  const step = 0.05;
  if (e.key === 'ArrowRight') sat = Math.min(1, sat + step);
  else if (e.key === 'ArrowLeft') sat = Math.max(0, sat - step);
  else if (e.key === 'ArrowUp') lum = Math.min(1, lum + step);
  else if (e.key === 'ArrowDown') lum = Math.max(0, lum - step);
  else return;
  e.preventDefault();
  choixChangeA = performance.now();
  majSelecteurUI();
  majApercu();
  annoncerChoix(true);
});

sliderTeinte.addEventListener('input', () => {
  teinte = Number(sliderTeinte.value);
  choixChangeA = performance.now();
  majSelecteurUI();
  majApercu();
  annoncerChoix(false);
});
sliderTeinte.addEventListener('change', () => annoncerChoix(true));

majSelecteurUI();

function majApercu(temps = performance.now()) {
  const canvasApercu = document.getElementById('apercu');
  if (mouvementReduit) {
    const avecMoi = [...pixels, choix];
    dessiner(canvasApercu, avecMoi, { entoure: avecMoi.length - 1 });
  } else {
    const avecVide = [...pixels, CASE_VIDE];
    dessiner(canvasApercu, avecVide);
    const dt = Math.max(0, temps - choixChangeA);
    const opacite = 0.62 + 0.38 * (0.5 + 0.5 * Math.cos(dt / 260));
    dessinerCase(canvasApercu, pixels.length, avecVide.length, choix, opacite, true);
    if (dt < 260) {
      dessinerCase(canvasApercu, pixels.length, avecVide.length, '#ffffff', (1 - dt / 260) * 0.35, false);
    }
  }
}

function lancerApercuTel() {
  cancelAnimationFrame(animApercuTel);
  if (mouvementReduit || document.hidden || document.querySelector('[data-vue="couleur"]').hidden) return;
  const pas = (t) => {
    if (document.hidden || document.querySelector('[data-vue="couleur"]').hidden) {
      animApercuTel = null;
      return;
    }
    majApercu(t);
    animApercuTel = requestAnimationFrame(pas);
  };
  animApercuTel = requestAnimationFrame(pas);
}

// ---------- Poser son pixel ----------
const btnPoser = document.getElementById('btn-poser');
const erreurPose = document.getElementById('erreur-pose');

btnPoser.addEventListener('click', async () => {
  btnPoser.disabled = true;
  btnPoser.textContent = 'Envoi à l’écran…';
  erreurPose.textContent = '';
  arreterAnnonces(); // la case clignotante laisse la place au vrai pixel
  try {
    const data = await api('api/pixels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ couleur: choix }),
    });
    memoire.ecrire(`pose:${data.jour}`, { numero: data.numero, couleur: choix });
    dejaPose = true;
    if (pixels.length < data.numero) pixels.push(choix);
    montrerPose(data.numero, choix, false);
  } catch (e) {
    erreurPose.textContent = e.message;
    commencerAnnonces();
  } finally {
    btnPoser.disabled = false;
    btnPoser.textContent = 'Poser mon pixel';
  }
});

function montrerPose(numero, couleur, deja) {
  document.getElementById('pastille').style.background = couleur;
  document.getElementById('num-pose').textContent = numero;
  document.getElementById('phrase-pose').textContent = deja
    ? 'Tu as déjà posé ton pixel aujourd’hui. Il est sur l’écran jusqu’à ce soir. Reviens demain pour la prochaine image.'
    : 'Lève les yeux : il vient d’apparaître sur l’écran. Il y restera jusqu’à ce soir.';
  document.getElementById('etat-degrade').textContent = '';
  afficher('pose');
}

const btnDegrade = document.getElementById('btn-degrade');
const etatDegrade = document.getElementById('etat-degrade');
let timerDegrade = null;

btnDegrade.addEventListener('click', () => {
  if (!client) {
    etatDegrade.textContent = 'Connexion temps réel indisponible pour piloter l’écran.';
    return;
  }
  envoyer('degrade', {});
  btnDegrade.disabled = true;
  let reste = 9;
  etatDegrade.textContent = `Le dégradé s’affiche sur l’écran (${reste} s)…`;
  clearInterval(timerDegrade);
  timerDegrade = setInterval(() => {
    reste -= 1;
    if (reste <= 0) {
      clearInterval(timerDegrade);
      btnDegrade.disabled = false;
      etatDegrade.textContent = '';
    } else {
      etatDegrade.textContent = `Le dégradé s’affiche sur l’écran (${reste} s)…`;
    }
  }, 1000);
});

// ---------- Les jours d'avant ----------
// Chaque téléphone se souvient de ses propres pixels (clé « pose:AAAA-MM-JJ »),
// ce qui permet de retrouver le sien dans les portraits, sans compte.
const formatJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
const formatMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const dateUTC = (j) => new Date(`${j}T12:00:00Z`);

let historique = null; // jours reçus du serveur
let mode = 'liste';
let modeGrille = 'arrivee'; // 'arrivee' | 'degrade'

document.querySelectorAll('.onglets button').forEach((b) =>
  b.addEventListener('click', () => {
    mode = b.dataset.mode;
    document.querySelectorAll('.onglets button').forEach((x) =>
      x.setAttribute('aria-selected', x === b)
    );
    rendreHistorique();
  })
);

document.querySelectorAll('#filtre-degrade button').forEach((b) =>
  b.addEventListener('click', () => {
    modeGrille = b.dataset.vueGrille;
    document.querySelectorAll('#filtre-degrade button').forEach((x) =>
      x.setAttribute('aria-pressed', x === b)
    );
    rendreListe();
  })
);

async function chargerJours() {
  const liste = document.getElementById('jours');
  document.getElementById('mois').hidden = true;
  liste.hidden = false;
  liste.innerHTML = '<li class="rien">Chargement…</li>';
  try {
    const { jours } = await api('api/jours');
    historique = jours;
    rendreHistorique();
  } catch (e) {
    liste.innerHTML = '';
    const li = document.createElement('li');
    li.className = 'rien';
    li.textContent = e.message;
    liste.appendChild(li);
  }
}

function rendreHistorique() {
  if (!historique) return;
  const enListe = mode === 'liste';
  document.getElementById('jours').hidden = !enListe;
  document.getElementById('filtre-degrade').hidden = !enListe;
  document.getElementById('mois').hidden = enListe;
  if (enListe) rendreListe(); else rendreMois();
}

// Jour par jour : un portrait par jour, avec son pixel entouré ou en dégradé + couleur résultante
function rendreListe() {
  const liste = document.getElementById('jours');
  liste.innerHTML = '';
  if (!historique.length) {
    liste.innerHTML = '<li class="rien">Pas encore de portrait : celui d’aujourd’hui sera le premier, ce soir.</li>';
    return;
  }
  const enDegrade = modeGrille === 'degrade';
  historique.forEach((j) => {
    const moi = memoire.lire(`pose:${j.date}`);
    const li = document.createElement('li');
    const c = document.createElement('canvas');
    const texte = document.createElement('div');
    const n = j.pixels.length;
    const moy = couleurMoyenne(j.pixels);
    texte.innerHTML = `<strong>${avecMajuscule(formatJour.format(dateUTC(j.date)))}</strong>
      <span>${n} passant${n > 1 ? 's' : ''}</span>`;
    if (moy) {
      const m = document.createElement('span');
      m.className = 'moyenne-jour';
      m.innerHTML = `<i class="moyenne-pastille" style="background:${moy}"></i> Résultante : ${moy.toUpperCase()}`;
      texte.appendChild(m);
    }
    if (moi && !enDegrade) {
      const marque = document.createElement('span');
      marque.className = 'mien';
      marque.textContent = `Ton pixel : n° ${moi.numero}`;
      texte.appendChild(marque);
    }
    li.append(c, texte);
    liste.appendChild(li);
    if (enDegrade) {
      const tries = trierEnDegrade(j.pixels);
      dessiner(c, tries);
    } else {
      dessiner(c, j.pixels, moi ? { entoure: moi.numero - 1 } : {});
    }
  });
}

// Le mois : un calendrier de portraits, aujourd'hui compris
function rendreMois() {
  const zone = document.getElementById('mois');
  zone.innerHTML = '';

  const parDate = new Map(historique.map((j) => [j.date, j.pixels]));
  parDate.set(jour, pixels); // l'image du jour, encore en train de se faire

  // Les mois à afficher : le mois en cours, puis ceux qui ont des portraits
  const mois = [...new Set([jour, ...parDate.keys()].map((d) => d.slice(0, 7)))].sort().reverse();

  mois.forEach((m) => {
    const [an, mo] = m.split('-').map(Number);
    const bloc = document.createElement('section');
    bloc.className = 'bloc-mois';
    bloc.innerHTML = `<p class="nom-mois">${avecMajuscule(formatMois.format(dateUTC(`${m}-01`)))}</p>
      <div class="semaine" aria-hidden="true"><span>L</span><span>M</span><span>M</span><span>J</span><span>V</span><span>S</span><span>D</span></div>`;
    const grille = document.createElement('div');
    grille.className = 'calendrier';

    const decalage = (new Date(Date.UTC(an, mo - 1, 1)).getUTCDay() + 6) % 7; // lundi d'abord
    const nbJours = new Date(Date.UTC(an, mo, 0)).getUTCDate();
    for (let i = 0; i < decalage; i++) grille.appendChild(document.createElement('div'));

    for (let d = 1; d <= nbJours; d++) {
      const date = `${m}-${String(d).padStart(2, '0')}`;
      const cellule = document.createElement('div');
      cellule.className = 'jour';
      const px = parDate.get(date);
      const moi = memoire.lire(`pose:${date}`);
      if (date === jour) cellule.classList.add('aujourdhui');
      if (moi) cellule.classList.add('avec-moi');
      if (date > jour) cellule.classList.add('futur');

      if (px && px.length) {
        const c = document.createElement('canvas');
        c.setAttribute('aria-label', `${d} : ${px.length} passants`);
        cellule.appendChild(c);
        grille.appendChild(cellule);
        cellule.insertAdjacentHTML('beforeend', `<span>${d}</span>`);
        requestAnimationFrame(() => dessiner(c, px));
      } else {
        cellule.innerHTML = `<div class="case-vide"></div><span>${d}</span>`;
        grille.appendChild(cellule);
      }
    }
    bloc.appendChild(grille);
    zone.appendChild(bloc);
  });

  zone.insertAdjacentHTML('beforeend',
    '<p class="legende-mois"><span class="pastille-moi"></span>Les jours où tu as posé un pixel</p>');
}

demarrer();
