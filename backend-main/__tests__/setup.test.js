// Simple test to verify test setup works
describe("Test setup", () => {
  test("Jest is working", () => {
    expect(1 + 1).toBe(2);
  });

  test("Environment variables are loaded", () => {
    expect(process.env.NODE_ENV).toBeDefined();
  });
});