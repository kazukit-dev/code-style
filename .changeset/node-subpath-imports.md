---
"@kazukit/oxfmt-config": patch
---

Support oxfmt 0.83 in `peerDependencies`.

oxfmt 0.83 no longer lets `**` in `node:**` match across `/`, so subpath
imports such as `node:assert/strict` dropped out of the Node.js built-in
group and were sorted with external packages. The group now matches
`node:*` and `node:*/**`, which sorts the same way on every supported oxfmt
version.
