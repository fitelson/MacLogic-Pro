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
    '^.+\\.tsx?$': ['ts-jest', {
      diagnostics: false
    }]
  }
};
