# Yatra Smriti — Personal Pilgrimage Memory Book (Open-Source Zero-Backend PWA)

**Yatra Smriti** is a warm, senior-friendly, open-source Progressive Web App designed so anyone — especially parents and senior citizens — can revisit past pilgrimages across India and Nepal from any phone browser **without installing an app store app, signing into an account, or needing a backend server**.

## Key Features

- **Autoplay Endless Swipe Memory Feed:** Calm, Reels-style swipe stream (with explicit `Previous`, `Next`, `Pause Autoplay`, and `Read Story Aloud` speech narration buttons).
- **Map-First 3D Terrain Explorer:** Interactive 3D elevation terrain out of the box using MapLibre GL JS + AWS Terrarium DEM tiles (and Satellite imagery), with automatic 3D mountain flyovers for Himalayan shrines (Muktinath 3,800m, Kedarnath 3,583m, Badrinath 3,133m, Tsomgo Lake 3,753m, Tiger Hill, Manali, Vaishno Devi), plus optional **Google Maps Photorealistic 3D** when a browser-restricted API key is added in settings.
- **Visual Imagery-First Temple Picker:** Browse shrines by sacred icons (`4/4 Char Dham & Divya Deshams`, `Shiva & Kedarnath Link`, `Devi & Shakti Peethas`, `3D Himalayan Peaks & Rivers`) and chronological / timeless yatra cards.
- **Embedded Travel & Darshan Videos:** Watch curated 4K drone & darshan clips in a calm, keyboard-accessible modal player.
- **Live Personal Google Sheet Sync & On-Device Gmail Importer:** Paste any publicly shared Google Sheet URL (`Anyone with the link → Viewer`), upload CSV exports, or paste booking emails / `.mbox` excerpts directly in the browser (`IndexedDB`).
- **Senior Comfort First:** Instant `A / A+ / A++` font scaling, High-Contrast AAA theme, `>= 48px` tap targets, reduced-motion support, and offline PWA caching (`Add to Home Screen`).

## Quick Local Preview

Run any static HTTP server from this directory:

```bash
python3 -m http.server 8765 --bind 0.0.0.0
```

Then open `http://localhost:8765` in a browser.

## Make It Accessible Externally for Anyone With the Link

Because Yatra Smriti is 100% static HTML, CSS, ES modules, and JSON, you can publish it to any free static host outside corporate networks in under 1 minute:

### Option 1: GitHub Pages (Recommended)
1. Copy this folder to a clean standalone directory, initialize Git, and create a public GitHub repo:
   ```bash
   git init -b main
   git add .
   git commit -m "Initial commit: Yatra Smriti open-source pilgrimage PWA"
   gh repo create yatra-smriti --public --source=. --push
   ```
2. In GitHub → **Settings → Pages → Source**, choose **GitHub Actions** (the included `.github/workflows/deploy-pages.yml` automatically deploys your PWA on every push).
3. Share your public HTTPS link (`https://<your-github-username>.github.io/yatra-smriti/`) with family on WhatsApp or SMS — anyone outside any corporate network can open it immediately and tap **Add to Home Screen**.

### Option 2: Netlify Drop (Instant HTTPS Link, No Git Needed)
Visit [https://app.netlify.com/drop](https://app.netlify.com/drop) and drag-and-drop this folder to receive an instant public `https://<site>.netlify.app` link in ~15 seconds.

### Option 3: Cloudflare Pages
Upload this folder via Cloudflare Pages ("Direct Upload" or connect your GitHub repo with build command empty and output directory `.`).

## Optional: Connecting a Live Personal Google Sheet
1. Create or copy your Yatra sheet on a personal Google account (`Yatras` and `Places Extracted` tabs).
2. Click **Share → General access → Anyone with the link (Viewer)**.
3. Paste that Sheet URL inside **Sync → Connect an Externally Shared Google Sheet** (or convert exported CSVs into `data/yatra-data.json` via `python3 scripts/csv_to_json.py --yatras Yatras.csv --places "Places Extracted.csv"`).

## Running Automated Tests

Requires Node.js 18+:

```bash
node --test tests/parsers.test.mjs
```

## License

MIT License — see [LICENSE](LICENSE).
