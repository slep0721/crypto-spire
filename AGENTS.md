# Crypto Spire (密碼學尖塔) — Agent Development Guide

This repository contains the complete web, Windows, and Android source/packaging files for **Crypto Spire · 密碼學尖塔** (`https://slep0721.github.io/crypto-spire/`).

## 1. Core Architecture & Three-File Sync Rule (CRITICAL)

- **`crypto_spire.html`** — Primary single-file HTML/CSS/JS game source. **Always make code edits here first.**
- **`index.html`** — Must remain **byte-for-byte identical** to `crypto_spire.html` (served by GitHub Pages, Windows launcher, and Android WebView APK).
- **`crypto_spire_gen.cpp`** — C++ generator whose four raw string blocks (`R"CSS(...)CSS"`, `R"HTML(...)HTML"`, `R"SVGJS(...)SVGJS"`, `R"JS(...)JS"`) must stay 100% synced with `crypto_spire.html`.

After editing `crypto_spire.html`, **ALWAYS run**:
```bash
node scripts/sync_and_verify.cjs
```
This validates JavaScript syntax, syncs `index.html` and `crypto_spire_gen.cpp`, and verifies SHA-256 & raw-block parity.

## 2. Testing & Verification

Run the automated unit & regression suite before committing:
```bash
node scripts/run_tests.cjs
```
When changing UI layout, responsive CSS, mobile animations, tooltips, or AES orb rendering, also run the 7-viewport real headless Chrome test (Desktop, Tablet, Mobile Portrait & Landscape):
```bash
node tests/test_chrome_viewports.cjs
```
Add new unit tests under `tests/` whenever introducing new gameplay mechanics, relics, enemies, or bug fixes.

## 3. Repository Layout

- `crypto_spire.html`, `index.html`, `crypto_spire_gen.cpp` — Main game source & generator.
- `assets/` — Game sprites, BGM, voiceovers, credits media (referenced relatively by `index.html`).
- `windows/CryptoSpire.exe`, `windows/Launcher.cs`, `windows/CryptoSpire.ico` — Windows standalone shell.
- `android/` — Minimal Android WebView shell (`classes.dex`, `res/mipmap-*/ic_launcher.png`, `AndroidManifest.xml.tmpl`, `version.json`).
- `scripts/sync_and_verify.cjs` — Syntax check & 3-file sync verifier (`--check` for read-only CI mode).
- `scripts/run_tests.cjs` — Automated test runner (`--browser` to include headless Chrome viewport suite).
- `scripts/build_apk_zip.cjs` — True ZIP `STORE` + 4-byte aligned Android APK packager (required for Android 11+ `resources.arsc`).
- `.github/workflows/ci.yml` — Runs parity check + unit tests on push/PR to `main`.
- `.github/workflows/release.yml` — Automatically builds Windows ZIP + officially signed Android APK (`com.cryptospire.next`) + `SHA256SUMS.txt` and publishes GitHub Releases.

## 4. Release Workflow (Works From Phone / Remote / Any PC)

You do **NOT** need local Android SDK or keystore files to ship a release:
1. Update game changes in `crypto_spire.html` (and title/version label + `README.md` if bumping version).
2. Run `node scripts/sync_and_verify.cjs` and `node scripts/run_tests.cjs`.
3. Optionally bump `versionCode` (+1) and `versionName` in `android/version.json` (CI also guarantees monotonic `versionCode > 40` automatically if forgotten).
4. Commit and push to `main`.
5. Create and push a version tag:
   - Beta / Pre-release (any tag containing `-`): `git tag v1.4.4-beta && git push origin v1.4.4-beta`
   - Stable release: `git tag v1.4.4 && git push origin v1.4.4`
6. GitHub Actions (`release.yml`) automatically builds, signs with the production certificate stored in GitHub Secrets, verifies alignment/signature/assets, and publishes the GitHub Release with `CryptoSpire-<tag>-Windows.zip`, `CryptoSpire-<tag>.apk`, `CryptoSpire-<tag>.apk.idsig`, and `SHA256SUMS.txt`.

## 5. Security & Repo Hygiene

- **NEVER** commit `.p12`, `.jks`, `.keystore`, `.dpapi`, `.apk`, `.idsig`, or large compiled outputs.
- Keep all player-facing UI text in Traditional Chinese (`zh-Hant`) matching the existing game style.
- Preserve SL (save/load) backward compatibility for existing `localStorage` keys (`cs_save_v1`, `cs_runs_v1`, etc.).
