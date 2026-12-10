# Stockfish 19 Lite single-thread WASM

The two unmodified binaries next to this document come from Nathan Rugg’s stockfish.js npm distribution, version 19.0.1, tag v19.0.1, source commit 0d5dd7944f88c817c07a26bc4fb1905d5f9c46d6.

- [Complete corresponding source, build system and build instructions at the exact revision](https://github.com/nmrugg/stockfish.js/tree/0d5dd7944f88c817c07a26bc4fb1905d5f9c46d6)
- [Download the corresponding source archive](https://github.com/nmrugg/stockfish.js/archive/0d5dd7944f88c817c07a26bc4fb1905d5f9c46d6.tar.gz)
- [Original package](https://www.npmjs.com/package/stockfish/v/19.0.1) and [upstream Stockfish](https://stockfishchess.org/)
- [License, GPL v3](./COPYING.txt) and [upstream credits and build instructions](./UPSTREAM.md)

After installing the upstream build prerequisites including Emscripten 6.0.9, check out this revision and run `npm run build-single-lite`. The single-threaded distribution embeds its Lite neural network. This website loads it on the player's device through the UCI protocol. The network and search engine are supplied by their upstream authors. No personal game history or device identifiers are sent to any analysis service.

| Asset | SHA-256 |
|---|---|
| stockfish-19-lite-single.js | ccb130d7ff29408531c47d859a49f91d59d4f482d05a53eb1a3231a4f624c91a |
| stockfish-19-lite-single.wasm | ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de |
