# TLS Studio

[English](README.md) · **Français** · [Guide du labo](studio/README.fr.md) · [Lire l’expérience](docs/experiment.fr.md) · [Comprendre TLS et mTLS](docs/tls.fr.md)

Dessine un petit réseau HTTPS, lance-le sur ta machine et mesure le coût d’une nouvelle connexion. Compare TLS 1.3 classique avec un échange de clés hybride et des signatures post-quantiques.

Le menu avec le globe permet de choisir **Français**, **Deutsch**, **English** ou **Nederlands**. Le studio démarre en français et mémorise ton choix dans ce navigateur. Tu peux changer de langue pendant le didacticiel ou un essai.

**Tu découvres TLS ?** Après le lancement, active **Didacticiel** en haut de la page. [Six étapes interactives](studio/README.fr.md#parcours-guidé) te mènent d’une requête à une estimation de capacité réseau. Tu peux explorer les mesures fournies sans Docker ni déploiement.

## Démarrer en quelques minutes

Télécharge le dépôt avec **Code → Download ZIP** et extrais l’archive. Ouvre le dossier, lance le studio et suis l’adresse locale affichée dans le terminal. Garde le terminal ouvert.

| Environnement | Lancement | Prérequis |
|---|---|---|
| Windows avec WSL 2 | Double-cliquer sur `studio-wsl.cmd` ou lancer `.\studio-wsl.cmd Debian` | Distribution Linux avec OpenSSL 3.5+, curl, tar, gzip et sha256sum. Le lanceur peut télécharger et vérifier Node.js. |
| Terminal WSL | `sh studio-wsl.sh` | Mêmes prérequis Linux |
| Windows | `studio.cmd` | Node.js 24, npm, tar et OpenSSL 3.5+ |
| Linux ou macOS | `sh studio.sh` | Node.js 24, npm, tar et OpenSSL 3.5+ |
| Docker seul | `docker compose up --build` | Ouvrir le studio local sur le port 9190. Ce conteneur lance les modèles légers et exporte des projets Compose. |

1. Clique sur **Vérifier mon installation**. Le modèle **Découverte** fonctionne sans Docker.
2. Glisse les composants sur le plan ou clique sur leur nom. **Compléter** ajoute les dépendances manquantes. Un cadenas permet de régler une liaison mTLS.
3. Clique sur **4 scénarios A/B** pour comparer REST pur, HTTP keep-alive, WebSocket et une vague de reconnexions simultanées. Chaque profil a son propre déploiement. Chaque essai ouvre de nouvelles sessions.
4. Dans **Comparateur**, choisis le trafic en charge, la session complète, la préparation, le SSO, le nombre de négociations ou la latence p95. Exporte le JSON ou imprime le rapport en PDF. **Comprendre TLS** explique la négociation étape par étape.

Pour un labo avec authentification, lance le studio directement sur une machine disposant de Docker Linux et de Compose puis choisis **Charger le banc SSO**. Le premier lancement télécharge les images identifiées par leur empreinte. Tu peux aussi exporter ton projet Compose autonome.

## Quel gain apporte la réutilisation des connexions ?

[L’expérience incluse](docs/experiment.fr.md) relie directement le générateur à une API temporaire. Sur 90 messages, les deux profils retenus ont utilisé 362 331 et 2 992 950 octets TLS en REST pur. Une fois les WebSockets ouverts, les deux profils ont utilisé 51 120 octets pour la même charge. Le rapport sépare le coût de préparation.

Les compteurs couvrent le premier lien TLS. Les résultats dépendent des certificats, des logiciels et du trafic. Pour [dimensionner un lien](studio/README.fr.md#capacité), utilise ton rythme de connexion et tes débits de pointe.

## Réinitialiser et contribuer

**Remise à zéro** restaure le plan ou efface l’historique de ce studio après confirmation. Pour retirer le moteur local du studio et éventuellement ses images, consulte les [instructions de nettoyage](studio/README.fr.md#nettoyage). Docker reste installé sauf confirmation séparée dans le terminal sur une installation dédiée compatible.

Les fichiers [AGENTS.md](AGENTS.md) et [guide de traduction](docs/TRANSLATING.fr.md) expliquent comment tester le projet et ajouter une langue.
