# Gamepoint

Gamepoint is a map-based personal organiser for meetings, appointments, tasks, events and notes. Place markers on the map, attach dates and reminders, create custom templates, and organise activities through the agenda and marker list.

## GitHub Pages deployment

Target URL after the first deployment: https://stever0bat.github.io/gamepoint/

**One-time repository setup is still required:** open [Settings → Pages](https://github.com/SteveR0BAT/gamepoint/settings/pages), set **Build and deployment → Source** to **GitHub Actions**, and save. Then open [Actions → Deploy GitHub Pages](https://github.com/SteveR0BAT/gamepoint/actions/workflows/pages.yml) and run the workflow. After that first deployment, pushes to `main` deploy automatically.

The source and static-export build are committed. GitHub Pages has not yet been activated because the connected GitHub integration cannot create the repository's first Pages site.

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
