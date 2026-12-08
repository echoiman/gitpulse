# Contributing to GitPulse

Thank you for your interest in contributing to GitPulse!

## Getting Started

1. Fork the repository and clone it locally.
2. Ensure you have Node.js 18+ and `git` installed.
3. Run the test suite:

```bash
npm test
```

## Making Changes

- Keep runtime dependencies at zero — rely only on built-in Node.js modules and `git`.
- Add or update unit/integration tests in `test/` for any new feature or bug fix.
- Follow Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`) in your commit messages.
- Make sure `npm test` passes before opening a pull request.
