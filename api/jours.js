// GET /api/jours → les portraits des jours précédents (les plus récents d'abord)
import { commandes, jourParis, baseConnectee, pasDeBase } from '../lib/redis.js';

// De quoi remplir le mois en cours et la fin du précédent
const NB_JOURS = 35;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!baseConnectee) return pasDeBase(res);

  try {
    const aujourdhui = jourParis();
    const [tous] = await commandes([['SMEMBERS', 'jours']]);
    const passes = (tous || [])
      .filter((j) => j < aujourdhui)
      .sort()
      .reverse()
      .slice(0, NB_JOURS);

    if (!passes.length) return res.status(200).json({ jours: [] });

    const listes = await commandes(passes.map((j) => ['LRANGE', `pixels:${j}`, '0', '-1']));
    return res.status(200).json({
      jours: passes.map((date, i) => ({ date, pixels: listes[i] || [] })),
    });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erreur: 'La base de données ne répond pas. Réessaie dans un instant.' });
  }
}
