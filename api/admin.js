// /api/admin : outils de test. Ouverts à tous, sauf si la variable ADMIN_CODE
// existe dans Vercel (Settings > Environment Variables) : le code est alors demandé.
//
// GET  → état de la base (aujourd'hui + jours enregistrés)
// POST { action, ... } :
//   ajouter            { n }          ajoute n passants aujourd'hui (couleurs au hasard)
//   simuler-jour       { date, n }    crée un jour passé avec n passants (marqué « simulé »)
//   remplir-mois       {}             crée un jour simulé pour chaque jour passé du mois sans données
//   vider-aujourdhui   {}             efface les pixels d'aujourd'hui
//   supprimer-jour     { date }       efface un jour passé
//   supprimer-simules  {}             efface tous les jours simulés (les vrais restent)
import { commandes, jourParis, COULEURS, baseConnectee, pasDeBase } from '../lib/redis.js';
import { publier } from '../lib/temps-reel.js';

const auHasard = (n) => Array.from({ length: n }, () => COULEURS[Math.floor(Math.random() * COULEURS.length)]);
const dateValide = (d) => /^\d{4}-\d{2}-\d{2}$/.test(d || '');
const borne = (n, min, max) => Math.min(max, Math.max(min, parseInt(n, 10) || 0));

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  // Sans variable ADMIN_CODE, la page admin est ouverte à tous (usage de test).
  // Si ADMIN_CODE existe dans Vercel, le code devient obligatoire.
  const code = process.env.ADMIN_CODE;
  if (code && req.headers['x-code-admin'] !== code) {
    return res.status(401).json({ erreur: 'Code incorrect.' });
  }
  if (!baseConnectee) return pasDeBase(res);

  const aujourdhui = jourParis();
  const cleDuJour = `pixels:${aujourdhui}`;

  try {
    if (req.method === 'GET') {
      const [tous, simules] = await commandes([['SMEMBERS', 'jours'], ['SMEMBERS', 'jours-simules']]);
      const dates = [...new Set([aujourdhui, ...(tous || [])])].sort().reverse();
      const totaux = await commandes(dates.map((d) => ['LLEN', `pixels:${d}`]));
      return res.status(200).json({
        aujourdhui,
        jours: dates.map((date, i) => ({ date, total: totaux[i], simule: (simules || []).includes(date) })),
      });
    }

    if (req.method !== 'POST') {
      res.setHeader('Allow', 'GET, POST');
      return res.status(405).json({ erreur: 'Méthode non prise en charge.' });
    }

    const corps = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    switch (corps.action) {
      case 'ajouter': {
        const n = borne(corps.n, 1, 500);
        const couleurs = auHasard(n);
        const [total] = await commandes([['RPUSH', cleDuJour, ...couleurs], ['SADD', 'jours', aujourdhui]]);
        if (n === 1) await publier('pixel', { jour: aujourdhui, numero: total, couleur: couleurs[0] });
        else await publier('lot', { jour: aujourdhui, total });
        return res.status(200).json({ message: `${n} passant${n > 1 ? 's' : ''} ajouté${n > 1 ? 's' : ''}. Total du jour : ${total}.` });
      }

      case 'simuler-jour': {
        const { date } = corps;
        if (!dateValide(date) || date >= aujourdhui) {
          return res.status(400).json({ erreur: 'Choisis une date passée.' });
        }
        const n = borne(corps.n, 1, 2000);
        await commandes([
          ['DEL', `pixels:${date}`],
          ['RPUSH', `pixels:${date}`, ...auHasard(n)],
          ['SADD', 'jours', date],
          ['SADD', 'jours-simules', date],
        ]);
        return res.status(200).json({ message: `Jour du ${date} créé avec ${n} passants.` });
      }

      case 'remplir-mois': {
        const [annee, mois, jourActuel] = aujourdhui.split('-').map(Number);
        const [existants] = await commandes([['SMEMBERS', 'jours']]);
        const liste = [];
        for (let d = 1; d < jourActuel; d++) {
          const date = `${annee}-${String(mois).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          if ((existants || []).includes(date)) continue;
          if (Math.random() < 0.15) continue; // quelques jours sans passage, pour le réalisme
          const n = 20 + Math.floor(Math.random() * 300);
          liste.push(['RPUSH', `pixels:${date}`, ...auHasard(n)], ['SADD', 'jours', date], ['SADD', 'jours-simules', date]);
        }
        if (liste.length) await commandes(liste);
        return res.status(200).json({ message: `${liste.length / 3} jour(s) simulé(s) ajouté(s) ce mois-ci.` });
      }

      case 'vider-aujourdhui': {
        await commandes([['DEL', cleDuJour], ['SREM', 'jours', aujourdhui]]);
        await publier('remise-a-zero', { jour: aujourdhui });
        return res.status(200).json({ message: 'La journée d’aujourd’hui est vide.' });
      }

      case 'supprimer-jour': {
        const { date } = corps;
        if (!dateValide(date)) return res.status(400).json({ erreur: 'Date invalide.' });
        await commandes([['DEL', `pixels:${date}`], ['SREM', 'jours', date], ['SREM', 'jours-simules', date]]);
        return res.status(200).json({ message: `Jour du ${date} supprimé.` });
      }

      case 'supprimer-simules': {
        const [simules] = await commandes([['SMEMBERS', 'jours-simules']]);
        const liste = (simules || []).flatMap((d) => [['DEL', `pixels:${d}`], ['SREM', 'jours', d]]);
        liste.push(['DEL', 'jours-simules']);
        await commandes(liste);
        return res.status(200).json({ message: `${(simules || []).length} jour(s) simulé(s) supprimé(s).` });
      }

      default:
        return res.status(400).json({ erreur: 'Action inconnue.' });
    }
  } catch (e) {
    console.error(e);
    return res.status(500).json({ erreur: 'La base de données ne répond pas. Réessaie dans un instant.' });
  }
}
