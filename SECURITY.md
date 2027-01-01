# Security Policy

## Supported versions

| Version | Supported |
|---|---|
| default branch (`main`) | yes |
| latest 0.x minor | yes |
| anything else | no |

Security fixes ship in a patch release of the latest minor version.

## Reporting a vulnerability

Please report privately, not in a public issue: open a private security advisory at
<https://github.com/Avarok-Cybersecurity/contourist/security/advisories/new>.

Include the contourist version or commit, the Rust version, and a minimal program that shows
the problem. Expect an acknowledgement within a few days. Fixes are developed privately and
disclosed with the patched release, crediting the reporter unless you prefer otherwise.

## Threat model

contourist traces untrusted images into SVG. Its Rust core performs no I/O and forbids `unsafe`
code, including the readers of PNG and JPEG files; Node's zlib inflates PNG data, to no more bytes
than the image needs. Other formats, and files those readers decline, go to Jimp if it is installed.

**In scope:**

- memory unsafety of any kind, including in a dependency we rely on;
- a crash, abort or exception other than those potrace 2.1.8 raises for the same input
  (docs/spec/06-edge-cases.md), and any hang;
- unbounded memory growth or super-linear time for a given image size;
- SVG output containing anything other than the path data, sizes and colours the options produce.

**Out of scope:**

- Vulnerabilities in Jimp or its decoders; report those upstream. Jimp stays on 0.14, the version
  potrace uses, because identical pixels are part of the interface. URL inputs are fetched by
  contourist with Node's `fetch`, so Jimp 0.14's URL loader and its phin dependency are never called
  (phin GHSA-x565-32qp-m3vf: headers resent after a redirect).
- Behaviour that matches potrace 2.1.8 and is documented in `docs/COMPAT.md`.
- The `color` and `background` option strings are written into the SVG unchanged, as potrace does.
  Applications must not pass untrusted strings there.
