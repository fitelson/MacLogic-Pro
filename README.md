# MacLogic Pro

An Educational Proof Assistant for learning Natural Deduction, currently hosted [here](https://fitelson.org/ml2).

This software is based on [MacLogic II](https://github.com/imapersonman/MacLogic2-Quasar) by Koissi Adjorlolo.

## Contributors

- [Koissi Adjorlolo](https://github.com/imapersonman)
- [Claude](https://claude.ai/code) (AI pair programmer)
- [Branden Fitelson](https://github.com/fitelson)

![Finished problem](readme_images/finished-problem.png)

## Acknowledgments

This project integrates the [Tree Proof Generator](https://www.umsu.de/trees/) by Wolfgang Schwarz ([GitHub](https://github.com/wo/tpg)) for automatic validity checking and countermodel generation. TPG is licensed under [GPL v3](https://www.gnu.org/licenses/gpl-3.0.html).

## Setup

```bash
npm install       # install dependencies (includes Coastline from GitHub)
npm run dev       # development server (localhost:8080/ml2/)
npm run build     # production build (outputs to ml2/)
```

## Validation

```bash
npm run lint
npm run typecheck
npm test
npm run test:e2e:ci
npm run build
```

The Cypress curriculum suite is intentionally stateful, so `testIsolation` is
disabled in `cypress.config.ts`. TypeScript checks exclude diagnostics emitted
inside the third-party Coastline package while checking the application and
test sources normally.

See [Configuring quasar.config.js](https://v2.quasar.dev/quasar-cli/quasar-conf-js).

## License

[GPL v3](LICENSE)
