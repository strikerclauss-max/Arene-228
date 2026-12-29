# Arène 228

[![Live Demo](https://img.shields.io/badge/Live%20Demo-arene--228.vercel.app-2563EB?style=flat-square)](https://arene-228.vercel.app/)
[![MIT License](https://img.shields.io/badge/License-MIT-34D399?style=flat-square)](LICENSE)
[![Tests Passing](https://img.shields.io/badge/Tests-Passing-34D399?style=flat-square)](#running-tests--security-rules-checks)

A lightweight, mobile-friendly e-sports tournament manager for organizing competitions, generating brackets, tracking group standings, exporting match sheets, and validating results in real time.

## Features

- **Dark-Mode E-Sports Stadium UI**: Crisp high-contrast dark theme designed mobile-first with large touch targets, tabular scores, clear status indicators, and accessible color contrast.
- **Bilingual Interface (EN / FR)**: Instant language switcher in the navigation bar allowing international users to browse in English while local organizers operate in French.
- **Data Export (CSV & JSON)**: One-click download directly from any tournament page for **Standings (CSV)**, **Match Sheet (CSV)** with formula-injection protection, and **Full Backup (JSON)**.
- **Multiple Tournament Formats**: Supports Single Elimination (with optional third-place match), Double Elimination, Round Robin, Swiss System (with Buchholz and Sonneborn-Berger tiebreakers), GSL 4-player Groups, and configurable Battle Royale formats.
- **Participant Lifecycle & Seeding**: Handles registration, automatic waitlists, check-in windows, manual or competitive seeding, row/global locks, shuffling respecting locks, and multi-step undo.
- **Real-Time Match Room**: Includes ready-checks, game codes, map/choice veto bans, score reporting with optional `https://` proof links, automatic dispute detection, match chat, and organizer intervention requests.
- **Organizer Control Room**: Manage disputes, reschedule matches, swap sides, flag absences, update support tickets, and maintain a resolution log.
- **Organizer Spaces & Analytics**: Create dedicated spaces with custom colors, sponsor links, live participation statistics (check-in rate, forfeits, disputes, unique and returning players), and a chrome-free read-only embed link (`?view=tournaments&tournament=<id>&embed=1`).
- **Seasonal Elo Rankings (Ladders)**: Track ongoing community ladders starting at 1000 Elo (K = 32) with game filters, close-opponent suggestions, match recording, and season resets with archiving.
- **Accounts & Privacy**: Google Sign-In via Firebase Authentication with separate public player profiles and private account details.
- **Mobile-First & Offline Ready**: Built as a Progressive Web App (PWA) with install support, offline status indicator, and responsive mobile/desktop navigation.
- **Currency Formatting**: Displays prize pool and entry text in FCFA (integers, no decimals). Online payment processing is marked as coming soon.

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React
- **Backend & Auth**: Firebase Authentication (Google Sign-In) and Cloud Firestore
- **Offline / PWA**: `vite-plugin-pwa` with Web App Manifest and Workbox caching
- **Testing**: Node.js built-in test runner (`node:test`) via `tsx`

## Project Structure

```text
├── public/                 # Static icons and PWA assets
├── src/
│   ├── components/         # App shell, brackets, export menu, match room, seeding, modals
│   ├── data/               # Supported games catalog
│   ├── domain/             # Pure tournament logic, formats, Elo, stats, CSV/JSON export, and unit tests
│   ├── firebase/           # Firebase initialization and Firestore service modules
│   ├── hooks/              # Online status and PWA install hooks
│   ├── i18n/               # Bilingual UI dictionaries (EN / FR) and locale context
│   └── views/              # Home, Tournaments, Detail, Rankings, Spaces, Organizers, Payments, Profile
├── firestore.rules         # Cloud Firestore security rules
├── index.html              # Application entry HTML and metadata
├── package.json            # Scripts and dependencies
└── vite.config.ts          # Vite and PWA configuration
```

## Getting Started

### Prerequisites

- Node.js 20 or newer (recommended)
- npm
- A Firebase project with **Authentication (Google provider)** and **Cloud Firestore** enabled

### Local Setup

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure Firebase**

   Ensure `firebase-applet-config.json` in the project root contains your Firebase web configuration, including `firestoreDatabaseId` (matching your Firestore database ID, e.g. `(default)` or a named database).

   If your environment uses additional variables, copy `.env.example` to `.env` and fill in the required values.

3. **Start the development server**

   ```bash
   npm run dev
   ```

   The app runs on `http://localhost:3000`.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite development server on port 3000 |
| `npm run build` | Build the production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run all domain logic unit tests |
| `npm run clean` | Remove build artifacts (`dist/`) |

### Running Tests & Security Rules Checks

Run all domain logic unit tests (including bracket generation, seeding, lifecycle, match room, formats, Elo/stats, and CSV/JSON export):

```bash
npm test
```

Validate the Firestore security rules:

```bash
npx eslint firestore.rules
```

## Deployment

1. Build the static frontend bundle:

   ```bash
   npm run build
   ```

2. Deploy the contents of `dist/` to any static hosting provider (such as Vercel, Firebase Hosting, Netlify, or Cloudflare Pages) configured to rewrite unknown routes to `index.html`.

3. Deploy `firestore.rules` to your Firebase project:

   ```bash
   firebase deploy --only firestore:rules
   ```

4. Add your production domain to **Authorized domains** in Firebase Authentication settings.

## Contributing

Arène 228 is built for grassroots gaming communities and welcomes bug reports, test improvements, translations, and pull requests. Please review [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before getting started.

## License

This project is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.
