# TravelMate AI Mobile - Expo Foundation

This zip is a clean Expo-managed Phase 1 foundation.

## What is included
- Expo-managed setup
- TypeScript
- React Navigation bottom tabs
- 5 placeholder sections:
  - Chat
  - Saved Itineraries
  - Maps
  - Notifications
  - Settings
- Theme provider
- Navigation provider
- Simple Zustand UI store
- No backend, Firebase, maps, voice, or notification business logic yet

## What is intentionally removed
- `android/` and `ios/` folders
- React Native CLI-specific setup
- React Native Firebase native modules
- half-built services and duplicate screen files

## Install
1. Open the project folder in VS Code.
2. Run:

```bash
npm install
```

If Expo asks to align package versions, run:

```bash
npx expo install --fix
```

## Start the app
```bash
npx expo start
```

## Open on a device
- Install **Expo Go** on your phone.
- Scan the QR code from the terminal or browser.

## Native folders later
If you later need native Android/iOS folders, generate them from this Expo project with:

```bash
npx expo prebuild
```

Do not do that in Phase 1 unless you actually need native-only libraries.
