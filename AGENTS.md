# TLS Studio contributors

This repository is a local, disposable lab. Use synthetic identities and test data. Keep private deployments, account names, host addresses, credentials, project history and raw traces out of commits. Never attach a production network to a test. Keep the web controller on loopback and require the matching Origin for actions.

## Start here

* Read README.md and studio/README.md. Keep the French counterparts in sync. Use relative language links so forks work. See docs/TRANSLATING.md.
* Add each UI message to the JSON files in `studio/locales/`. Use `{{message.key}}` in the static page, `t(key, values)` for plain text and `h(key, values)` in HTML. Keep protocol values, control IDs and confirmation words stable. From `studio/`, run `npm run check:languages` and test a live language switch in the tour, the report and the editor. Adding a translation needs one JSON file and a studio restart.
* Use Node.js 24 with ML-DSA support, OpenSSL 3.5+ and npm. From studio/ run `npm ci --ignore-scripts` and `npm test`. Run `npm run test:docker` when testing container changes with a local Docker engine. Those tests pull images and start real temporary services.
* The topology and plan modules are shared by the editor and server. Validate on the server. Keep imports, the PKI, exports and the WSL and Docker launchers aligned when adding components or files.
* The four-scenario comparison is a series of eight bounded trials. Keep the same topology, chain depths, symmetric cipher, payload and load settings within each pair. A is the classical control. B is the selected configuration. Only compare successful matched pairs from the same batch. Reconnection is a single burst.
* The client counts TLS bytes on the first hop in both directions. Keep login, preparation and workload separate. State what is measured and what is projected. Never treat a broken or partial run as a zero-byte result.
* Keep the bundled example independent of personal environments. Reproduce it with `node example.js` from studio/ and update both language versions of the findings together. Do not copy local history into a fixture.
* The guided tour must not start a deployment, submit a plan or overwrite the user's design. Check pause, keyboard navigation, the bundled example and restoration of the previous report and time window. Use the existing UI counters for any explanations or illustrations.
* Before publishing, review the staged diff and tracked filenames for private data and test both themes, the beginner path, cancellation, reload and report export. Preserve the user's uncommitted changes.
