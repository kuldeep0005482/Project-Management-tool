module.exports = {
  testEnvironment: "node",
  testMatch: ["**/__tests__/**/*.test.js", "**/*.test.js"],
  collectCoverageFrom: [
    "controllers/**/*.js",
    "models/**/*.js",
    "middleware/**/*.js",
    "routes/**/*.js",
    "rag/**/*.js",
    "!rag/eval/**",
  ],
  coverageDirectory: "coverage",
  testTimeout: 10000,
  setupFilesAfterEnv: [],
  modulePathIgnorePatterns: [
    "<rootDir>/.apnaGit",
    "<rootDir>/.apnaGitRemote",
    "<rootDir>/rag_data",
    "<rootDir>/node_modules",
  ],
  transformIgnorePatterns: [
    "/node_modules/",
  ],
  verbose: true,
};