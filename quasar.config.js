import { configure } from 'quasar/wrappers';
import webpack from 'webpack';

export default configure(function (ctx) {
  return {
    // preFetch: true,

    // app boot file (/src/boot)
    boot: [],

    css: [
      'app.scss'
    ],

    extras: [
      'roboto-font',
      'material-icons',
    ],

    build: {
      vueRouterMode: 'hash',
      publicPath: '/ml2/',
      distDir: 'ml2',

      devtool: ctx.dev ? 'source-map' : false,

      extendWebpack (cfg) {
        if (ctx.dev) {
          cfg.plugins.push(new webpack.HotModuleReplacementPlugin())
        }
      }
    },

    devServer: {
      port: 8080,
      open: process.env.E2E_TEST !== 'true',
      hot: true
    },

    framework: {
      config: {},
      plugins: []
    },

    animations: [],

    ssr: {
      pwa: false,
      prodPort: 3000,
      maxAge: 1000 * 60 * 60 * 24 * 30,
      middlewares: [
        ctx.prod ? 'compression' : '',
        'render'
      ]
    },

    pwa: {
      workboxPluginMode: 'GenerateSW',
      workboxOptions: {},

      manifest: {
        name: 'MacLogic Pro',
        short_name: 'MacLogic Pro',
        description: 'An Educational Proof Assistant for learning Natural Deduction',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#ffffff',
        theme_color: '#027be3',
        icons: [
          { src: 'icons/icon-128x128.png', sizes: '128x128', type: 'image/png' },
          { src: 'icons/icon-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-256x256.png', sizes: '256x256', type: 'image/png' },
          { src: 'icons/icon-384x384.png', sizes: '384x384', type: 'image/png' },
          { src: 'icons/icon-512x512.png', sizes: '512x512', type: 'image/png' }
        ]
      }
    },

    cordova: {},

    capacitor: {
      hideSplashscreen: true
    },

    electron: {
      bundler: 'packager',
      packager: {},
      builder: {
        appId: 'maclogic'
      },
    }
  }
});
