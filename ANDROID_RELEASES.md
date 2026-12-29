# DTD Android releases

## One-time setup

1. Enable GitHub Actions on the Android repository. The local main branch tracks [sujay090/micro_app](https://github.com/sujay090/micro_app).
2. Create an [Expo access token](https://expo.dev/accounts/max00900/settings/access-tokens) for an account with access to the linked microfinance-agent project. Save it as `EXPO_TOKEN` in [Actions secrets](https://github.com/sujay090/micro_app/settings/secrets/actions). Keep the token out of source code, chats and public app variables.
3. Put the reviewed Android changes and workflow on `main`. The first automatic run stops before publishing if no compatible APK exists.
4. From the Android project directory, run `npx eas-cli@latest build --platform android --profile production` once. This uses an Expo Build job with the project's Android signing key. The build log gives the APK link.
5. Install this production APK over the existing DTD app on each phone. Keep the same package ID and signing key. Old production builds without an update channel cannot receive this change remotely.

## Ongoing releases

Only pushes to `main` trigger the workflow. Each push runs install, typecheck, lint and Android export. After these checks pass, the workflow publishes the tested bundle to the production channel if a matching production build exists. Review changes before merging to main.

The app checks on cold launch with internet access. A downloaded update applies on the next cold launch. Payments in progress are never forcibly restarted. Production uses the API URL from the production profile in eas.json. Development and preview use separate channels.

If the runtime fingerprint changes, the workflow stops before publishing. Repeat steps 4 and 5 to distribute the new signed build. This can happen when adding native modules or changing native configuration. Expo increments the Android build number remotely.

To undo a faulty compatible update, revert the affected change on main and let checks and publishing run again. Verify the version on a test phone by opening the app online, waiting for download, closing it fully and opening it again.
