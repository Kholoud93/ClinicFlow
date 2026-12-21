// Loaded before every test file (see the "test" script): tests always run as NODE_ENV=test,
// whatever backend/.env says, so the sign-in limit and other test-only switches apply
// on a developer machine as they do in CI.
process.env.NODE_ENV = 'test'
