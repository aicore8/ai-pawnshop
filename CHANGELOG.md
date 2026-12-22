# Changelog

## [0.2.1](https://github.com/aicore8/ai-pawnshop/compare/v0.2.0...v0.2.1) (2026-12-22)


### Documentation

* menus, prompts and progress come from ai-lib ([10773f0](https://github.com/aicore8/ai-pawnshop/commit/10773f05509596e42abe4abda4eea589ffbffaac))
* **rules:** match the note to the current code ([8bc09b6](https://github.com/aicore8/ai-pawnshop/commit/8bc09b6947cdb27fb8f12e5dfa9d01fd3f0a00ba))

## [0.2.0](https://github.com/aicore8/ai-pawnshop/compare/v0.1.6...v0.2.0) (2026-11-28)


### New Features

* opening hours and melting ([6f1d96b](https://github.com/aicore8/ai-pawnshop/commit/6f1d96ba9c8d0af767c5686ffe8196bf90d789b9))


### Bug Fixes

* melt and collect read the batch list again after their waits ([8a9690f](https://github.com/aicore8/ai-pawnshop/commit/8a9690fd7a3a9f2d06105fd6fead989c5c0eacd1))
* melt stores the batch after the inventory write, collect gives outputs after the batch removal is saved ([adb8d80](https://github.com/aicore8/ai-pawnshop/commit/adb8d80ddc97039f3564fd28562a4589f1fff3f8))
* **melt:** crash may lose a batch but never duplicate it, 1/s rate, logged rollback ([3a941c6](https://github.com/aicore8/ai-pawnshop/commit/3a941c6345cc8a518a088b9030b490da58672dfa))
* **melt:** refuse an item whose results the inventory does not know ([aff492c](https://github.com/aicore8/ai-pawnshop/commit/aff492c4066505943c2518733676ca85f0c208d3))
* **melt:** save at once, collect batches of deleted shops, hand a batch over whole or not at all ([79e8947](https://github.com/aicore8/ai-pawnshop/commit/79e89470423c5c783342f77cc53cdc9a27507976))
* **melt:** save the batch once the inventory has written the taken items ([f8a7db7](https://github.com/aicore8/ai-pawnshop/commit/f8a7db7ac5eaacba47a7f8abac8a2318fc179060))
* **melt:** write the inventory before the batch, the batch removal before the outputs ([aa2e7fa](https://github.com/aicore8/ai-pawnshop/commit/aa2e7fafaded2a3ce74f679f64d089ada31a8348))


### Documentation

* **melt:** state the remaining crash window ([003957d](https://github.com/aicore8/ai-pawnshop/commit/003957d1df091456449b79c2a9ed83fb47d2e6e5))

## [0.1.6](https://github.com/aicore8/ai-pawnshop/compare/v0.1.5...v0.1.6) (2026-11-18)


### Miscellaneous Chores

* rename aifivem to aicore8 (aicore8.com, github.com/aicore8, [@aicore8](https://github.com/aicore8) npm scope) ([5570882](https://github.com/aicore8/ai-pawnshop/commit/5570882d64691162a084a0d95cb8ab7cd1096c20))

## [0.1.5](https://github.com/aicore8/ai-pawnshop/compare/v0.1.4...v0.1.5) (2026-11-02)


### Documentation

* install from the release zip ([63a2496](https://github.com/aicore8/ai-pawnshop/commit/63a2496d8b9c5a71f18df1bed882cdf2c7548285))


### Miscellaneous Chores

* build files are no longer in git, the release zip carries them ([59ee422](https://github.com/aicore8/ai-pawnshop/commit/59ee422693c2e2155aea7da1b1cc53d9aa953187))

## [0.1.4](https://github.com/aicore8/ai-pawnshop/compare/v0.1.3...v0.1.4) (2026-11-02)


### Code Refactoring

* import the shared packages from [@aicore8](https://github.com/aicore8) ([8694ba2](https://github.com/aicore8/ai-pawnshop/commit/8694ba204fea41141e52f342dbb08781d01c6867))

## [0.1.3](https://github.com/aicore8/ai-pawnshop/compare/v0.1.2...v0.1.3) (2026-11-01)


### Code Refactoring

* feature folders, side entries that only import, panel schema per tab ([f0e1678](https://github.com/aicore8/ai-pawnshop/commit/f0e167845ba694e4632e2c5eb189ca236e4e75b6))

## [0.1.2](https://github.com/aicore8/ai-pawnshop/compare/v0.1.1...v0.1.2) (2026-10-31)


### Miscellaneous Chores

* rebuild with the current lib ([0d87af0](https://github.com/aicore8/ai-pawnshop/commit/0d87af076c94a9410a8f879e14d1daf7fd88abc9))

## [0.1.1](https://github.com/aicore8/ai-pawnshop/compare/v0.1.0...v0.1.1) (2026-10-31)


### Miscellaneous Chores

* rebuild with the current lib ([57a4549](https://github.com/aicore8/ai-pawnshop/commit/57a45493abcea3fa2e10df9f899f6baafe5911a2))
* rebuild with the current lib ([55ca971](https://github.com/aicore8/ai-pawnshop/commit/55ca9714c19bdd8c35529e0b347da22b57659787))
* rebuild with the current lib ([d0afdf2](https://github.com/aicore8/ai-pawnshop/commit/d0afdf28156410d006c88afeb413e412fbf35d1e))
* rebuild with the current lib ([af229ce](https://github.com/aicore8/ai-pawnshop/commit/af229ce73521f27afd7f5aad15558451be28fabb))
* rebuild with the current lib ([8bbe8d7](https://github.com/aicore8/ai-pawnshop/commit/8bbe8d7d8bca307db760fc87926c3330a16b01bf))
* rebuild with the current lib ([97a338a](https://github.com/aicore8/ai-pawnshop/commit/97a338a600457ae15f6804f7fce98a850208bbb2))
