#!/usr/bin/env bash
# Congélo — installation sur le serveur Docker
# Usage : sudo ./scripts/install.sh
# À lancer depuis le dossier du projet, idéalement /opt/stacks/congelo (visible dans Dockge).

set -euo pipefail

PORT=3002
APP=congelo
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$DIR"

ok()   { echo -e "\e[32m✔\e[0m $*"; }
info() { echo -e "\e[34m›\e[0m $*"; }
warn() { echo -e "\e[33m!\e[0m $*"; }
fail() { echo -e "\e[31m✘\e[0m $*" >&2; exit 1; }

echo "=== Installation de Congélo ==="

# 1. Vérifications
[[ $EUID -eq 0 ]] || fail "Lance ce script avec sudo (ou en root)."
command -v docker >/dev/null || fail "Docker n'est pas installé."
docker compose version >/dev/null 2>&1 || fail "Docker Compose (plugin 'docker compose') est introuvable."
[[ -f compose.yaml && -f Dockerfile ]] || fail "compose.yaml ou Dockerfile introuvable dans $DIR."
ok "Docker et les fichiers du projet sont présents."

case "$DIR" in
  /opt/stacks/*) ok "Dossier $DIR : Dockge verra la pile." ;;
  *) warn "Le projet est dans $DIR, pas dans /opt/stacks/ : Dockge ne l'affichera pas (l'appli fonctionnera quand même)." ;;
esac

if docker ps -a --format '{{.Names}}' | grep -qx "$APP"; then
  fail "Un conteneur '$APP' existe déjà. Pour mettre à jour, lance plutôt ./scripts/update.sh"
fi

if ss -tln | awk '{print $4}' | grep -qE "[:.]${PORT}\$"; then
  fail "Le port $PORT est déjà utilisé sur ce serveur."
fi
ok "Port $PORT libre."

# 2. Dossiers de données
mkdir -p data backups
chown -R 1000:1000 data backups   # l'appli tourne avec l'utilisateur « node » (uid 1000)
chmod +x scripts/*.sh
ok "Dossiers data/ et backups/ prêts."

# 2 bis. Clé secrète (chiffrement du mot de passe Nextcloud)
if [[ ! -f .env ]]; then
  echo "CONGELO_SECRET=$(head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n')" > .env
  chmod 600 .env
  ok "Clé secrète générée dans .env (à conserver : sans elle, le mot de passe Nextcloud enregistré est illisible)."
else
  ok "Fichier .env existant conservé."
fi

# 3. Construction et démarrage
info "Construction de l'image (quelques minutes la première fois)…"
docker compose build --pull
docker compose up -d
ok "Conteneur démarré."

# 4. Vérification de santé
info "Vérification que l'appli répond…"
for i in $(seq 1 30); do
  if curl -fs "http://localhost:${PORT}/api/health" >/dev/null 2>&1; then
    ok "L'appli répond."
    break
  fi
  [[ $i -eq 30 ]] && { docker compose logs --tail 50; fail "L'appli ne répond pas après 60 s (journaux ci-dessus)."; }
  sleep 2
done

# 5. Nettoyage des images intermédiaires
docker image prune -f >/dev/null
ok "Images intermédiaires supprimées."

# 6. Adresses
LAN_IP=$(hostname -I | awk '{print $1}')
echo
echo "=== Congélo est installé ==="
echo "  À la maison : http://${LAN_IP}:${PORT}"
if command -v tailscale >/dev/null && TS_IP=$(tailscale ip -4 2>/dev/null); then
  echo "  Tailscale   : http://${TS_IP}:${PORT}"
fi
echo "  Données     : $DIR/data/congelo.db"
echo "  Sauvegardes : $DIR/backups/ (réglages : appli → Réglages → Sauvegardes)"
echo "  Mise à jour : sudo ./scripts/update.sh"
