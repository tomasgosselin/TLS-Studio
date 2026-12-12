# Why do 90 messages sometimes cost almost 3 MB?

[English home](../README.md) · [Français](experiment.fr.md) · [TLS primer](tls.md) · [Aggregate data](../studio/example.json)

Imagine a small app that sends the same 256-byte reading 90 times. Does switching the certificate and key exchange make every reading bigger? We ran a direct client-to-API experiment to separate the cost of opening the channel from the cost of using it.

## Reproduce the experiment

From `studio/`, run `npm ci --ignore-scripts` followed by `node example.js` with Node.js 24 and OpenSSL 3.5+. This replaces `example.json` only after all 64 trials pass. Restart the studio. Under **Comparateur**, select the public sample. The generator and echo API run on one machine. No proxy, login, database or external host is involved.

There are 12 clients, 30 requests per second in total for 3 seconds, and a 256-byte binary payload. Reconnection instead sends one echo on each of 12 simultaneous new connections. The matrix covers two symmetric ciphers, two chain depths, two signature choices, two key exchanges and four traffic patterns. The recorded run verified 4,512 echoes.

## A controlled comparison

Each column counts TLS bytes sent and received. Both sides use mutual authentication, TLS 1.3, AES-128-GCM and short chains. A uses X25519 and ECDSA P-256. B uses X25519 + ML-KEM-768 and ML-DSA-65. Each trial starts new clients. There is no session resumption.

| Workload | Setup A | Setup B | Workload A | Workload B | Full handshakes during workload per profile |
|---|---:|---:|---:|---:|---:|
| Fresh REST | 0 | 0 | 362,331 | 2,992,950 | 90 |
| Keep-alive | 48,147 | 398,892 | 77,400 | 77,400 | 0 |
| WebSocket | 41,862 | 392,616 | 51,120 | 51,120 | 0 |
| Reconnect | 41,874 | 392,616 | 48,692 | 399,432 | 12 |

**Fresh REST.** The extra 2,630,619 bytes amount to about 29,229 additional bytes per completed request in this setup. Every request starts a new connection. The measured figure includes TLS records, authentication and the HTTP exchange. It is not a universal certificate size.

**Keep-alive and WebSocket.** The workload bytes match exactly in the two profiles. Setup still changes. For example, the complete keep-alive trial totals 125,547 bytes in A and 476,292 in B. A longer session spreads the opening cost across more requests.

**Reconnect.** Reopening all 12 channels concentrates the overhead into a short interval. A steady average can hide this burst. Count reconnects per window in each direction before projecting a link requirement.

Explore key exchange and signature independently in the comparator. For fresh REST in this sample, changing only the key exchange gives 566,016 bytes and changing only the signature gives 2,789,010 bytes. The signature-related costs dominate this particular run. A different TLS stack or chain can change the result.

## Limits

Local latency includes scheduling on the same host. TLS counters exclude TCP, IP, Ethernet, retransmissions and traffic beyond the first service. Setup includes a warm-up echo for keep-alive and the HTTP upgrade for WebSocket. Reconnection first establishes the sockets to be disconnected. Compare each scenario with its own control. Repeated runs can differ, especially in timing and encoded signature lengths.
