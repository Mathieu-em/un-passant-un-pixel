// =============================================================
//  L'écran public : affiche les pixels du jour et se met à jour
//  toutes les 2,5 secondes en demandant les nouveaux pixels au serveur.
// =============================================================

const canvas = document.getElementById('grille');
const etat = document.getElementById('etat');
const mouvementReduit = matchMedia('(prefers-reduced-motion: reduce)').matches;

let jour = null;
let pixels = [];
let animation = null;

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

// ---------- Affichage ----------
function afficher(nouveaux) {
  cancelAnimationFrame(animation);
  if (nouveaux > 0 && !mouvementReduit) {
    // Le pixel qui arrive s'allume en blanc puis prend sa couleur
    const debut = performance.now();
    const pas = (t) => {
      const p = Math.min(1, (t - debut) / 800);
      dessiner(canvas, pixels, { eclat: 1 - p });
      if (p < 1) animation = requestAnimationFrame(pas);
    };
    animation = requestAnimationFrame(pas);
  } else {
    dessiner(canvas, pixels);
  }

  const nb = pixels.length;
  document.getElementById('vide').hidden = nb > 0;
  document.getElementById('nb').textContent = nb;
  document.getElementById('mot').textContent = nb > 1 ? 'passants' : 'passant';
  document.getElementById('taille').textContent = nb ? `Grille de ${cote(nb)} × ${cote(nb)}` : '\u00a0';
}

// ---------- Mise à jour depuis le serveur ----------
async function actualiser() {
  try {
    const rep = await fetch(`api/pixels?depuis=${pixels.length}`, { cache: 'no-store' });
    const data = await rep.json();
    if (!rep.ok) throw new Error(data.erreur || `Erreur ${rep.status}`);

    if (data.jour !== jour) {
      // Nouveau jour (ou premier chargement) : on repart de la liste complète
      const changement = jour !== null;
      jour = data.jour;
      pixels = [];
      if (changement || data.depuis > 0) return actualiser();
    }

    // Les pixels reçus prolongent ceux qu'on a déjà
    if (data.depuis === pixels.length && data.pixels.length) {
      pixels.push(...data.pixels);
      afficher(data.pixels.length);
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
afficher(0);
actualiser();
// Toutes les 2,5 s, et seulement quand l'onglet est affiché (quota gratuit d'Upstash)
setInterval(() => { if (!document.hidden) actualiser(); }, 2500);
document.addEventListener('visibilitychange', () => { if (!document.hidden) actualiser(); });
setInterval(majDate, 20000);
addEventListener('resize', () => afficher(0));
