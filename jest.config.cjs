module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  // Run tests as ES modules, like the app itself. Prisma's generated client
  // only works as an ES module. Needs node --experimental-vm-modules (see
  // the "test" script in package.json).
  extensionsToTreatAsEsm: [".ts"],
  transform: {
    "^.+\\.ts$": ["ts-jest", { useESM: true }],
  },
  // Lets "./file.js" imports find "./file.ts".
  moduleNameMapper: { "^(\\.{1,2}/.*)\\.js$": "$1" },
  // Once before all tests: create and migrate the test database.
  globalSetup: "<rootDir>/tests/setup/global-setup.ts",
  // Before each test file: point the app at the test database.
  setupFiles: ["<rootDir>/tests/setup/use-test-database.ts"],
};
