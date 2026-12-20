# Crypto Spire · 密碼學尖塔

以 *Slay the Spire* 風格製作的密碼學教學卡牌 Roguelike 遊戲，透過 **DES 衛士**、**3DES 堡壘** 與 **AES-256 矩陣師** 體驗真實加密演算法架構、雙變體章節路線與多階段首領決戰。

## 🎬 官方宣傳影片（v1.4.2 beta · AES-256 矩陣師開放遊玩｜1080p 60 FPS）

[![Crypto Spire 官方宣傳影片 (1080p 60fps · AES-256 矩陣師正式開放)](media/trailer-poster.jpg)](https://slep0721.github.io/crypto-spire/trailer.html)

> ▶ **[線上立即觀看 1080p 60fps 高畫質宣傳片](https://slep0721.github.io/crypto-spire/trailer.html)** ｜ 📥 **[直接檢視 / 下載 MP4 檔案](https://github.com/slep0721/crypto-spire/releases/download/v1.4.2-beta/CryptoSpire-Trailer-1080p.mp4)**

---

## 🎮 遊玩與下載

| 平台 | 連結與說明 |
|---|---|
| 🌐 **網頁版（免安裝）** | [https://slep0721.github.io/crypto-spire/](https://slep0721.github.io/crypto-spire/) |
| 🪟 **Windows 獨立執行版** | [下載 v1.4.2 beta (`CryptoSpire-v1.4.2-beta-Windows.zip`)](https://github.com/slep0721/crypto-spire/releases/tag/v1.4.2-beta) — 解壓後雙擊 `CryptoSpire.exe` 即可遊玩 |
| 📱 **Android 手機版** | [下載 v1.4.2 beta (`CryptoSpire-v1.4.2-beta.apk`)](https://github.com/slep0721/crypto-spire/releases/tag/v1.4.2-beta) |

---

## ⚔️ 遊戲特色與角色介紹
- **DES 衛士**（16 層 / 16 Rounds）：切換 L / R 姿態，高速 S-Box 連擊與 Feistel 換位壓制。
- **3DES 堡壘**（16 層 / 64 Rounds）：每打出一張牌便前進一步，完成 `E → D → E` 循環獲得 4 點格擋，戰勝後回復 5 點生命。
- **雙變體第一章路線**：開局隨機進入「密文迴廊」或全新變體「**人類之都**」，各有獨立事件池、菁英與專屬首領戰。
- **AES-256 矩陣師**（16 層 / 4 格狀態矩陣槽，v1.4.2 beta 開放測試）：操作刃／盾／蝕／鑰四種狀態節點、FIFO 溢位激發與運算力成長，構築多元矩陣陣型。

## 📁 檔案說明
- `index.html` / `crypto_spire.html`：可直接用瀏覽器開啟的網頁遊戲，原聲與角色圖片讀取同一目錄的 `assets/`。
- `trailer.html` / `media/`：1080p 60fps 官方宣傳片線上播放頁與宣傳素材。
- `crypto_spire_gen.cpp`：C++17 遊戲產生器原始碼。
- `windows/Launcher.cs`：Windows 遊戲視窗參考原始碼。

```bash
g++ -std=c++17 -O2 -finput-charset=UTF-8 -fexec-charset=UTF-8 crypto_spire_gen.cpp -o crypto_spire_gen.exe
./crypto_spire_gen.exe
```
