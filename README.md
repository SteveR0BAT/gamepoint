# Pinfold

Pinfold is a map-based personal organiser for meetings, appointments, tasks, events and notes. Place markers on the map, attach dates and reminders, create custom templates, and organise activities through the agenda and marker list.

## Public site

https://stever0bat.github.io/gamepoint/

## GitHub Pages edition

This repository contains a static-export build of the app. GitHub Pages does not run Next.js API routes or a PostgreSQL database, so this edition stores each visitor's markers and templates in that visitor's browser.

- No online accounts, shared database or cross-device synchronisation.
- Each visitor's map is private to that browser and is not visible to other visitors.
- Use **Settings → Export** to download a JSON backup. Use **Import** to restore it in another browser or on another device.
- Export a backup before clearing site data, switching browsers or changing devices.
- The map and place search use OpenStreetMap-based external services and require an internet connection. Local editing and previously saved information remain available offline after the app has loaded.

## Development

Requirements: Node.js 22 or later.

```bash
npm install
npm run dev
```

The GitHub Pages build uses the project base path `/gamepoint`:

```bash
NEXT_PUBLIC_BASE_PATH=/gamepoint npm run build
```

Next.js writes the static site to `out/`. GitHub Actions builds and deploys it on each push to `main`.

## Privacy

The browser edition stores personal map data in local storage on the visitor's device. The site does not upload markers or location history to this GitHub repository. Device location is requested only through the browser's permission prompt.
