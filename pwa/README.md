# IKIGAI WORLD PWA 1.0.0
- Manifest at repository root; all paths relative to GitHub Pages project scope.
- Install from Safari (Share → Add to Home Screen) or Chrome/Edge install menu.
- Service worker does not cache login, Supabase, personal data, exam answers, audio, or game pages. Root navigation always requests the network; offline root shows a reconnect message.
- No forced reload or skipWaiting. Users can check the release in Settings and explicitly reload only from map.
- Update pwa/version.json release and CURRENT in pwa/client.js together when publishing a new release; update script/style query versions if changed. Normal app launch requests fresh HTML and revalidates code regardless.
- Icons use the approved image; the current repository versions are color-reduced for connector transfer, with 512/180 resampled from 192. Full-quality PNGs may replace them without code changes.
- Device verification required: Safari iOS home screen, Android Chrome install, map orientation, login, exam audio, microphone, Arena and update behavior.
