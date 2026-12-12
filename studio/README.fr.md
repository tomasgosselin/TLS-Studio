# Utiliser le laboratoire

[Accueil](../README.fr.md) · [English](README.md) · [Expérience](../docs/experiment.fr.md) · [Comprendre TLS](../docs/tls.fr.md)

## Langue

Utilise le menu avec le globe pour choisir **Français**, **Deutsch**, **English** ou **Nederlands**. Le navigateur mémorise la langue pour cette adresse du studio. Le didacticiel, les graphiques, les unités et les nombres suivent ce choix. Le format des données JSON reste identique. Les lanceurs en ligne de commande et les diagnostics des outils externes gardent leur formulation d’origine. Voir [Ajouter une langue](../docs/TRANSLATING.fr.md).

## Parcours guidé

Active **Didacticiel** en haut de l’écran ou ajoute `#didacticiel` à l’adresse du studio pour repartir du début. Ouvre **Les mots de cette étape** pour une définition. Choisis directement un chapitre ou utilise **Suivant** et **Retour**.

| Chapitre | À essayer |
|---|---|
| Trajet | Choisis un client, un proxy ou l’API et repère-le sur ton plan. |
| Identité | Passe de **TLS serveur** à **mTLS**. Repère la demande de certificat client envoyée par le serveur. |
| Connexions | Compare REST pur, keep-alive et WebSocket pour les mêmes messages. **Reconnexion** joue un échange par client. |
| Mesures | Devine quand apparaissent les octets supplémentaires et teste les deux réponses sur les mesures fournies. |
| Réseau | Compare les mêmes ouvertures de connexion réparties sur une minute ou concentrées en une seconde. |
| Ton essai | Vérifie ton installation et la charge prévue. Seules les commandes de lancement de l’**Atelier** démarrent un test. |

Utilise **Mettre en pause**, Échap ou l’interrupteur pour suspendre le parcours. Le chapitre est mémorisé dans l’onglet, même après rechargement. Le guide affiche temporairement l’exemple et rétablit le rapport et la durée précédents à la sortie des exercices concernés. Il conserve ton plan. **Terminer** efface la progression. Pense à exporter ton propre plan avant de recharger la page.

## Premier déploiement

**Vérifier mon installation** contrôle Node, OpenSSL, tar, Compose et le moteur Docker. WSL utilise par défaut `~/.cache/tls-studio` pour son moteur et `~/.local/state/tls-studio` pour l’historique. Windows et WSL ont des historiques distincts. WSL écoute sur le port local 9191. Le studio natif et la version conteneurisée utilisent le port 9190. La variable `STUDIO_PORT` permet de changer de port. Garde le studio sur la boucle locale.

Pour Debian, consulte les guides [Docker Engine](https://docs.docker.com/engine/install/debian/) et [mode sans privilèges](https://docs.docker.com/engine/security/rootless/). Le lanceur ne modifie aucun paquet système. Vérifie `docker info` et `docker compose version` avec le même compte que le studio. Sans moteur disponible, utilise le modèle local ou exporte un projet.

| Commande ou composant | Fonction |
|---|---|
| Atelier, Partir de zéro, Compléter | Pars d’une toile vide et ajoute des blocs. Le studio complète les rôles manquants. Déplacer un bloc change sa position. Son rôle définit le routage. |
| Proxy Node.js, Caddy, HAProxy, NGINX | Choisis une seule entrée. Le proxy Node.js fonctionne aussi sans Docker. |
| OAuth2 Proxy, Keycloak, Redis ou Valkey | Connexion OIDC avec PKCE et cookie. Le stockage des sessions passe par un socket Unix privé. Le générateur suit les redirections et soumet le formulaire sans effectuer de rendu graphique. |
| Kong | Passerelle facultative. Avec SSO elle contrôle l’émetteur, la signature et l’expiration du jeton. Sans SSO elle assure le routage. |
| Front web, SQLite | Page et compteurs en mémoire dans l’API. Les liens en pointillés représentent les opérations locales. |
| Profil mTLS | Règle l’échange de clés, la signature et la profondeur de chaîne par cadenas ou sur tous les liens. AES-GCM ou ChaCha20-Poly1305 s’applique à l’ensemble. |

Pour recréer un labo avec identités, clique sur **Charger le banc SSO**, vérifie le plan puis choisis **Déployer et tester**. Chaque projet temporaire génère des utilisateurs fictifs, des secrets et des certificats distincts par liaison réseau. Certains services s’appuient sur des relais TLS locaux. Les communications dans un même espace réseau utilisent la boucle locale. Le studio contrôle le refus d’un appel sans session en SSO et vérifie les échos HTTP et WebSocket. Le journal suit le démarrage, les connexions, la charge et le nettoyage.

## Comparer un plan

**4 scénarios A/B** joue les quatre essais A puis les quatre essais B. A utilise X25519 et ECDSA P-256. B reprend les réglages de chaque lien. Si toutes les liaisons actives sont classiques, B passe à X25519 + ML-KEM-768 et ML-DSA-65. Les profondeurs de chaîne, le contenu, le nombre de clients, le débit demandé et le chiffrement symétrique restent identiques. Chaque profil réutilise son déploiement pour les quatre modes. Chaque essai ouvre de nouvelles sessions. Le sélecteur A/B classique reste disponible pour un seul scénario.

* **REST pur** ouvre une connexion par appel.
* **Keep-alive** prépare une connexion par client et la réutilise.
* **WebSocket** ouvre une connexion persistante par client.
* **Reconnexion** coupe les WebSockets préparés puis les rouvre simultanément pour un écho par client. La durée et le débit s’appliquent aux trois autres modes.

Le rapport associe les essais d’une même campagne. Les paires incomplètes ou en échec sont exclues des conclusions. Ouvre **Comparateur** pendant ou après la campagne. **Session complète** additionne la connexion SSO, la préparation et la charge. La latence p95 porte sur les échos réussis pendant la charge. Répète les essais dans des conditions comparables avant d’interpréter les temps. L’historique local conserve jusqu’à 40 essais. Exporte les rapports avant de les effacer et relis leurs données avant de les partager.

## Capacité

Le groupe **Appareils externes · certificat client** représente les équipements authentifiés par certificat. **Applications et services** regroupe les clients logiciels. Les deux utilisent la même estimation mTLS. Indique le nombre de clients et d’ouvertures complètes par client pendant la fenêtre. Mets un groupe à zéro pour l’ignorer. Les raccourcis **1 s**, **10 s**, **1 min** et **5 min** modifient uniquement la durée.

Compte les nouvelles connexions complètes sur une fenêtre donnée. Pour chaque sens, multiplie la différence moyenne d’octets entre deux appels REST purs de l’exemple par le nombre d’ouvertures et par huit. Divise par la durée en secondes et par un million pour obtenir des Mbit/s. Ajoute ce débit à la pointe existante du même sens. Les deux groupes sont ajustables. Cette approximation exclut la reprise de session, les en-têtes réseau, les retransmissions et les flux des autres liens. Vérifie les pointes réelles avant de dimensionner le matériel.

## Export et serveurs

**Exporter** produit un plan réutilisable et une archive Compose. Extrais-la dans un dossier vide puis lance `sh start.sh` ou `start.cmd`. Le script génère les clés, démarre les services et exécute le scénario sélectionné. Les services exportés restent actifs. Exécute `docker compose down --volumes` dans ce dossier puis retire les clés privées générées quand tu as terminé. Ne publie jamais les répertoires privés, les journaux ou les identifiants.

Le mode SSH expérimental accepte un alias OpenSSH pour un hôte via `TLS_STUDIO_SSH`. Vérifie son empreinte et la commande `docker compose version`. Le générateur utilise un tunnel vers le serveur. Les latences incluent ce tunnel. Une coupure peut nécessiter un nettoyage sur l’hôte distant. La console externe facultative est désactivée par défaut et se configure avec `TLS_STUDIO_REFERENCE_PORT`.

## Nettoyage

1. **Remise à zéro** propose l’export JSON, la restauration du plan, l’effacement de l’historique ou le nettoyage complet du labo local. Confirme les suppressions en tapant `EFFACER`, quelle que soit la langue. Si un essai tourne, clique sur **Arrêter** et attends la fin du nettoyage. Le mode complet réinitialise aussi le thème et retire les projets locaux abandonnés identifiés par cette installation.
2. Pour retirer les fichiers du moteur, lance `reset-wsl.cmd` sous Windows, `sh reset-wsl.sh` dans WSL ou `node studio/reset-cli.js` en mode natif. Utilise la même distribution, le même port et les mêmes variables que le lanceur. Ajoute `--dry-run` à la commande shell ou Node pour simuler. Le terminal ferme le studio correspondant, efface son historique et retire son cache privé ou ses dépendances locales. Le dossier source permet de le réinstaller. Pour le studio conteneurisé, exécute `docker compose down --volumes` à la racine du dépôt.
3. Appuie sur Entrée pour **conserver Docker**. Tape `IMAGES` uniquement pour retirer les références aux images du labo sans conteneur associé. D’autres projets pourront devoir les télécharger à nouveau. Aucun nettoyage global.
4. La désinstallation facultative prend en charge une Debian dédiée avec Docker CE rootless. Le terminal demande `DOCKER`, puis `DESINSTALLER` après vérifications, et enfin la confirmation du gestionnaire de paquets. Ces paquets sont communs à toute la distribution. Une installation partagée, Docker Desktop ou la présence de conteneurs, de réseaux personnalisés, de volumes ou d’images exige une vérification manuelle. Les répertoires de données Docker, les sources APT, les autres utilisateurs, les exports et les serveurs distants restent hors périmètre.

## Vérification

Depuis `studio/`, lance `npm ci --ignore-scripts` puis `npm test`. La commande `npm run test:docker` crée de vrais projets Compose temporaires. Définis `OPENSSL_BIN` si nécessaire. [L’expérience](../docs/experiment.fr.md) explique comment reproduire les données d’exemple.
