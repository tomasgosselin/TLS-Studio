# Adding a language

[English home](../README.md) · [Guide en français](TRANSLATING.fr.md)

## Translate the studio

One JSON file adds a language to the entire studio, including the guided tour. There is no separate list of supported languages.

1. Copy [studio/locales/en.json](../studio/locales/en.json) or [fr.json](../studio/locales/fr.json) to `studio/locales/es.json` for Spanish. For a regional variant, a name such as `pt-BR.json` also works.
2. Set `name` to the language’s own name, such as `Español`. Set `locale` to the formatting locale, such as `es-ES`. The filename selects the language, and the locale controls number and date formatting.
3. Translate the values under `messages`. Keep the keys and named variables intact. For example, `"report.clients": "{count} clients"` becomes `"report.clients": "{count} clientes"`. You can move variables to fit the sentence. Use plain text without HTML. Keep the keys in the same order to make reviews easier.
4. From the repository root run `node studio/locales.js`, or run `npm run check:languages` from `studio/`. The checker reports missing and extra keys, empty text, markup and mismatched variables. It cannot judge translation quality. Compare your changes with the source to catch untranslated text.
5. Restart the studio. On WSL, rerun the WSL launcher. For Docker, rebuild with `docker compose up --build`. Refresh the page and select the language in the globe menu.

Missing or incomplete messages fall back to French during development. Invalid JSON or invalid language metadata can keep a pack out of the menu. The strict check must pass before publishing.

## Quick review

* Check the catalog, an empty canvas, a populated design and the help dialogs. Try the dark and light themes at narrow and wide screen sizes.
* Open `#tour`. Toggle TLS and mTLS, choose a quiz answer, then switch languages. Check the same chapter, selected answer and metric remain visible.
* Compare the public example, try a one-second burst and open print preview. Numbers, dates and units should make sense together.
* Keep protocol names, application identifiers, JSON keys, commands and confirmation words such as `EFFACER` unchanged. The selector covers the studio web interface. Terminal messages, raw tool diagnostics and the sample HTTP payload are independent of the UI language.

## Translate the documentation

Copy the English files below using a language suffix like `.es.md`. Link sibling translations at the top of each page using relative links. Update heading links and use the exact button labels from the translated interface. Keep the same anonymous example, measurements and units.

* [README.md](../README.md)
* [studio/README.md](../studio/README.md)
* [docs/tls.md](tls.md)
* [docs/experiment.md](experiment.md)
* [docs/TRANSLATING.md](TRANSLATING.md)
