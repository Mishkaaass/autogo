# AutoGo Mobile — local evaluation

Two separate installable application identities, one for customers and one for service partners. Native Android (Java/WebView) and iOS (SwiftUI/WKWebView) shells reuse the existing responsive web application and its authorized API. They are **not** a new React Native UI or public store releases.

| App | Android package | iOS simulator bundle |
| --- | --- | --- |
| AutoGo Customer | `com.autogo.mobile.customer` | `com.autogo.mobile.customer` |
| AutoGo Partner | `com.autogo.mobile.partner` | `com.autogo.mobile.partner` |

The customer entry selects the customer workspace; the partner entry selects the service partner workspace. Incorrect roles are rejected by the client and signed out; server authorization remains authoritative. The two app identities isolate cookie/data stores. The shells reveal the web workspace only after the loaded page reports the expected mobile-role contract; an older web deployment shows the reconnect screen instead. There are no embedded credentials, app-store accounts, new public listeners, custom JS bridges or relaxed server host/CSRF rules.

## Android — Linux, macOS, Windows via Android Studio

Install Android Studio / SDK platform 36, build-tools 35.0.0, platform-tools, and JDK 17. The checked Gradle 8.13 distribution is downloaded to a temporary directory. The first build needs internet and disk space; no paid account.

Start a **fresh isolated** mobile-enabled checkout. Do not replace an existing running deployment or its database just to try this. After the candidate has passed review, use the dedicated helper from the new checkout:

```bash
bash mobile/start-review.sh
```

The helper refuses an existing .env or Compose overrides, generates a unique project name and fresh synthetic database, and binds only host loopback port 18080. Use `DOCKER_SUDO=1` only if authorized Docker access requires it. It does not stop or replace the existing AutoGo project. Alternatively use an already reviewed mobile-enabled server on port 8080.

```bash
export ANDROID_HOME="$HOME/Android/Sdk"  # Linux default; adjust to installed SDK
export PATH="$ANDROID_HOME/platform-tools:$PATH"
bash mobile/android/build-local.sh
```

On macOS the usual SDK path is `$HOME/Library/Android/sdk`. On Windows, open `mobile/android` in Android Studio and select the customerDebug and partnerDebug build variants.

Connect a trusted Android device via USB, enable USB debugging and authorize your computer, or start an emulator. Confirm that exactly the intended device is listed. Replace SERIAL with its actual identifier:

```bash
adb devices
adb -s SERIAL reverse tcp:8080 tcp:18080
adb -s SERIAL install mobile/android/app/build/outputs/apk/customer/debug/app-customer-debug.apk
adb -s SERIAL install mobile/android/app/build/outputs/apk/partner/debug/app-partner-debug.apk
```

Open the two apps from the launcher. Each connects only to `http://localhost:8080` on the device, forwarded by ADB to your host's isolated port 18080 (use tcp:8080 as the host destination only for a separate mobile-enabled server already on 8080). Keep the USB connection, host server and trusted device under your control. No real personal data. No Wi-Fi debug or internet-facing service is required. To remove only the forwarding you added: `adb -s SERIAL reverse --remove tcp:8080`. Turn off USB debugging when finished. The native apps do not expose an arbitrary server URL.

## iOS — macOS and Xcode Simulator

Install Xcode and an iOS Simulator runtime using Apple's developer tools. There is no paid account or provisioning requirement for simulator builds. Linux cannot compile or run the Apple simulator. This candidate deliberately does **not** offer physical iPhone networking: the server remains bound to the Mac loopback. A Mac with the mobile-enabled stack on port 8080 (or a separately authorized SSH local tunnel to a trusted development host) is required. If the isolated review runs on the Mac on port 18080, use a separate local-only forward to 8080; never bind a forward to a public interface. For a remote Linux development host, an existing trusted SSH connection can forward local 8080 to that host's loopback 18080.

```bash
python3 mobile/ios/build-simulator.py
open -a Simulator
xcrun simctl list devices booted
xcrun simctl install booted mobile/ios/build/AutoGoCustomer.app
xcrun simctl install booted mobile/ios/build/AutoGoPartner.app
xcrun simctl launch booted com.autogo.mobile.customer
```

Select a single booted simulator; substitute its UDID for `booted` if multiple devices are running. The app bundles use ad-hoc simulator signatures, not installable device IPA files. The builder refuses to overwrite existing app output. To rebuild, move the old `mobile/ios/build` directory aside first.

## What to verify

1. Both icons and app names appear separately; each opens the correct sign-in.
2. Enter the locally generated demo password manually. No bundled password. Try the wrong role and confirm no workspace is displayed.
3. Make a fictional customer request and accept it from the partner app. Check price, status and live updates on both.
4. On a supported device, permit foreground GPS only after consent. Backgrounding pauses sharing; the existing server expires stale coordinates. Verify map updates and stop/clear. Android image picker supports selected images only; iOS system picker and location prompts need real simulator/device QA.
5. Disconnect USB or stop the demo server; the app should present reconnect UI. Never expose the demo server to the internet to solve connectivity.
6. Verify the ordinary web app and admin workspace still work unchanged.

## Scope and limitations

This is a mobile **build candidate**. CI compilation is not proof of a working device journey. Native builds need their platform SDKs; installation and interaction tests remain explicit acceptance steps. The existing payments remain simulated. Background GPS, operating-system push notifications, Android direct camera capture, native export/share of receipts, physical iPhone server connectivity and store publication are not part of this initial local shell. Use the existing browser for unsupported exports. Device permissions and WebView behavior vary. No background service or public deployment is introduced.

Build tools: [Android AGP](https://developer.android.com/build/releases/agp-8-13-0-release-notes), [Gradle checksums](https://gradle.org/release-checksums/), [Xcode](https://developer.apple.com/xcode/).
