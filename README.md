# TLS Studio

**English** · [Français](README.fr.md) · [Lab guide](studio/README.md) · [Read the experiment](docs/experiment.md) · [TLS and mTLS explained](docs/tls.md)

Build a small HTTPS network, run it locally and measure how much a new connection costs. Compare classic TLS 1.3 with a hybrid key exchange and post-quantum signatures. Choose **Français**, **Deutsch**, **English** or **Nederlands** from the globe menu in the header. The studio starts in French and remembers your selection in this browser. You can switch during the tour or a live test.

**New to TLS?** After launching the studio, turn on **Guided tour** in the header. [Six short, interactive steps](studio/README.md#guided-tour) take you from a single request to a network capacity estimate. Explore measured examples without Docker or a deployment.

## Start in a few minutes

Download the repository using **Code → Download ZIP** and extract it. Open the folder, launch the studio and follow the local address printed in the terminal. Keep that terminal open.

| Environment | Launch | What you need |
|---|---|---|
| Windows with WSL 2 | Double-click `studio-wsl.cmd` or run `.\studio-wsl.cmd Debian` | Linux distribution with OpenSSL 3.5+, curl, tar, gzip and sha256sum. The launcher can fetch a verified Node.js runtime. |
| WSL terminal | `sh studio-wsl.sh` | Same Linux prerequisites |
| Windows | `studio.cmd` | Node.js 24, npm, tar and OpenSSL 3.5+ |
| Linux or macOS | `sh studio.sh` | Node.js 24, npm, tar and OpenSSL 3.5+ |
| Docker only | `docker compose up --build` | Open the local studio on port 9190. This container runs lightweight labs and exports Compose projects. |

1. Select **Check my setup** to check the local tools. The default **Starter** plan works without Docker.
2. Drag components onto the canvas or click their names. Select **Complete** to add missing dependencies. A padlock edits a specific mTLS link.
3. Select **4 A/B scenarios** to compare fresh REST connections, HTTP keep-alive, WebSocket and a simultaneous reconnection burst. Each profile gets a clean deployment. Each trial starts new sessions.
4. Open **Compare** to switch between workload bytes, complete-session bytes, setup, SSO, handshake count and p95 latency. Save JSON or print the report to PDF. **Learn TLS** walks through the handshake.

For an identity lab, run the studio directly on a machine with a Linux Docker engine and Compose, then select **Load the SSO lab**. The first run downloads pinned images. You can also export the chosen design as a standalone Compose project.

## What changes when you reuse a connection?

The [bundled experiment](docs/experiment.md) connects directly to a temporary echo API. With 90 messages, the two selected profiles used 362,331 and 2,992,950 TLS bytes for fresh REST connections. Once the WebSockets were open, both used 51,120 bytes for the same workload. Setup costs are reported separately.

Only first-hop TLS bytes are counted. The result depends on the certificates, software and workload. Use your own connection rate and peak utilization for [capacity planning](studio/README.md#capacity).

## Reset and contribute

**Reset** restores the plan or erases this studio’s history after confirmation. For the local runtime and optional image removal, see [cleanup instructions](studio/README.md#reset). Docker stays installed unless separately confirmed in a terminal on a supported dedicated system.

See [AGENTS.md](AGENTS.md) for development and test instructions and [the translation guide](docs/TRANSLATING.md) for additional languages.
