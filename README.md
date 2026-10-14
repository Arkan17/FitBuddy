# FitSaathi

FitSaathi is a React Native app for fitness, nutrition, and habit coaching.

## Prerequisites

- Node.js 22.11 or later
- The Android or iOS development tools described in the [React Native environment setup guide](https://reactnative.dev/docs/set-up-your-environment)
- Xcode and CocoaPods for iOS builds

## Setup

Install JavaScript dependencies and create your local app configuration:

```sh
npm ci
cp src/config/env.example.ts src/config/env.ts
```

Edit `src/config/env.ts` with your Supabase project URL and publishable key. The
Google sign-in client IDs are optional; leave them empty to hide Google sign-in.
Never add a Supabase secret/service-role key or other private credentials to the
app configuration.

## Run the app

Start Metro in one terminal:

```sh
npm start
```

Run the native app from another terminal:

```sh
npm run android
```

For iOS, install CocoaPods dependencies once after cloning (and whenever native
dependencies change), then start the app:

```sh
bundle install
bundle exec pod install
npm run ios
```

The Android debug build uses the Android Gradle Plugin's local debug signing
configuration. For a production release, create and configure your own release
keystore; never commit a release keystore or its passwords.

## Checks

```sh
npm run typecheck
npm run lint
npm test
```

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the app architecture and
[docs/privacy-policy.md](docs/privacy-policy.md) for the privacy policy.
