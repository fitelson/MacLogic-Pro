import { defineConfig } from 'cypress'
import webpackPreprocessor from '@cypress/webpack-preprocessor'
import path from 'node:path'

export default defineConfig({
  video: true,
  screenshotsFolder: 'test/cypress/screenshots',
  videosFolder: 'test/cypress/videos',
  fixturesFolder: 'test/cypress/fixtures',
  e2e: {
    baseUrl: 'http://localhost:8080/ml2/',
    // The generated curriculum suite intentionally carries one app session
    // across nested describes and restarts the proof between examples.
    testIsolation: false,
    specPattern: 'test/cypress/integration/**/*.spec.{js,jsx,ts,tsx}',
    supportFile: 'test/cypress/support/index.ts',
    setupNodeEvents(on) {
      on('file:preprocessor', webpackPreprocessor({
        webpackOptions: {
          resolve: {
            extensions: ['.ts', '.js'],
            alias: {
              src: path.resolve('src'),
              assets: path.resolve('src/assets'),
            },
          },
          module: {
            rules: [{
              test: /\.ts$/,
              use: [{
                loader: 'ts-loader',
                options: {
                  configFile: path.resolve('test/cypress/tsconfig.json'),
                  transpileOnly: true,
                },
              }],
            }],
          },
        },
      }))
    },
  },
})
