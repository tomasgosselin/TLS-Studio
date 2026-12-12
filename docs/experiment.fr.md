# Comment 90 messages peuvent-ils coûter presque 3 Mo ?

[Accueil](../README.fr.md) · [English](experiment.md) · [Comprendre TLS](tls.fr.md) · [Données agrégées](../studio/example.json)

Imaginons une application qui transmet 90 fois un relevé de 256 octets. Changer les certificats et l’échange de clés fait-il grossir chaque relevé ? Nous avons relié le générateur directement à une API pour séparer le coût d’ouverture du canal de son utilisation.

## Reproduire l’expérience

Depuis `studio/`, exécute `npm ci --ignore-scripts`, puis `node example.js` avec Node.js 24 et OpenSSL 3.5+. Le script remplace `example.json` après validation des 64 essais. Relance le studio et choisis l’exemple public dans **Comparateur**. Le générateur et l’API d’écho tournent sur une seule machine, sans proxy, compte utilisateur, base de données ou serveur externe.

L’essai utilise 12 clients, 30 requêtes par seconde au total pendant 3 secondes et une charge binaire de 256 octets. Le scénario Reconnexion envoie un écho par client sur 12 nouvelles connexions simultanées. La matrice croise deux chiffrements, deux profondeurs de chaîne, deux signatures, deux échanges de clés et quatre scénarios. La campagne publiée a vérifié 4 512 échos.

## Une comparaison à paramètres constants

Les volumes additionnent les octets TLS émis et reçus. Les deux profils utilisent mTLS 1.3, AES-128-GCM et des chaînes courtes. A utilise X25519 et ECDSA P-256. B utilise X25519 + ML-KEM-768 et ML-DSA-65. Chaque essai ouvre de nouvelles connexions, sans reprise de session.

| Scénario | Préparation A | Préparation B | Charge A | Charge B | Négociations en charge par profil |
|---|---:|---:|---:|---:|---:|
| REST pur | 0 | 0 | 362 331 | 2 992 950 | 90 |
| Keep-alive | 48 147 | 398 892 | 77 400 | 77 400 | 0 |
| WebSocket | 41 862 | 392 616 | 51 120 | 51 120 | 0 |
| Reconnexion | 41 874 | 392 616 | 48 692 | 399 432 | 12 |

**REST pur.** Le surcoût de 2 630 619 octets correspond à environ 29 229 octets supplémentaires par requête réussie dans cette expérience. Chaque appel ouvre une nouvelle connexion. La mesure inclut les enregistrements TLS, l’authentification et l’échange HTTP. Ce chiffre dépend donc de bien plus que la taille du certificat.

**Keep-alive et WebSocket.** Le volume en charge est exactement le même entre les deux profils. La préparation change. Une session keep-alive complète représente ici 125 547 octets en A et 476 292 en B. Plus elle dure, plus le coût d’ouverture se répartit sur de nombreux appels.

**Reconnexion.** Rouvrir les 12 canaux concentre le surcoût sur un intervalle court. Une moyenne stable peut masquer cette pointe. Compte les reconnexions par fenêtre de temps et mesure les deux sens avant de dimensionner un lien.

Le comparateur permet d’isoler l’échange de clés et la signature. En REST pur, changer uniquement l’échange de clés donne 566 016 octets. Changer uniquement la signature donne 2 789 010 octets. Le coût lié aux signatures domine cette série. Une autre bibliothèque TLS ou une autre chaîne peut modifier le résultat.

## Limites

La latence inclut l’ordonnancement sur la machine locale. Les compteurs TLS excluent TCP, IP, Ethernet, les retransmissions et les flux au-delà du premier service. La préparation comprend un écho initial en keep-alive et le passage de HTTP à WebSocket. Le scénario Reconnexion commence par établir les connexions à couper. Compare chaque scénario à son propre témoin. Les timings et la longueur des signatures encodées peuvent varier entre essais.
