#!/usr/bin/env bash
# Congélo — mise à jour sur le serveur Docker
# Usage : sudo bash update.sh          (depuis n'importe quel dossier : agit toujours sur /opt/congelo)
#         sudo bash update.sh --all    (nettoie aussi toutes les images Docker non utilisées du serveur)
#
# Étapes : sauvegarde de la base → récupération du nouveau code → construction → redémarrage
#          → vérification → retour à l'ancienne version si échec → nettoyage (prune).

set -euo pipefail

PORT=3002
APP=congelo
KEEP_BACKUPS=10
PRUNE_ALL=false
[[ "${1:-}" == "--all" ]] && PRUNE_ALL=true

TARGET=/opt/congelo
DIR="$TARGET"

ok()   { echo -e "\e[32m✔\e[0m $*"; }
info() { echo -e "\e[34m›\e[0m $*"; }
warn() { echo -e "\e[33m!\e[0m $*"; }
fail() { echo -e "\e[31m✘\e[0m $*" >&2; exit 1; }

health() {
  for _ in $(seq 1 30); do
    curl -fs "http://localhost:${PORT}/api/health" >/dev/null 2>&1 && return 0
    sleep 2
  done
  return 1
}

echo "=== Mise à jour de Congélo ==="

[[ $EUID -eq 0 ]] || fail "Lance ce script avec sudo : sudo bash update.sh"
[[ -d "$TARGET/.git" ]] || fail "Congélo n'est pas installé dans $TARGET. Lance d'abord : sudo bash install.sh"
cd "$DIR"

# Toujours utiliser la dernière version de ce script : on récupère le code, puis on relance
# /opt/congelo/scripts/update.sh (utile si tu lances une ancienne copie depuis ton dossier).
if [[ -z "${CONGELO_UPDATE_REEXEC:-}" ]]; then
  info "Récupération du code (git pull)…"
  git pull --ff-only
  CONGELO_UPDATE_REEXEC=1 exec bash "$TARGET/scripts/update.sh" "$@"
fi
docker ps -a --format '{{.Names}}' | grep -qx "$APP" || fail "Congélo n'est pas installé. Lance d'abord : sudo bash install.sh"
[[ -f .env ]] || fail "Fichier .env introuvable (clé secrète). Restaure-le ou relance l'installation."

# 1. Code récupéré juste avant (git pull)
ok "Code à jour : $(git log -1 --format='%h %s')"

# 2. Garder l'image actuelle pour pouvoir revenir en arrière
if docker image inspect "${APP}:latest" >/dev/null 2>&1; then
  docker tag "${APP}:latest" "${APP}:previous"
  ok "Version actuelle mise de côté (${APP}:previous)."
fi

# 3. Construction de la nouvelle image (l'appli continue de tourner pendant ce temps)
info "Construction de la nouvelle image…"
docker compose build --pull
ok "Nouvelle image construite."

# 4. Sauvegarde de la base, appli arrêtée pour une copie propre (quelques secondes)
mkdir -p backups
docker compose stop
STAMP=$(date +%Y-%m-%d_%H-%M-%S)
if [[ -f data/congelo.db ]]; then
  for f in data/congelo.db data/congelo.db-wal data/congelo.db-shm; do
    [[ -f "$f" ]] && cp -p "$f" "backups/avant-maj_$(basename "$f").${STAMP}"
  done
  ok "Base sauvegardée : backups/avant-maj_congelo.db.${STAMP}"
else
  warn "Aucune base trouvée (data/congelo.db) : rien à sauvegarder."
fi
# Ne garder que les $KEEP_BACKUPS dernières sauvegardes d'avant mise à jour
# (les sauvegardes planifiées de l'appli, congelo_*.db.gz, ont leur propre conservation)
{ ls -1t backups/avant-maj_congelo.db.* 2>/dev/null || true; } | tail -n +$((KEEP_BACKUPS + 1)) | while read -r old; do
  rm -f "$old" "${old/avant-maj_congelo.db./avant-maj_congelo.db-wal.}" "${old/avant-maj_congelo.db./avant-maj_congelo.db-shm.}"
done

# 5. Redémarrage sur la nouvelle version
chown -R 1000:1000 data backups
docker compose up -d
info "Vérification que l'appli répond…"
if health; then
  ok "Nouvelle version en ligne."
else
  warn "La nouvelle version ne répond pas : retour à la version précédente."
  docker compose logs --tail 50 || true
  if docker image inspect "${APP}:previous" >/dev/null 2>&1; then
    docker compose down
    # La nouvelle version a pu migrer la base : on remet celle d'avant la mise à jour,
    # sinon l'ancienne version tournerait sur un schéma qu'elle ne connaît pas.
    if [[ -f "backups/avant-maj_congelo.db.${STAMP}" ]]; then
      for ext in "" "-wal" "-shm"; do
        rm -f "data/congelo.db${ext}"
        if [[ -f "backups/avant-maj_congelo.db${ext}.${STAMP}" ]]; then
          cp -p "backups/avant-maj_congelo.db${ext}.${STAMP}" "data/congelo.db${ext}"
        fi
      done
      chown -R 1000:1000 data
      ok "Base d'avant la mise à jour remise en place."
    fi
    docker tag "${APP}:previous" "${APP}:latest"
    docker compose up -d --no-build
    health && warn "Ancienne version restaurée. Corrige le problème puis relance la mise à jour." \
           || fail "L'ancienne version ne répond pas non plus. Sauvegarde disponible : backups/avant-maj_congelo.db.${STAMP}"
    exit 1
  fi
  fail "Pas d'ancienne version disponible. Sauvegarde disponible : backups/avant-maj_congelo.db.${STAMP}"
fi

# 6. Nettoyage (prune)
info "Nettoyage des images…"
docker image rm "${APP}:previous" >/dev/null 2>&1 || true
docker image prune -f >/dev/null
docker builder prune -f >/dev/null
if $PRUNE_ALL; then
  docker image prune -af >/dev/null
  ok "Toutes les images non utilisées du serveur ont été supprimées."
else
  ok "Ancienne image de Congélo, images orphelines et cache de construction supprimés."
fi

echo
echo "=== Mise à jour terminée ==="
echo "  Sauvegarde : backups/avant-maj_congelo.db.${STAMP}"
docker system df --format 'table {{.Type}}\t{{.Size}}\t{{.Reclaimable}}' 2>/dev/null || true
