# MacLogic Pro

An Educational Proof Assistant for learning Natural Deduction, currently hosted [here](fitelson.org/ml2).

This software is based on [MacLogic](http://fitelson.org/maclogic.htm).

## Contributors

- [Koissi Adjorlolo](https://github.com/imapersonman)
- [Claude](https://claude.ai/code) (AI pair programmer)
- [Branden Fitelson](https://github.com/fitelson)

![Finished problem](readme_images/finished-problem.png)

## Acknowledgments

This project integrates the [Tree Proof Generator](https://www.umsu.de/trees/) by Wolfgang Schwarz ([GitHub](https://github.com/wo/tpg)) for automatic validity checking and countermodel generation. TPG is licensed under [GPL v3](https://www.gnu.org/licenses/gpl-3.0.html).

## Install the dependencies
```bash
npm install
```

### Add [Coastline](https://github.com/imapersonman/coastline) as a local dependency

```bash
cd ../path/to/place/coastline
git clone https://github.com/imapersonman/coastline.git
npm install --save ../path/to/place/coastline
```

### Start the app in development mode (hot-code reloading, error reporting, etc.)
```bash
quasar dev
```

### Build the app for production
```bash
quasar build
```

### Customize the configuration
See [Configuring quasar.conf.js](https://v2.quasar.dev/quasar-cli/quasar-conf-js).