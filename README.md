# FitBuddy

FitBuddy is a React Native app for fitness, nutrition, and habit coaching.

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

The backend is Firebase (Auth + Firestore, free Spark plan). From the Firebase console
(Project settings → Your apps), download the app config files into place:

- `android/app/google-services.json`
- `ios/FitBuddy/GoogleService-Info.plist`

Both are gitignored. In `src/config/env.ts`, set the Google sign-in client IDs
(the web client ID is the `client_type: 3` entry in `google-services.json`); leave
them empty to hide Google sign-in. For Android Google sign-in, add your debug and
release keystore SHA-1 fingerprints to the Android app in the Firebase console.

In the Firebase console, enable the Email/Password and Google sign-in providers and
publish [`firestore.rules`](firestore.rules) (Firestore → Rules), or run
`firebase deploy --only firestore:rules`. Never add service-account keys or other
private credentials to the app.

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
