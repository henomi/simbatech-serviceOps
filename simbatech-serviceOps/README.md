# Simbatech ServiceOps

Simbatech ServiceOps is a browser-based field service operations demo. It brings service requests, work orders, dispatch, technicians, assets, customer portals, preventive maintenance, reports, and organization governance into one interface.

## Requirements

- Node.js 22.12 or newer (Node.js 24 LTS is also supported)
- npm, included with Node.js

Check your installed versions:

```powershell
node --version
npm --version
```

## Run locally

In PowerShell, go to the project folder and install the locked dependencies:

```powershell
cd "C:\Users\hp\Downloads\simbatech-serviceOps"
npm ci
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser. Leave the development-server terminal open while using the app; press `Ctrl+C` there to stop it.

## Available commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server on port 3000. |
| `npm run lint` | Run the TypeScript check (`tsc --noEmit`). |
| `npm run build` | Create the production build in `dist`. |
| `npm run preview` | Preview the production build locally after running `npm run build`. |

## Configuration

The current app runs without environment variables or an API key. `.env.example` contains placeholders for optional AI Studio/deployment configuration; those values are not needed to start the local demo. Do not put credentials in frontend code or commit real keys. A future Gemini integration should keep its API key on a server, not expose it to the browser.

## Project layout

- `src/App.tsx` and `src/main.tsx` — application entry and page routing
- `src/pages/` — app screens, organized by role and feature
- `src/components/` — shared layout and UI components
- `src/context/` — authentication, navigation, theme, and application state
- `src/data/seedData.ts` — sample organizations, users, and operational records
- `public/assets/` — static design/reference assets
- `vite.config.ts` — Vite, React, and Tailwind CSS configuration

## Demo limitations

This repository is a frontend demo, not a production service. It uses seeded sample data and simulated sign-in; it does not provide production authentication, a backend API, or a database. Operational changes are held in browser memory and reset when the page is reloaded. Use the role quick-sign-in options in the sign-in screen to explore the different views.
