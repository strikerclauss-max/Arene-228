# Contributing to Arène 228

Thank you for your interest in contributing to Arène 228! This project is built for grassroots gaming communities that need lightweight, mobile-first tools for running tournaments.

## How to Contribute

1. **Fork the repository** and create a descriptive branch from `main`.
2. **Keep changes focused**: avoid mixing unrelated refactors with feature work or bug fixes.
3. **Write or update tests**: pure tournament logic lives in `src/domain/` and should be covered by unit tests (`*.test.ts`).
4. **Run checks before opening a pull request**:

   ```bash
   npm run lint
   npm test
   npx eslint firestore.rules
   npm run build
   ```

5. **Open a pull request** explaining what changed, why it matters, and how you tested it. For UI changes, include desktop and mobile screenshots (light and dark mode when relevant).

## Reporting Issues

When opening an issue, please include:
- Steps to reproduce the behavior
- Expected vs. actual result
- Device type / screen size and browser name

## Code Style & Guidelines

- Use TypeScript with strict, readable types.
- Keep UI text localized in `src/i18n/` and avoid hardcoding technical terms in user-facing screens.
- Preserve accessibility: minimum 44px touch targets, at least 4.5:1 text contrast, explicit text labels for statuses, and `prefers-reduced-motion` support.
- Display monetary values in **FCFA** without decimals.

## License

By contributing to Arène 228, you agree that your contributions will be licensed under the [MIT License](LICENSE).
