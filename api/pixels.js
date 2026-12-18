// GET  /api/pixels?depuis=N  → les pixels du jour à partir du n° N
// POST /api/pixels {couleur} → pose un pixel, renvoie son numéro
import { commandes, jourParis, estCouleurValide, MAX_PIXELS_PAR_JOUR, baseConnectee, pasDeBase } from '../lib/redis.js';
import { publier } from '../lib/temps-reel.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (!baseConnectee) return pasDeBase(res);

  const jour = jourParis();
  const cle = `pixels:${jour}`;

  try {
    if (req.method === 'GET') {
      const depuis = Math.max(0, parseInt(req.query.depuis, 10) || 0);
      // Une seule commande par appel, pour ménager le quota gratuit d'Upstash
      const [pixels] = await commandes([['LRANGE', cle, String(depuis), '-1']]);
      return res.status(200).json({ jour, total: depuis + pixels.length, depuis, pixels });
    }

    if (req.method === 'POST') {
      const corps = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
      const couleur = String(corps.couleur || '').toLowerCase();
      if (!estCouleurValide(couleur)) {
        return res.status(400).json({ erreur: 'Cette couleur n’est pas valide.' });
      }

      const [numero] = await commandes([
        ['RPUSH', cle, couleur],
        ['SADD', 'jours', jour],
      ]);
      if (numero > MAX_PIXELS_PAR_JOUR) {
        await commandes([['LTRIM', cle, '0', String(MAX_PIXELS_PAR_JOUR - 1)]]);
        return res.status(409).json({ erreur: 'L’écran est complet pour aujourd’hui. Reviens demain.' });
      }
      // Prévient l'écran en temps réel (WebSocket via Ably)
      await publier('pixel', { jour, numero, couleur });
      return res.status(201).json({ jour, numero });
    }

    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ erreur: 'Méthode non prise en charge.' });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erreur: 'La base de données ne répond pas. Réessaie dans un instant.' });
  }
}
