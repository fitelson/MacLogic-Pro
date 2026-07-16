/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  testMatch: [
    '**/test/jest/*.test.ts'
  ],
  transformIgnorePatterns: [
    'node_modules/(?!coastline)'
  ],
  transform: {
    '^.+\\.js$': ['babel-jest', {
      presets: [['@babel/preset-env', { targets: { node: 'current' }, modules: 'commonjs' }]]
    }],
    '^.+\\.tsx?$': ['ts-jest', {
      // Full semantic checking is the separate `npm run typecheck` gate.
      // Isolated compilation keeps Jest diagnostics active without importing
      // Coastline's TypeScript-4.4-only semantic errors into every test.
      tsconfig: { isolatedModules: true },
      diagnostics: true
    }]
  }
};
