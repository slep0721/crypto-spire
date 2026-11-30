# Crypto Spire · 密碼學尖塔

以 *Slay the Spire* 風格製作的密碼學教學網頁卡牌小遊戲，透過三大對稱式加密角色體驗不同演算法架構與加密流程。

🎮 **線上試玩**：https://slep0721.github.io/crypto-spire/

## 角色介紹
- **DES 衛士**（16 層 / 16 Rounds）：切換 L / R 姿態，高速 S-Box 連擊與換位壓制。
- **3DES 堡壘**（12 層 / 48 Rounds）：每打出一張牌便前進一步，完成 E → D → E 循環獲得 4 點格擋，戰勝後回復 5 點生命。
- **AES 矩陣師**（14 層）：打出標記 ①～④ 的牌，四種步驟都點亮後觸發爆發。

## 檔案說明
- `index.html` / `crypto_spire.html`：可直接用瀏覽器開啟的網頁遊戲。原聲與角色圖片讀取同一目錄的 assets。
- `crypto_spire_gen.cpp`：C++17 遊戲產生器原始碼。
- `windows/Launcher.cs`：Windows 遊戲視窗，使用 Microsoft Edge WebView2 Runtime。
- [恐懼模式首領數值](恐懼模式-Boss數值.md)

```bash
g++ -std=c++17 -O2 -finput-charset=UTF-8 -fexec-charset=UTF-8 crypto_spire_gen.cpp -o crypto_spire_gen.exe
./crypto_spire_gen.exe
```
