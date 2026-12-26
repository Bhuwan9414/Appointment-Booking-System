const shared = {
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
};

module.exports = {
  // Only integration tests need PostgreSQL.
  projects: [
    { ...shared, displayName: "unit", testMatch: ["<rootDir>/tests/unit/**/*.test.ts"] },
    {
      ...shared,
      displayName: "integration",
      testMatch: ["<rootDir>/tests/integration/**/*.test.ts"],
      globalSetup: "<rootDir>/tests/setup/global-setup.ts",
      setupFiles: ["<rootDir>/tests/setup/use-test-database.ts"],
    },
  ],
};
