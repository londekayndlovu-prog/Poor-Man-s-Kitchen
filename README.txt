POOR MAN'S KITCHEN - installable app
=====================================

What is in this zip
- index.html            the app
- manifest.webmanifest  app name, colours and icons
- sw.js                 lets the app work offline after the first visit
- icons/                the potato chef icon in all the sizes phones need
                        (icon-1024.png is a high-resolution copy for app stores)

How to get the app on your phone
1. Put these files on any web host that uses https. Free options: Netlify Drop
   (drag the unzipped folder onto app.netlify.com/drop), GitHub Pages or Cloudflare Pages.
2. Open the link on your phone.
   - Android (Chrome): tap "Install the app" on the home screen, or the browser menu > Install app.
   - iPhone (Safari): tap Share > Add to Home Screen.
3. The potato chef icon appears on your home screen and the app opens full screen.

Notes
- Opening index.html straight from your phone's files will work as a normal page, but the
  Install option and offline mode need https hosting.
- Your pantry, favourites, notes and photos are saved on the device.
- The AI recipe chef only works inside Claude. In this standalone copy it shows a friendly message;
  everything else works. To switch it on you would connect your own AI service.
- The app can be wrapped into an Android APK later with a free tool such as PWABuilder.
Trigger Cloudflare deployment
