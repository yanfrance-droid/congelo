import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getDb } from './db.js';
import * as svc from './service.js';
import { encrypt } from './crypto.js';
import { runBackup, listBackups, testerNextcloud, restoreBackup, schedule, entretienApresSauvegarde, razApresSauvegarde, copiePourOrdinateur, importerCopie } from './backup.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
export const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

export function buildApp({ logger = true } = {}) {
  const app = Fastify({
    logger: logger && {
      level: process.env.LOG_LEVEL || 'info',
      redact: ['req.headers.authorization', 'body.sauvegarde.nextcloud_mdp'],
    },
  });

  app.register(fastifyStatic, { root: path.join(ROOT, 'web'), prefix: '/' });

  const device = (req) => String(req.headers['x-device-id'] || 'inconnu').slice(0, 64);

  app.setErrorHandler((err, req, reply) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) req.log.error({ err: err.message }, 'erreur serveur');
    reply.code(status).send({ error: status >= 500 && !err.status ? 'Erreur interne du serveur.' : err.message });
  });

  app.get('/api/health', async () => {
    getDb().prepare('SELECT 1').get();
    return { ok: true, version: VERSION, db: 'ok' };
  });

  app.get('/api/state', async (req) => svc.state(device(req), VERSION));

  app.post('/api/items', async (req) => ({ ok: true, ...svc.addItem(device(req), req.body ?? {}) }));
  app.patch('/api/items/:id', async (req) => ({ ok: true, ...svc.updateItem(device(req), req.params.id, req.body ?? {}) }));
  app.post('/api/items/:id/sortie', async (req) => ({ ok: true, ...svc.sortie(device(req), req.params.id, req.body ?? {}) }));
  app.post('/api/items/:id/prolonger', async (req) => ({ ok: true, ...svc.prolonger(device(req), req.params.id, req.body ?? {}) }));
  app.put('/api/durees', async (req) => ({ ok: true, ...svc.changerDuree(device(req), req.body ?? {}) }));
  app.post('/api/deplacements', async (req) => ({ ok: true, ...svc.deplacerGroupe(device(req), req.body ?? {}) }));
  app.post('/api/sorties', async (req) => ({ ok: true, ...svc.sortieGroupee(device(req), req.body ?? {}) }));

  app.post('/api/congelateurs', async (req) => ({ ok: true, ...svc.creerCongelateur(device(req), req.body ?? {}) }));
  app.patch('/api/congelateurs/:id', async (req) => ({ ok: true, ...svc.renommerCongelateur(device(req), req.params.id, req.body ?? {}) }));
  app.post('/api/congelateurs/:id/retirer', async (req) => ({ ok: true, ...svc.retirerCongelateur(device(req), req.params.id) }));

  app.get('/api/archives', async (req) => svc.archives(req.query));
  app.post('/api/archives/:id/restaurer', async (req) => ({ ok: true, ...svc.restaurer(device(req), req.params.id) }));
  app.patch('/api/archives/:id', async (req) => ({ ok: true, ...svc.changerMotif(device(req), req.params.id, req.body ?? {}) }));
  app.post('/api/archives/:id/supprimer', async (req) => ({ ok: true, ...svc.supprimerArchive(device(req), req.params.id) }));

  // Annuler / rétablir peut toucher aux réglages de sauvegarde : on reprogramme à chaque fois.
  app.post('/api/undo', async (req) => { const r = svc.undo(device(req)); schedule(); return r; });
  app.post('/api/redo', async (req) => { const r = svc.redo(device(req)); schedule(); return r; });

  app.post('/api/inventaire/demarrer', async (req) => ({ ok: true, ...svc.inventaireDemarrer(device(req)) }));
  app.post('/api/inventaire/verifier', async (req) => ({ ok: true, ...svc.inventaireVerifier(device(req), req.body ?? {}) }));
  app.post('/api/inventaire/retrouver', async (req) => ({ ok: true, ...svc.inventaireRetrouver(device(req), req.body ?? {}) }));
  app.post('/api/inventaire/categorie-ok', async (req) => ({ ok: true, ...svc.inventaireCategorieOk(device(req), req.body ?? {}) }));
  app.post('/api/inventaire/terminer', async (req) => ({ ok: true, ...svc.inventaireTerminer(device(req)) }));

  // Liste de courses (D-032). GET léger pour la synchronisation pendant les courses.
  app.get('/api/courses', async (req) => ({ ...svc.coursesInfo(), undo: svc.undoInfoPublic(device(req)) }));
  app.post('/api/courses', async (req) => ({ ok: true, ...(Array.isArray(req.body?.articles)
    ? svc.ajouterCourses(device(req), req.body) : svc.ajouterCourse(device(req), req.body ?? {})) }));
  app.patch('/api/courses/:id', async (req) => ({ ok: true, ...svc.modifierCourse(device(req), req.params.id, req.body ?? {}) }));
  app.post('/api/courses/:id/retirer', async (req) => ({ ok: true, ...svc.retirerCourse(device(req), req.params.id) }));
  app.post('/api/courses/terminer', async (req) => ({ ok: true, ...svc.terminerCourses(device(req), req.body ?? {}) }));

  app.get('/api/bilan', async (req) => svc.bilan(req.query));

  app.get('/api/reglages', async () => svc.reglagesPublics());
  app.put('/api/reglages', async (req) => {
    const r = svc.updateReglages(device(req), req.body ?? {}, { encrypt });
    const prochaine = schedule();
    return { ok: true, ...r, prochaine: prochaine?.toISOString() ?? null };
  });

  app.get('/api/sauvegardes', async () => listBackups());
  app.post('/api/sauvegardes/maintenant', async () => {
    const r = await runBackup('manuel');
    entretienApresSauvegarde(r); // si l'entretien hebdomadaire est dû
    return r;
  });
  app.post('/api/sauvegardes/tester-nextcloud', async (req, reply) => {
    try { return await testerNextcloud(); } catch (e) { reply.code(400); return { ok: false, error: e.message }; }
  });
  app.post('/api/sauvegardes/restaurer', async (req) => restoreBackup(req.body ?? {}));
  // Copie sur l'ordinateur : téléchargement d'une copie fraîche, import d'un fichier (rangé avec les sauvegardes locales).
  app.get('/api/sauvegardes/copie', async (req, reply) => {
    const { fichier, gz } = await copiePourOrdinateur();
    return reply.header('Content-Type', 'application/gzip')
      .header('Content-Disposition', `attachment; filename="${fichier}"`)
      .header('Cache-Control', 'no-store')
      .send(gz);
  });
  app.addContentTypeParser('application/octet-stream', { parseAs: 'buffer', bodyLimit: 200 * 1024 * 1024 }, (req, body, done) => done(null, body));
  app.post('/api/sauvegardes/importer', { bodyLimit: 200 * 1024 * 1024 }, async (req) => importerCopie(req.body, req.headers['x-nom-fichier'] ? decodeURIComponent(String(req.headers['x-nom-fichier'])) : ''));
  app.post('/api/raz', async (req) => razApresSauvegarde(req.body ?? {}));

  const sendCsv = (reply, name, content) => reply
    .header('Content-Type', 'text/csv; charset=utf-8')
    .header('Content-Disposition', `attachment; filename="${name}"`)
    .send(content);
  app.get('/api/export/stock.csv', async (req, reply) => sendCsv(reply, `congelo-stock-${new Date().toISOString().slice(0, 10)}.csv`, svc.stockCsv()));
  app.get('/api/export/archives.csv', async (req, reply) => sendCsv(reply, `congelo-archives-${new Date().toISOString().slice(0, 10)}.csv`, svc.archivesCsv(req.query)));

  return app;
}
