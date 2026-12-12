# TLS et mTLS le temps d’une requête

[Accueil](../README.fr.md) · [English](tls.md) · [Essayer le banc](experiment.fr.md)

HTTPS transporte HTTP sur une connexion protégée. Une négociation complète TLS 1.3 avec certificats et échange de clés éphémères sert à établir des clés, prouver les identités et vérifier l’intégrité des messages négociés.

1. **ClientHello et ServerHello.** Le client propose des algorithmes et des contributions à l’échange de clés. Le serveur choisit les paramètres compatibles et apporte sa contribution. Les deux côtés dérivent les clés qui protègent la suite de la négociation.
2. **Identité du serveur.** Le serveur présente une chaîne de certificats. Un certificat associe une clé publique à une identité. Le client vérifie le nom attendu, la validité, les usages et la chaîne de confiance. Le serveur signe une preuve liée à la négociation avec sa clé privée.
3. **Identité du client en mTLS.** Le serveur demande aussi un certificat. Le client présente sa chaîne et signe sa propre preuve. Les clés privées restent chez leurs détenteurs. Chacun vérifie un message Finished qui authentifie la transcription de la négociation.
4. **Trafic applicatif.** Le chiffrement symétrique sécurise requêtes et réponses avec des clés de trafic distinctes. La chaîne de certificats n’accompagne pas chaque message. L’application décide ensuite des droits du participant authentifié.

Un certificat client et une connexion utilisateur ont des rôles différents. Une application peut exiger les deux. Un proxy qui termine TLS ouvre un canal indépendant vers le service suivant. Chaque canal a son propre coût. Pour voir l’ordre exact des messages, ouvre **Comprendre TLS** ou consulte la [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446#section-2).

## Que change le profil hybride ?

[ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) contribue à l’établissement du secret aux côtés de X25519. [ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) fournit les signatures numériques. Tu peux modifier ces deux paramètres séparément. La taille des clés publiques, des signatures et des messages de négociation influence l’ouverture du canal. AES-GCM ou ChaCha20-Poly1305 protège ensuite les données. Compare la charge seule et la session complète pour visualiser les deux effets.
