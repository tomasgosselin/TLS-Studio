# TLS and mTLS in one request

[English home](../README.md) · [Français](tls.fr.md) · [Try the experiment](experiment.md)

HTTPS carries HTTP over a protected connection. A full, certificate-based TLS 1.3 handshake with ephemeral key exchange has three jobs. The peers agree on keys, prove identities and check that the negotiated messages were not altered.

1. **ClientHello and ServerHello.** The client offers algorithms and key shares. The server chooses compatible settings and sends its contribution. Both derive keys for the remaining handshake messages.
2. **Server identity.** The server presents a certificate chain. A certificate binds a public key to an identity. The client checks the intended name, validity, usage and trust chain. The server signs a proof tied to the handshake using its private key.
3. **Client identity with mTLS.** The server also asks for a certificate. The client presents its chain and signs its own proof. Private keys stay with their owners. Each side checks a Finished message that authenticates the handshake transcript.
4. **Application traffic.** Symmetric encryption protects requests and responses with separate traffic keys. The certificate chain need not travel with every message. The application still decides what an authenticated peer may do.

A client certificate and an end-user sign-in serve different purposes. An application may require both. A proxy terminating TLS starts an independent connection to its next hop. Each connection has its own cost. For the precise message order open **Comprendre TLS** or read [RFC 8446](https://www.rfc-editor.org/rfc/rfc8446#section-2).

## What changes in a hybrid test?

[ML-KEM](https://csrc.nist.gov/pubs/fips/203/final) contributes to establishing a secret alongside X25519. [ML-DSA](https://csrc.nist.gov/pubs/fips/204/final) supplies digital signatures. They can be varied independently. Bigger public keys, signatures and key-exchange messages affect connection setup. AES-GCM or ChaCha20-Poly1305 still protects the payload. Compare workload and whole-session traffic to see both effects.
