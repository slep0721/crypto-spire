# Crypto Spire · 密碼學尖塔

以 *Slay the Spire* 風格製作的密碼學教學卡牌 Roguelike 遊戲，透過 **DES 衛士**、**3DES 堡壘** 與 **AES-256 矩陣師** 體驗真實加密演算法架構、雙變體章節路線與多階段首領決戰。

## 🎬 官方宣傳影片（v1.4.2 · AES-256 矩陣師開放遊玩｜1080p 60 FPS）

[![Crypto Spire 官方宣傳影片 (1080p 60fps · AES-256 矩陣師正式開放)](media/trailer-poster.jpg)](https://slep0721.github.io/crypto-spire/trailer.html)

> ▶ **[線上觀看宣傳片（1 分 02 秒）](https://slep0721.github.io/crypto-spire/trailer.html)** ｜ 📥 **[下載 v1.4.2 宣傳片 MP4](https://slep0721.github.io/crypto-spire/media/CryptoSpire-Trailer-1080p.mp4?v=1.4.2-e0fabd6a)**

---

## 🎮 遊玩與下載

| 平台 | 連結與說明 |
|---|---|
| 🌐 **網頁版（免安裝）** | [https://slep0721.github.io/crypto-spire/](https://slep0721.github.io/crypto-spire/) |
| 🪟 **Windows 獨立執行版** | [下載 v1.4.3 beta (`CryptoSpire-v1.4.3-beta-Windows.zip`)](https://github.com/slep0721/crypto-spire/releases/tag/v1.4.3-beta) — 解壓後雙擊 `CryptoSpire.exe` 即可遊玩 |
| 📱 **Android 手機版** | [下載 v1.4.3 beta (`CryptoSpire-v1.4.3-beta.apk`)](https://github.com/slep0721/crypto-spire/releases/tag/v1.4.3-beta) |

---

## v1.4.3 beta 更新

- **介面與動畫修正**：修正名恩獵手第 1→2 回合覺醒動畫在手機端的錯位問題；長按敵人、玩家與狀態資訊時自動多欄縮放並限制於畫面內，不再超出螢幕。
- **遊玩紀錄修正**：修正跨章節與 AES-256 攀爬層數統計與實際遊玩不一致的問題，並校正舊存檔紀錄與最後交戰敵人名稱顯示。
- **戰鬥與地圖體驗**：
  - 補齊終幕首領「你才是挑戰者+」專屬技能動畫。
  - 重製敵人「街巷竊密賊」：攻擊時竊取金幣，偷滿一定金額（或無金可偷）後將架盾掩護並在下回合捲款烙跑，逃跑前擊殺可全額奪回。
  - 「國立臺灣海洋大學」開局祝福混入新遺物「**飛鞋**」，可跨路線選擇地圖節點 2 次。
  - AES-256 卡牌「**陣列擴容**」移除 6 格槽位上限，矩陣槽位改為故障機器人風格的自適應圓環／多環排列。

## v1.4.2 修正（12 月 22 日）

- 調整結局模式（終幕）的首領戰鬥平衡、戰利品與敵人圖鑑說明；長按敵人可查看當前的招式、傷害與特殊限制。
- 補齊各首領獨有動畫與演出細節，修正行動端攻擊特效破圖，並最佳化全裝置動畫渲染效能。
- 改善 iOS 網頁版的下拉手勢處理，意外退出全螢幕後可點提示恢復。

## v1.4.2 更新

- 兩條第一章路線都能遇到「異獸競技場」與「競技場賞金處」。第 3 層起，賞金處提供三選一的謝禮，可領取 100 金幣、65 金幣並回復最多 12 點生命，或 45 金幣再從三張職業卡中選一張。選項會顯示難度與遺物加成後的實際金額。
- 三個職業共用難度解鎖進度，舊存檔會沿用已解鎖的最高等級。
- 新增攻擊、技能、能力與無色卡牌藥水，調整結局模式的戰利品，更新角色倒下與首領招式動畫。

## ⚔️ 遊戲特色與角色介紹
- **DES 衛士**（16 層 / 16 Rounds）：切換 L / R 姿態，高速 S-Box 連擊與 Feistel 換位壓制。
- **3DES 堡壘**（16 層 / 64 Rounds）：每打出一張牌便前進一步，完成 `E → D → E` 循環獲得 4 點格擋，戰勝後回復 5 點生命。
- **雙變體第一章路線**：開局隨機進入「密文迴廊」或全新變體「**人類之都**」，各有獨立事件池、菁英與專屬首領戰。
- **AES-256 矩陣師**（16 層 / 4 格狀態矩陣槽，v1.4.2 正式開放）：操作刃／盾／蝕／鑰四種狀態節點、FIFO 溢位激發與運算力成長，構築多元矩陣陣型。

## 📁 檔案說明
- `index.html` / `crypto_spire.html`：可直接用瀏覽器開啟的網頁遊戲，原聲與角色圖片讀取同一目錄的 `assets/`。
- `trailer.html` / `media/`：1080p 60fps 官方宣傳片線上播放頁與宣傳素材。
- `crypto_spire_gen.cpp`：C++17 遊戲產生器原始碼。
- `windows/Launcher.cs`：Windows 遊戲視窗參考原始碼。

```bash
g++ -std=c++17 -O2 -finput-charset=UTF-8 -fexec-charset=UTF-8 crypto_spire_gen.cpp -o crypto_spire_gen.exe
./crypto_spire_gen.exe
```
