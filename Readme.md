# DTD mobile app

Expo/React Native Android app with DTD branding for employees and members.

## Development

```bash
npm install
npx expo start --lan
```

## Sign-in

Members sign in with their registered mobile number and the password provided
by their agent during registration. Agents sign in with their registered
employee ID (for example `EMP-000001`), work email, or registered mobile number and password.

## Android development and production APKs

The development APK is named **DTD Dev**, uses package ID `com.dtd.mobile.dev`,
and connects to the development API. The production APK keeps the existing
**DTD** name and `com.dtd.mobile` package ID and connects to the production API.
Both APKs can be installed on the same Android device.

Build either APK with EAS:

```bash
npx eas-cli@latest build --platform android --profile development
npx eas-cli@latest build --platform android --profile production
```

Download each APK from the build link printed by EAS. The existing `preview`
profile is retained for compatibility.

## Agent permissions in the Android app

Agent actions are shown only when the signed-in employee has the matching
permissions:

- Register members: `members.create`
- Search and view members: `members.read`
- Create a personal loan application: `members.read` and `personal_loans.create`
- Review applications and open details: `personal_loans.read`

The API checks permissions too, so hiding an action in the app is not the only
access control. Sign out and back in after an administrator changes permissions.
