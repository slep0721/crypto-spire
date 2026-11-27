# Crypto Spire · 密碼學尖塔

以 *Slay the Spire* 風格製作的密碼學教學網頁卡牌小遊戲，透過三大對稱式加密角色體驗不同演算法架構與加密流程。

🎮 **線上試玩**：https://slep0721.github.io/crypto-spire/

## 角色介紹
- **DES 衛士**（16 層 / 16 Rounds）：切換 L / R 姿態，高速 S-Box 連擊與換位壓制。
- **3DES 堡壘**（12 層 / 48 Rounds）：推進 E → D → E 循環，並結合【虛無／消耗】連動化消逝為護盾與爆發。
- **AES 矩陣師**（10 / 12 / 14 層）：依序點亮 SubBytes、ShiftRows、MixColumns、AddRoundKey 觸發全體爆發。

## 檔案說明
- `index.html` / `crypto_spire.html`：獨立單檔網頁遊戲（零外部相依，可直接開啟遊玩）。
- `crypto_spire_gen.cpp`：C++17 遊戲產生器原始碼。

```bash
g++ -std=c++17 -O2 -finput-charset=UTF-8 -fexec-charset=UTF-8 crypto_spire_gen.cpp -o crypto_spire_gen.exe
./crypto_spire_gen.exe
```
