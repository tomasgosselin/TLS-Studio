# Ajouter une langue

[Accueil](../README.fr.md) · [English guide](TRANSLATING.md)

## Traduire le studio

Un seul fichier JSON suffit pour ajouter une langue à toute l’interface, didacticiel compris. Le studio découvre les fichiers au démarrage.

1. Copie [studio/locales/fr.json](../studio/locales/fr.json) ou [en.json](../studio/locales/en.json) vers `studio/locales/es.json` pour l’espagnol. Une variante régionale comme `pt-BR.json` fonctionne aussi.
2. Dans `name`, écris le nom de la langue dans cette langue, par exemple `Español`. Dans `locale`, indique la convention de formatage, par exemple `es-ES`. Le nom du fichier identifie la langue et le champ `locale` règle l’affichage des dates et des nombres.
3. Traduis les textes à droite des clés dans `messages`. Par exemple, `"report.clients": "{count} clients"` devient `"report.clients": "{count} clientes"`. Conserve les clés et les variables entre accolades. Tu peux déplacer les variables pour respecter la grammaire. Utilise du texte simple sans HTML. Garde l’ordre des clés pour faciliter la relecture.
4. À la racine du dépôt, lance `node studio/locales.js`, ou depuis `studio/`, lance `npm run check:languages`. La vérification signale les clés manquantes ou en trop, les textes vides, les balises et les variables incompatibles. Relis les textes pour détecter les phrases oubliées.
5. Redémarre le studio. Sous WSL, relance le script WSL. Sous Docker, reconstruis avec `docker compose up --build`. Actualise la page et choisis la langue dans le menu avec le globe.

Pendant la traduction, les messages manquants ou incomplets s’affichent en français. Un JSON invalide ou des métadonnées de langue incorrectes peuvent empêcher l’affichage de la langue dans le menu. Vérifie le fichier avant de publier.

## Vérification rapide

* Regarde le catalogue, le plan vide, un plan avec des composants et les fenêtres d’aide. Essaie les thèmes clair et sombre sur un écran large puis étroit.
* Ouvre `#didacticiel`. Alterne TLS et mTLS, choisis une réponse au quiz et change de langue. Vérifie que le chapitre, la réponse et l’indicateur restent sélectionnés.
* Compare l’exemple public, simule une vague d’une seconde et vérifie l’aperçu avant impression. Relis les nombres, dates et unités.
* Conserve les noms de protocoles, les identifiants, les clés JSON, les commandes et les mots de confirmation comme `EFFACER`. Le sélecteur concerne l’interface web du studio. Le terminal, les messages bruts des outils externes et le contenu HTTP du banc sont indépendants de la langue affichée.

## Traduire la documentation

Copie les fichiers ci-dessous avec un suffixe correspondant à la langue, par exemple `.es.md`. En haut de chaque page, relie les traductions par des liens relatifs. Adapte les liens vers les titres et reprends les libellés exacts de l’interface traduite. Conserve le même exemple anonyme, les mesures et leurs unités.

* [README.fr.md](../README.fr.md)
* [studio/README.fr.md](../studio/README.fr.md)
* [docs/tls.fr.md](tls.fr.md)
* [docs/experiment.fr.md](experiment.fr.md)
* [docs/TRANSLATING.fr.md](TRANSLATING.fr.md)
