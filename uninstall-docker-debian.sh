#!/bin/sh
# A separate local confirmation is required even if called directly.
set -eu
refuse() { printf '%s\n' "$*" >&2; exit 1; }
[ -t 0 ] && [ "$(id -u)" -ne 0 ] || refuse 'Lancer depuis le terminal du compte utilisateur.'
[ -r /etc/os-release ] && grep -qx 'ID=debian' /etc/os-release || refuse 'Cette procédure est réservée à Debian.'
[ -z "${DOCKER_HOST:-}" ] && [ -z "${DOCKER_CONTEXT:-}" ] || refuse 'Contexte personnalisé. Désinstallation manuelle requise.'
[ "$(docker context show)" = rootless ] || refuse 'Seule une installation Docker CE rootless dédiée est prise en charge.'
[ "$(docker context inspect --format '{{.Endpoints.docker.Host}}')" = "unix:///run/user/$(id -u)/docker.sock" ] || refuse 'Socket non standard.'
docker info --format '{{json .SecurityOptions}}' | grep -q 'name=rootless' || refuse 'Moteur non rootless.'
for unit in docker.service docker.socket containerd.service; do
  status=$(systemctl is-active "$unit" || true)
  [ "$status" = inactive ] || refuse "Service système à vérifier · $unit ($status)"
done
for kind in container volume image network; do
  case "$kind" in
    container|image) resources=$(docker "$kind" ls -aq) ;;
    volume) resources=$(docker volume ls -q) ;;
    network) resources=$(docker network ls -q --filter type=custom) ;;
  esac
  [ -z "$resources" ] || refuse "Docker contient encore des ressources ($kind). Aucune désinstallation automatique."
done
set -- docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin docker-ce-rootless-extras
for pkg in "$@"; do dpkg-query -W -f='${Status}' "$pkg" | grep -q 'install ok installed' || refuse "Paquet absent · $pkg"; done
plan=$(LC_ALL=C apt-get -s purge "$@")
extra=$(printf '%s\n' "$plan" | awk '/^(Remv|Purg|Inst) /{print $2}' | grep -Ev '^(docker-ce|docker-ce-cli|containerd.io|docker-buildx-plugin|docker-compose-plugin|docker-ce-rootless-extras)$' || true)
[ -z "$extra" ] || refuse "D’autres paquets seraient touchés · $extra"
printf '%s\n' 'ATTENTION · Ces six paquets sont communs à toute la distribution.' "$*" \
  'Continuer uniquement sur une Debian dédiée, sans autre utilisateur Docker ou containerd.' \
  'Les dépôts APT, les données du moteur et les configurations partagées sont conservés.'
printf 'Pour désinstaller Docker et ces paquets, taper DESINSTALLER puis confirmer dans APT · '
read -r answer
[ "$answer" = DESINSTALLER ] || { echo 'Docker conservé.'; exit 0; }
sudo -v
dockerd-rootless-setuptool.sh uninstall
if ! sudo apt-get purge "$@"; then
  echo 'APT a interrompu la transaction. Vérifier les paquets et le service rootless.' >&2
  exit 1
fi
echo 'Désinstallation terminée. Les éventuelles données hors du laboratoire restent sur disque.'
