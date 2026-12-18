// Petit client pour Upstash Redis via son API REST (aucune dépendance).
// Vercel injecte KV_REST_API_URL et KV_REST_API_TOKEN quand la base
// est connectée au projet (Storage > Upstash for Redis).

const URL_BASE = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const JETON = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

export const baseConnectee = Boolean(URL_BASE && JETON);

// Exécute plusieurs commandes d'un coup, renvoie leurs résultats dans l'ordre
export async function commandes(liste) {
  const rep = await fetch(`${URL_BASE}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${JETON}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(liste),
  });
  if (!rep.ok) throw new Error(`Redis : HTTP ${rep.status}`);
  const resultats = await rep.json();
  return resultats.map((r) => {
    if (r.error) throw new Error(`Redis : ${r.error}`);
    return r.result;
  });
}

// La journée commence et finit à l'heure de Paris : AAAA-MM-JJ
export function jourParis(date = new Date()) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(date);
}

// Les 24 couleurs de la mosaïque (utilisées aussi pour les tests dans admin.js)
export const COULEURS = [
  '#b81d24', '#e63928', '#ff6b52', '#f27d16', '#e8a81c', '#f5dc33',
  '#9be043', '#39b54a', '#1b7a48', '#5ed4a8', '#17b2b8', '#145b73',
  '#6ec1f5', '#1e88e5', '#2442c7', '#19236b', '#5a2ea6', '#9b72cf',
  '#d63384', '#f48fb1', '#e8d6b3', '#f4f2eb', '#6e7885', '#262930',
];

export const estCouleurValide = (c) => /^#[0-9a-f]{6}$/.test(c);

// Garde-fou : au-delà, l'écran ne prend plus de pixels pour la journée
export const MAX_PIXELS_PAR_JOUR = 10000;

export function pasDeBase(res) {
  res.status(503).json({
    erreur: 'La base de données n’est pas connectée. Dans Vercel : Storage > Upstash for Redis > Connect, puis redéployer.',
  });
}
