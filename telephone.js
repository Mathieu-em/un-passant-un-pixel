// =============================================================
//  La page du téléphone : choisir une couleur, poser son pixel.
//  Un pixel par téléphone et par jour (mémorisé sur le téléphone,
//  sans compte). Pour tester plusieurs fois : ajouter ?encore à l'adresse.
// =============================================================

let pixels = [];
let jour = null;
let choix = NUANCIER[2];

const memoire = {
  lire(cle) { try { return JSON.parse(localStorage.getItem(cle)); } catch (e) { return null; } },
  ecrire(cle, val) { try { localStorage.setItem(cle, JSON.stringify(val)); } catch (e) { /* ignoré */ } },
  effacer(cle) { try { localStorage.removeItem(cle); } catch (e) { /* ignoré */ } },
};

// ---------- Navigation ----------
function afficher(nom) {
  document.querySelectorAll('.vue').forEach((v) => { v.hidden = v.dataset.vue !== nom; });
  if (nom === 'couleur') majApercu();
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
      return;
    }

    const prochain = pixels.length + 1;
    const plaque = document.getElementById('plaque-num');
    plaque.textContent = prochain;
    plaque.parentElement.classList.toggle('longue', prochain >= 100);
    document.getElementById('rang').innerHTML = rang(prochain);
    afficher('accueil');
  } catch (e) {
    document.getElementById('message-erreur').textContent = e.message;
    afficher('erreur');
  }
}

// ---------- Nuancier ----------
const nuancier = document.getElementById('nuancier');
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
  const avecMoi = [...pixels, choix.hex];
  dessiner(document.getElementById('apercu'), avecMoi, { entoure: avecMoi.length - 1 });
  document.getElementById('nom-couleur').textContent = choix.nom;
}

// ---------- Poser son pixel ----------
const btnPoser = document.getElementById('btn-poser');
const erreurPose = document.getElementById('erreur-pose');

btnPoser.addEventListener('click', async () => {
  btnPoser.disabled = true;
  btnPoser.textContent = 'Envoi à l’écran…';
  erreurPose.textContent = '';
  try {
    const data = await api('api/pixels', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ couleur: choix.hex }),
    });
    memoire.ecrire(`pose:${data.jour}`, { numero: data.numero, couleur: choix.hex });
    montrerPose(data.numero, choix.hex, false);
  } catch (e) {
    erreurPose.textContent = e.message;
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
  afficher('pose');
}

// ---------- Les jours d'avant ----------
const formatJour = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });

async function chargerJours() {
  const liste = document.getElementById('jours');
  liste.innerHTML = '<li class="rien">Chargement…</li>';
  try {
    const { jours } = await api('api/jours');
    liste.innerHTML = '';
    if (!jours.length) {
      liste.innerHTML = '<li class="rien">Pas encore de portrait : celui d’aujourd’hui sera le premier, ce soir.</li>';
      return;
    }
    jours.forEach((j) => {
      const li = document.createElement('li');
      const c = document.createElement('canvas');
      const texte = document.createElement('div');
      const date = avecMajuscule(formatJour.format(new Date(`${j.date}T12:00:00Z`)));
      texte.innerHTML = `<strong>${date}</strong><span>${j.pixels.length} passant${j.pixels.length > 1 ? 's' : ''}</span>`;
      li.append(c, texte);
      liste.appendChild(li);
      dessiner(c, j.pixels);
    });
  } catch (e) {
    liste.innerHTML = '';
    const li = document.createElement('li');
    li.className = 'rien';
    li.textContent = e.message;
    liste.appendChild(li);
  }
}

demarrer();
