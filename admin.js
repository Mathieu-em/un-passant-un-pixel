// =============================================================
//  Page admin : simuler des passants et des jours pour tester.
//  Le code est gardé le temps de l'onglet (sessionStorage).
// =============================================================

let code = '';
try { code = sessionStorage.getItem('code-admin') || ''; } catch (e) { /* ignoré */ }

const message = document.getElementById('message');

function dire(texte, erreur = false) {
  message.textContent = texte;
  message.classList.toggle('erreur', erreur);
}

async function api(options = {}) {
  let rep;
  try {
    rep = await fetch('api/admin', {
      cache: 'no-store',
      ...options,
      headers: { 'Content-Type': 'application/json', 'x-code-admin': code },
    });
  } catch (e) {
    throw new Error('Serveur injoignable. Ouvre cette page depuis l’adresse Vercel.');
  }
  let data = {};
  try { data = await rep.json(); } catch (e) { /* vide */ }
  if (!rep.ok) {
    const err = new Error(data.erreur || `Erreur ${rep.status}`);
    err.statut = rep.status;
    throw err;
  }
  return data;
}

const action = (nom, extra = {}) => api({ method: 'POST', body: JSON.stringify({ action: nom, ...extra }) });

// ---------- Connexion ----------
document.getElementById('connexion').addEventListener('submit', async (e) => {
  e.preventDefault();
  code = document.getElementById('code').value.trim();
  await entrer();
});

async function entrer() {
  const erreur = document.getElementById('erreur-connexion');
  erreur.textContent = '';
  try {
    await actualiser();
    try { sessionStorage.setItem('code-admin', code); } catch (e) { /* ignoré */ }
    document.getElementById('connexion').hidden = true;
    document.getElementById('outils').hidden = false;
  } catch (e) {
    erreur.textContent = e.message;
    document.getElementById('connexion').hidden = false;
  }
}

// ---------- État de la base ----------
const formatDate = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });

async function actualiser() {
  const data = await api();
  const ligneDuJour = data.jours.find((j) => j.date === data.aujourdhui);
  document.getElementById('total-jour').textContent = ligneDuJour ? ligneDuJour.total : 0;

  const corps = document.getElementById('liste-jours');
  corps.innerHTML = '';
  data.jours.forEach((j) => {
    const tr = document.createElement('tr');
    const date = formatDate.format(new Date(`${j.date}T12:00:00Z`));
    const etiquette = j.date === data.aujourdhui
      ? '<span class="etiquette jour">aujourd’hui</span>'
      : j.simule ? '<span class="etiquette">simulé</span>' : '';
    tr.innerHTML = `<td>${date}</td><td>${j.total}</td><td>${etiquette}</td><td></td>`;
    if (j.date !== data.aujourdhui) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'danger petit';
      b.textContent = 'Supprimer';
      b.addEventListener('click', () => executer(b, () => action('supprimer-jour', { date: j.date }),
        `Supprimer le jour du ${date} (${j.total} passants) ? Ce n’est pas réversible.`));
      tr.lastElementChild.appendChild(b);
    }
    corps.appendChild(tr);
  });
  if (!data.jours.length) corps.innerHTML = '<tr><td colspan="4">Base vide.</td></tr>';
  return data;
}

// Lance une action, affiche le résultat, rafraîchit la liste
async function executer(bouton, fn, confirmation) {
  if (confirmation && !window.confirm(confirmation)) return;
  bouton.disabled = true;
  try {
    const data = await fn();
    dire(data.message || 'Fait.');
    await actualiser();
  } catch (e) {
    dire(e.message, true);
    if (e.statut === 401) deconnecter();
  } finally {
    bouton.disabled = false;
  }
}

function deconnecter() {
  try { sessionStorage.removeItem('code-admin'); } catch (e) { /* ignoré */ }
  arreterDirect();
  document.getElementById('outils').hidden = true;
  document.getElementById('connexion').hidden = false;
}

// ---------- Aujourd'hui ----------
document.querySelectorAll('[data-ajouter]').forEach((b) =>
  b.addEventListener('click', () => executer(b, () => action('ajouter', { n: Number(b.dataset.ajouter) })))
);

document.getElementById('btn-vider').addEventListener('click', (e) =>
  executer(e.currentTarget, () => action('vider-aujourdhui'),
    'Effacer tous les pixels d’aujourd’hui ? L’écran repartira de zéro. Ce n’est pas réversible.')
);

// Simulation en direct
const btnDirect = document.getElementById('btn-direct');
const etatDirect = document.getElementById('etat-direct');
let minuterie = null;
let compteDirect = 0;

async function unPassant() {
  try {
    await action('ajouter', { n: 1 });
    compteDirect++;
    etatDirect.textContent = `En cours : ${compteDirect} passant${compteDirect > 1 ? 's' : ''} simulé${compteDirect > 1 ? 's' : ''}.`;
    actualiser().catch(() => {});
  } catch (e) {
    dire(e.message, true);
    arreterDirect();
  }
}

function arreterDirect() {
  clearInterval(minuterie);
  minuterie = null;
  btnDirect.textContent = 'Lancer';
  btnDirect.classList.remove('en-cours');
  if (compteDirect) etatDirect.textContent = `Arrêtée après ${compteDirect} passant${compteDirect > 1 ? 's' : ''}.`;
}

btnDirect.addEventListener('click', () => {
  if (minuterie) return arreterDirect();
  compteDirect = 0;
  const secondes = Number(document.getElementById('intervalle').value);
  btnDirect.textContent = 'Arrêter';
  btnDirect.classList.add('en-cours');
  unPassant();
  minuterie = setInterval(unPassant, secondes * 1000);
});

// ---------- Jours passés ----------
const champDate = document.getElementById('date-jour');
const hier = new Date(Date.now() - 864e5);
champDate.value = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(hier);
champDate.max = champDate.value;

document.getElementById('form-jour').addEventListener('submit', (e) => {
  e.preventDefault();
  const bouton = e.currentTarget.querySelector('button');
  executer(bouton, () => action('simuler-jour', {
    date: champDate.value,
    n: Number(document.getElementById('nb-jour').value),
  }));
});

document.getElementById('btn-mois').addEventListener('click', (e) =>
  executer(e.currentTarget, () => action('remplir-mois'))
);

document.getElementById('btn-suppr-simules').addEventListener('click', (e) =>
  executer(e.currentTarget, () => action('supprimer-simules'),
    'Supprimer tous les jours simulés ? Les vrais jours restent.')
);

// ---------- Démarrage ----------
// On entre directement ; le formulaire n'apparaît que si le serveur demande un code.
entrer().then(() => {
  if (!document.getElementById('outils').hidden) return;
  document.getElementById('erreur-connexion').textContent = code ? 'Code incorrect.' : '';
});
