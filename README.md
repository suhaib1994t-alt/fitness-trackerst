# Personal Fitness Tracker

Offline-first, mobile-first PWA for training plans, set-by-set workout logging, progressive overload suggestions, body and cardio tracking, and weekly/monthly insights. Built from the Personal Fitness Tracker PRD.

- **Data** lives only on the phone (IndexedDB). Back up from Home → ⚙ (full JSON backup with photos, restore, CSV exports).
- **Units:** kg and km.
- **Program:** seeded with Week 47 (11 Dec 2026), PUSH / PULL / LEGS + ABS, done in order. "New week" copies a week without changing the old one.

## Develop

```bash
npm install
npm run dev      # local dev server
npm test         # unit tests for progression, PRs, volume and reports
npm run build    # production build in dist/
```

## Deploy (Vercel)

Import the repo in Vercel. The defaults (Vite, `npm run build`, output `dist`) work as-is. Open the URL on your phone and choose **Add to Home Screen**.
