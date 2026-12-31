This page is written for coding agents such as Claude, and for the people working with them. It is everything needed to add Bro Ads to an app. The same text is available as Markdown at [/llms.txt]({{HOST}}/llms.txt).

## What it does

Bro Ads shows a fullscreen portrait ad, like an AdMob or Unity Ads interstitial. Each ad leads to one of two products, with an equal chance:

- [Bro app](https://bro-app.adsmopaiv.workers.dev) gives a group text channels, voice and video calls, and screen sharing.
- [Hi](https://hi.tnwsk.cyou/) is a download page for Hi Browser, which opens `hi://` sites as well as the ordinary web, and related tools. It offers an Android APK, so the ad can lead users to an app outside Google Play.

1. Your app calls `show()`.
2. The network picks a random video or image. It avoids repeating the last ad shown on that device.
3. Videos play with their own sound. Images play with background music.
4. A green **Get now** button sits at the bottom and opens `https://bro-app.adsmopaiv.workers.dev` or `https://hi.tnwsk.cyou/` in the browser.
5. After 5 seconds an X appears at the top right. Closing the ad returns control to your app.

There is no account, API key, app ID or ad unit ID. The network is non-commercial and **pays nothing** for views or clicks, so do not add it to an app that expects ad revenue.

## Choose an integration

| Your app | Use |
|---|---|
| Android, Kotlin or Java | [Android](#android) |
| Website, web game, PWA, Capacitor, Cordova | [Web](#web) |
| React Native or Expo | [React Native](#react-native) |
| Flutter | [Flutter](#flutter) |
| Anything else with a WebView | [Any other WebView](#any-other-webview) |

The web SDK is tested in Chrome. The Android file is tested to compile against API 36. The React Native and Flutter examples have not been run on a device yet, so check those with extra care.

## Android

Needs minSdk 24 or higher. There are no Gradle dependencies: the SDK is one Java file, and it works in Kotlin projects as is.

**1. Download the SDK file.** Run this from the project root. If the app module is not called `app`, change the path. Keep the package name `com.broapp.ads`.

```sh
mkdir -p app/src/main/java/com/broapp/ads
curl -fsSL {{HOST}}/android/BroAds.java -o app/src/main/java/com/broapp/ads/BroAds.java
```

**2. Edit `AndroidManifest.xml`.** Add the permission if it is missing, and the activity inside `<application>`:

```xml
<uses-permission android:name="android.permission.INTERNET" />

<application>
    <activity
        android:name="com.broapp.ads.BroAds$AdActivity"
        android:configChanges="orientation|screenSize|smallestScreenSize|screenLayout|keyboard|keyboardHidden|navigation|uiMode|density|fontScale|locale|layoutDirection"
        android:exported="false"
        android:screenOrientation="portrait"
        android:theme="@android:style/Theme.Black.NoTitleBar.Fullscreen" />
</application>
```

**3. Show an ad.** Call it on the main thread, from an Activity.

Kotlin:

```kotlin
import com.broapp.ads.BroAds

BroAds.show(this, object : BroAds.Listener {
    override fun onClosed() = goToNextLevel()
    override fun onFailed(reason: String) = goToNextLevel()
})
```

Java:

```java
import com.broapp.ads.BroAds;

BroAds.show(this, new BroAds.Listener() {
    @Override public void onClosed() { goToNextLevel(); }
    @Override public void onFailed(String reason) { goToNextLevel(); }
});
```

In Jetpack Compose, get the Activity from `LocalActivity.current` (or `LocalContext.current as Activity`) and call `show()` from a click handler or `LaunchedEffect`, never directly in a composable body.

To choose the kind of ad, pass `BroAds.VIDEO` or `BroAds.IMAGE` as the second argument: `BroAds.show(this, BroAds.VIDEO, listener)`.

| Callback | When |
|---|---|
| `onShown()` | The ad is visible. Pause your own music and game loop. |
| `onClicked()` | The user pressed Get now. The browser is opening, and the ad stays open behind it. |
| `onClosed()` | The user closed the ad. Continue. |
| `onFailed(reason)` | No ad was shown, or it broke. Continue. |

Every `show()` ends with exactly one `onClosed` or `onFailed`. The SDK gives up by itself after 12 seconds without a visible ad. The system Back action is ignored until the X appears, then closes the ad.

## Web

Add the script once:

```html
<script src="{{HOST}}/sdk.js"></script>
```

Then call `show()` from a tap or click handler:

```js
const result = await BroAds.show();
// { status: 'closed' | 'failed', clicked: boolean, reason?: string }
goToNextLevel();
```

The promise always resolves and never rejects. Options are `BroAds.show({ type: 'any' | 'image' | 'video', onShown, onClicked })`.

- Browsers block sound until the user has interacted with the page. If sound is blocked, the ad still runs and shows a "Tap for sound" button.
- If the site sends a Content-Security-Policy, allow `{{HOST}}` in both `script-src` and `frame-src`.

## React Native

Install `react-native-webview` (in Expo: `npx expo install react-native-webview`), then add this component:

```jsx
import { useEffect, useRef } from 'react';
import { Linking, Modal } from 'react-native';
import { WebView } from 'react-native-webview';

export function BroAd({ visible, onDone }) {
  const closeable = useRef(false);
  const timer = useRef(null);
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    if (!visible) return;
    closeable.current = false;
    timer.current = setTimeout(() => done.current('failed'), 12000);
    return () => clearTimeout(timer.current);
  }, [visible]);

  if (!visible) return null;
  return (
    <Modal visible statusBarTranslucent onRequestClose={() => closeable.current && onDone('closed')}>
      <WebView
        source={{ uri: '{{HOST}}/ad' }}
        style={{ flex: 1, backgroundColor: 'black' }}
        mediaPlaybackRequiresUserAction={false}
        allowsInlineMediaPlayback
        onError={() => onDone('failed')}
        onMessage={(e) => {
          const m = JSON.parse(e.nativeEvent.data);
          if (m.event === 'shown') clearTimeout(timer.current);
          if (m.event === 'closeable') closeable.current = true;
          if (m.event === 'clicked') Linking.openURL(m.url);
          if (m.event === 'closed' || m.event === 'failed') onDone(m.event);
        }}
      />
    </Modal>
  );
}
```

Render `<BroAd visible={showAd} onDone={() => { setShowAd(false); goToNextLevel(); }} />` and set `showAd` to true at a break in the app.

## Flutter

Run `flutter pub add webview_flutter webview_flutter_android url_launcher`, then add this page. Android release builds also need the `INTERNET` permission in `android/app/src/main/AndroidManifest.xml`.

```dart
import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';

class BroAdPage extends StatefulWidget {
  const BroAdPage({super.key});
  @override
  State<BroAdPage> createState() => _BroAdPageState();
}

class _BroAdPageState extends State<BroAdPage> {
  late final WebViewController _web;
  late final Timer _timeout;
  bool _closeable = false;
  bool _done = false;

  @override
  void initState() {
    super.initState();
    _timeout = Timer(const Duration(seconds: 12), _finish);
    _web = WebViewController()
      ..setJavaScriptMode(JavaScriptMode.unrestricted)
      ..setBackgroundColor(Colors.black)
      ..setNavigationDelegate(NavigationDelegate(
        onWebResourceError: (e) {
          if (e.isForMainFrame ?? false) _finish();
        },
      ))
      ..addJavaScriptChannel('BroAdsBridge', onMessageReceived: _onMessage);
    final platform = _web.platform;
    if (platform is AndroidWebViewController) {
      platform.setMediaPlaybackRequiresUserGesture(false);
    }
    _web.loadRequest(Uri.parse('{{HOST}}/ad'));
  }

  void _onMessage(JavaScriptMessage message) {
    final m = jsonDecode(message.message) as Map<String, dynamic>;
    switch (m['event']) {
      case 'shown':
        _timeout.cancel();
      case 'closeable':
        if (mounted) setState(() => _closeable = true);
      case 'clicked':
        launchUrl(Uri.parse(m['url'] as String), mode: LaunchMode.externalApplication);
      case 'closed':
      case 'failed':
        _finish();
    }
  }

  void _finish() {
    if (_done || !mounted) return;
    _done = true;
    setState(() => _closeable = true);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) Navigator.of(context).pop();
    });
  }

  @override
  void dispose() {
    _timeout.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: _closeable,
        child: Scaffold(
          backgroundColor: Colors.black,
          body: WebViewWidget(controller: _web),
        ),
      );
}
```

Show it with `await Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BroAdPage()));`. The code after `await` runs when the ad is closed or has failed.

## Any other WebView

Open `{{HOST}}/ad` in a fullscreen WebView. Add `?type=image` or `?type=video` to choose the kind of ad. Enable JavaScript, DOM storage and autoplay without a user gesture.

Before the page loads, provide a JavaScript object named `BroAdsBridge` with a `postMessage(string)` method. The page sends it JSON strings:

| `event` | Extra fields | What the host must do |
|---|---|---|
| `shown` | | Cancel your 12 second timeout. |
| `closeable` | | Allow the Back action to close the ad. |
| `clicked` | `url` | Open `url` in the external browser. The page does not navigate by itself when a bridge exists. |
| `closed` | | Remove the WebView and continue. |
| `failed` | `reason` | Remove the WebView and continue. |

Messages also carry `source: "bro-ads"`, and `id` and `type` once an ad has been picked. When the app goes to the background, run `BroAdsPlayer.pause()` in the page, and `BroAdsPlayer.resume()` when it returns.

## HTTP API

Use this only to draw the ad yourself. Both endpoints are public, need no key and allow any origin.

- `GET {{HOST}}/v1/ad` returns one random ad. Optional: `?type=image` or `video`, and `?exclude=<id>` to avoid a repeat.
- `GET {{HOST}}/v1/ads` returns every ad, as `{ "ads": [...] }`.

```json
{
  "id": "ad7",
  "type": "image",
  "mediaUrl": "{{HOST}}/media/ad7.png",
  "musicUrl": "{{HOST}}/media/music1.m4a",
  "advertiser": "Bro app",
  "buttonText": "Get now",
  "clickUrl": "https://bro-app.adsmopaiv.workers.dev",
  "closeAfterMs": 5000
}
```

`musicUrl` is a random track for images, and `null` for videos or when no music is available. If there are no ads of the requested type, `/v1/ad` returns status 404 with an `error` message. `advertiser` and `clickUrl` are picked at random on every request, so always open the `clickUrl` you received. If you draw the ad yourself, keep it recognizable as an ad, show the Get now button, and always give the user a way to close it after `closeAfterMs`.

## Where to show ads

- Show an ad at a natural break: after a level, between articles, or after a finished task.
- Do not show one at app launch, when the user is leaving the app, or in the middle of an action. Google Play treats unexpected fullscreen ads as disruptive.
- Leave a gap between ads. Two or three minutes is a reasonable start. The network does not enforce a limit, so your app has to.
- For a rewarded ad, ask the user first, then grant the reward in `onClosed`. Do not grant it in `onClicked`: rewarding clicks is not allowed.
- Pause your own audio in `onShown` and resume it when the ad ends.
- Do not use this network in apps aimed at children. Google Play requires certified ad SDKs there, and this is not one.

## Privacy and store forms

The network's code sets no cookies, reads no advertising ID and keeps no record of who saw or clicked an ad. The player stores the last ad's ID on the device, only to avoid repeats. Requests go through Cloudflare, which handles IP addresses to deliver them. In Google Play Console, answer **Yes** to "Does your app contain ads?".

## Check your work

1. The project builds.
2. An ad appears, fills the screen and plays sound.
3. The X appears after 5 seconds, and closing the ad continues the app.
4. Get now opens Bro app or Hi in the browser, and returning to the app shows the ad again.
5. In airplane mode, `onFailed` runs and the app continues without getting stuck.

| Problem | Likely cause |
|---|---|
| `ActivityNotFoundException` in `onFailed` | The `BroAds$AdActivity` entry is missing from the manifest. |
| "could not load the ad" | The device is offline, or the `INTERNET` permission is missing. |
| No sound on the web | `show()` was not called from a tap or click. |
| The web ad always times out | The site's Content-Security-Policy blocks the frame. |
