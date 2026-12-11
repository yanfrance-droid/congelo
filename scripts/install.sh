#!/usr/bin/env bash
# Congélo — installation sur le serveur Docker, en une commande.
#
# Usage (une seule ligne, depuis n'importe quel dossier, dépôt GitHub public) :
#   curl -fsSL https://raw.githubusercontent.com/yanfrance-droid/congelo/main/scripts/install.sh | sudo bash
# ou, avec le fichier copié sur le serveur :
#   sudo bash install.sh
# Le script récupère lui-même le code depuis GitHub dans /opt/congelo, puis installe l'appli.
# Dépôt public : téléchargement direct. Dépôt privé : une clé de déploiement est créée et le script guide son ajout.

set -euo pipefail

PORT=3002
APP=congelo
TARGET=/opt/congelo
REPO_HOST=github-congelo
REPO="${REPO_HOST}:yanfrance-droid/congelo.git"
REPO_HTTPS="https://github.com/yanfrance-droid/congelo.git"
KEY=/root/.ssh/congelo_deploy

ok()   { echo -e "\e[32m✔\e[0m $*"; }
info() { echo -e "\e[34m›\e[0m $*"; }
warn() { echo -e "\e[33m!\e[0m $*"; }
fail() { echo -e "\e[31m✘\e[0m $*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Lance ce script avec sudo : sudo bash install.sh"

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]:-.}")" && pwd)"

# ---------------------------------------------------------------------------
# Étape A — le script est lancé hors de /opt/congelo : on récupère le code.
# ---------------------------------------------------------------------------
if [[ "$(dirname "$SELF_DIR")" != "$TARGET" ]]; then
  echo "=== Congélo : récupération du code dans $TARGET ==="
  command -v git >/dev/null || fail "git n'est pas installé : apt install -y git"
  if GIT_TERMINAL_PROMPT=0 git ls-remote "$REPO_HTTPS" >/dev/null 2>&1; then
    REPO="$REPO_HTTPS"
    ok "Dépôt GitHub public : téléchargement direct."
  else
    info "Dépôt GitHub privé : utilisation d'une clé de déploiement."
    command -v ssh-keygen >/dev/null || fail "ssh n'est pas installé : apt install -y openssh-client"

    # Clé de déploiement GitHub (lecture seule), créée une seule fois.
    mkdir -p /root/.ssh && chmod 700 /root/.ssh
    if [[ ! -f "$KEY" ]]; then
      ssh-keygen -q -t ed25519 -f "$KEY" -N "" -C "congelo-$(hostname)"
      ok "Clé de déploiement créée."
    fi
    if ! grep -q "^Host ${REPO_HOST}\$" /root/.ssh/config 2>/dev/null; then
      printf 'Host %s\n  HostName github.com\n  User git\n  IdentityFile %s\n  IdentitiesOnly yes\n' "$REPO_HOST" "$KEY" >> /root/.ssh/config
      chmod 600 /root/.ssh/config
    fi
    grep -q "^github.com " /root/.ssh/known_hosts 2>/dev/null || ssh-keyscan -t ed25519 github.com >> /root/.ssh/known_hosts 2>/dev/null

    # Accès au dépôt privé : on guide l'ajout de la clé si besoin.
    tries=0
    until git ls-remote "$REPO" >/dev/null 2>&1; do
      tries=$((tries + 1))
      [[ $tries -gt 3 ]] && fail "Accès GitHub toujours refusé. Vérifie la clé dans Settings → Deploy keys du dépôt congelo."
      echo
      warn "Le serveur n'a pas encore accès au dépôt GitHub privé. À faire une seule fois :"
      echo "   1. Ouvre https://github.com/yanfrance-droid/congelo/settings/keys/new"
      echo "   2. Titre : congelo-$(hostname)   —   NE PAS cocher « Allow write access »"
      echo "   3. Colle cette clé :"
      echo
      cat "${KEY}.pub"
      echo
      read -r -p "   Appuie sur Entrée une fois la clé ajoutée sur GitHub… " _ < /dev/tty
    done
    ok "Accès au dépôt GitHub OK."
  fi

  if [[ -d "$TARGET/.git" ]]; then
    info "Le code est déjà présent dans $TARGET : mise à jour."
    git -C "$TARGET" pull --ff-only
  elif [[ -e "$TARGET" ]] && [[ -n "$(ls -A "$TARGET" 2>/dev/null)" ]]; then
    fail "$TARGET existe déjà et n'est pas vide (sans dépôt git). Vérifie son contenu avant de continuer."
  else
    git clone "$REPO" "$TARGET"
  fi
  ok "Code récupéré dans $TARGET."
  echo
  exec bash "$TARGET/scripts/install.sh" "$@"
fi

# ---------------------------------------------------------------------------
# Étape B — installation depuis /opt/congelo.
# ---------------------------------------------------------------------------
DIR="$TARGET"
cd "$DIR"

echo "=== Installation de Congélo ==="

# 1. Vérifications
command -v docker >/dev/null || fail "Docker n'est pas installé."
docker compose version >/dev/null 2>&1 || fail "Docker Compose (plugin 'docker compose') est introuvable."
[[ -f compose.yaml && -f Dockerfile ]] || fail "compose.yaml ou Dockerfile introuvable dans $DIR."
ok "Docker et les fichiers du projet sont présents."

if docker ps -a --format '{{.Names}}' | grep -qx "$APP"; then
  fail "Congélo est déjà installé. Pour mettre à jour : sudo bash update.sh"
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
echo "  Mise à jour : sudo bash update.sh   (depuis ton dossier, ou /opt/congelo/scripts/update.sh)"
