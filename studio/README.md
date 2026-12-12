# Running the lab

[English home](../README.md) · [Français](README.fr.md) · [Experiment](../docs/experiment.md) · [TLS primer](../docs/tls.md)

## Language

Use the globe menu to select **Français**, **Deutsch**, **English** or **Nederlands**. The language is stored for this browser and studio address. Switching translates the current view, including the tour, chart labels, units and formatted numbers. JSON files keep the same schema. The command-line launchers and diagnostics from external tools retain their original wording. See [Adding a language](../docs/TRANSLATING.md).

## Guided tour

Turn on **Guided tour** in the header or append `#tour` to the studio address to start at the beginning. Each chapter includes a short glossary under **Key terms**. Select a chapter directly or use **Next** and **Back**.

| Chapter | Try this |
|---|---|
| Path | Select a client, a proxy or the API and find it on your own diagram. |
| Identity | Switch from **Server-only TLS** to **mTLS**. Look for the server’s request for a client certificate. |
| Connections | Compare fresh REST, keep-alive and WebSocket for the same number of messages. **Reconnect** runs one exchange per client. |
| Results | Predict when the extra bytes appear, then check both answers against the bundled measurements. |
| Network | Compare the same number of full connection openings spread over a minute or concentrated into one second. |
| Your test | Check your installation and review the planned workload. Only the launch controls in **Lab** start a test. |

Use **Pause**, Escape or the switch to pause. The current chapter is remembered in the same tab, including on reload. The tour temporarily selects the sample report and restores the previous report and time window when you leave those exercises. It never replaces your design. **Finish** clears progress. Export your own plan before reloading the page.

## A first deployment

Use **Check my setup** to check Node, OpenSSL, tar, Compose and the Docker engine. WSL uses a Linux-side cache under `~/.cache/tls-studio` and history under `~/.local/state/tls-studio` by default. Windows and WSL have independent histories. WSL listens on local port 9191. The native and container launchers use port 9190. Set `STUDIO_PORT` to change it. Keep the studio on loopback.

For Debian, see [Docker Engine](https://docs.docker.com/engine/install/debian/) and [rootless mode](https://docs.docker.com/engine/security/rootless/). The launcher does not install system packages. Check `docker info` and `docker compose version` in the same account that starts the studio. If the engine is unavailable, choose the local model or export a project.

| Controls | Function |
|---|---|
| Lab, Start from scratch, Complete | Start empty, add clients and the echo API, then let the editor fill missing roles. Moving a block changes placement. Its role determines routing. |
| Node.js proxy, Caddy, HAProxy, NGINX | Choose one entry proxy. The Node proxy also works without Docker. |
| OAuth2 Proxy, Keycloak, Redis or Valkey | Test browser-style OIDC with PKCE and a cookie. The session store uses a private Unix socket. The load generator follows redirects and submits forms without rendering a browser. |
| Kong | Optional gateway. With SSO it checks the issuer, signature and expiry of the access token. Without SSO it routes requests. |
| Web frontend, SQLite | Optional page and in-memory counters inside the API process. Dotted links represent local operations. |
| mTLS profile | Set key exchange, signature and chain depth for all links or for one lock. AES-GCM or ChaCha20-Poly1305 is shared across the plan. |

To reproduce a full identity lab, use **Load the SSO lab**, check the diagram and select **Deploy and test**. Each temporary project creates synthetic users, session secrets and distinct certificates for its network links. Some services use local TLS bridges. Communication inside a shared network namespace uses loopback. The studio checks anonymous rejection for SSO and validates both HTTP and WebSocket echoes. The launch journal follows startup, logins, load and cleanup.

## Compare a design

**4 A/B scenarios** runs all four A trials, then all four B trials. A uses X25519 and ECDSA P-256. B uses your link settings. If every active link is already classical, B switches to X25519 + ML-KEM-768 and ML-DSA-65. Both retain chain depths, payload, client count, rate and symmetric cipher. A normal deployment is reused for four modes. Each trial starts new clients and sessions. Single-mode A/B remains available through the switch.

* **Fresh REST** opens a new connection per call.
* **Keep-alive** prepares one connection per client, then reuses it.
* **WebSocket** prepares and upgrades a connection per client.
* **Reconnect** disconnects the prepared sockets and reconnects all clients together for one echo each. Duration and request rate apply to the other modes.

The report pairs only trials from the same campaign. Failed or incomplete pairs are excluded from conclusions. Open **Compare** during or after the run. **Full session** sums login, preparation and workload. The latency p95 is calculated on successful workload echoes. For reproducible timing, repeat runs under comparable load. The local history retains up to 40 trials. Export reports before clearing them. Review plans and local measurements before sharing.

## Capacity

Use **External devices · client certificates** for external devices authenticated by a client certificate and **Applications and services** for software clients. Both use the same mTLS estimate. Enter the number of clients and the number of full connections per client during the chosen window. Set an unused group to zero. The **1 s**, **10 s**, **1 min** and **5 min** shortcuts change only the window length.

Count new full connections in a time window. For each direction multiply the average fresh-request byte difference from the direct API sample by the number of openings and by eight. Divide by the window in seconds and by one million for Mbit/s. Add the result to existing peak usage in that direction. Adjust both example groups. This approximation excludes resumption, transport headers, retransmissions and traffic on other links. Measure actual peaks before choosing equipment.

## Export and servers

**Export** provides a reusable plan and a Compose archive. Extract the archive in an empty folder. Run `sh start.sh` or `start.cmd` to generate keys, boot the services and run the chosen single scenario. This leaves the exported project active. Use `docker compose down --volumes` in that folder and remove its generated private keys when finished. Do not publish private directories, logs or credentials.

The experimental single-host SSH mode accepts a preconfigured OpenSSH alias via `TLS_STUDIO_SSH`. Verify its host key and `docker compose version` first. The runner tunnels the local port to the server. Latency includes the tunnel. A lost session can require manual cleanup on the remote host. The optional external console adapter is disabled by default and requires `TLS_STUDIO_REFERENCE_PORT`.

## Reset

1. **Reset** offers a JSON export, a plan reset, history deletion and a full local lab reset. The confirmation word for deletion is `EFFACER` in every language. While a trial runs, use **Stop** and wait for cleanup first. Full reset also restores the theme and removes marked abandoned local projects of this installation.
2. To remove runtime files, run `reset-wsl.cmd` from Windows, `sh reset-wsl.sh` from WSL, or `node studio/reset-cli.js` for native use. Use the same distribution, port and environment as the launcher. Append `--dry-run` to the shell or Node command for a preview. The terminal stops the matching studio, clears its history and removes its cached runtime or local dependencies. Keep the source folder for a future reinstall. For the containerized studio use `docker compose down --volumes` from the repository root.
3. Press Enter to **keep Docker**. Type `IMAGES` only if you also want to remove the lab’s pinned image references with no associated container. Other projects may download these again. No global pruning is performed.
4. Only a dedicated Debian Docker CE rootless installation supports optional package removal. The CLI asks for `DOCKER`, then `DESINSTALLER` after prerequisite checks, followed by the package manager confirmation. Packages are system-wide. Shared installations, Docker Desktop, remaining containers, custom networks, volumes or images require manual review. Docker data directories, APT sources, other users, exports and remote servers remain outside the reset.

## Verify

From `studio/` run `npm ci --ignore-scripts`, then `npm test`. Use `npm run test:docker` for real temporary Compose labs. Set `OPENSSL_BIN` if needed. The sample generator is documented in [the experiment](../docs/experiment.md).
