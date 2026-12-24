# Crypto Spire 多人共闘伺服器（`mp-server`）

以 **Cloudflare Workers + SQLite Durable Objects（免費方案）** 實作的 2–4 人類 *Slay the Spire 2* Co-op PvE 轉發伺服器。

- **零月費、免綁卡**：使用 Cloudflare Workers Free 額度（每日 100,000 次請求、13,000 GB-s；支援 WebSocket Hibernation，`ping/pong` 心跳在邊緣直接回覆不喚醒物件）。
- **不會 7 天自動暫停**：不像 Supabase 免費方案會閒置暫停，隨開隨連，跨 Wi-Fi / 4G / 5G 皆可使用。
- **房主權威（Host-Authoritative）轉發**：伺服器不執行卡牌邏輯，只管理 4 碼房號、成員狀態、投票、斷線重連快取與事件轉發，同時支援網頁、Windows `.exe` 與 Android APK。

---

## 一、用 Google 帳號免費申請 Cloudflare 並部署

Cloudflare 支援直接使用 **Google 帳號** 註冊／登入（不需另設密碼也能用瀏覽器 OAuth 部署）。

1. 前往 [https://dash.cloudflare.com/](https://dash.cloudflare.com/) ，點選 **Sign up** → 選擇 **Google** 快速註冊登入。
   > 若未來需要建立 API Token，官方要求先補設一組 Cloudflare 密碼（到登入頁按 Forgot Password 寄信設定即可）；純本機部署使用 `npx wrangler login` **不需要密碼**。
2. 進入後台確認左側有 **Workers & Pages**（免費方案即可，不需要買網域）。
3. 在本機終端機執行：

```bash
cd mp-server
npm install
npx wrangler login        # 會自動開瀏覽器，用剛才的 Google 帳號授權
npx wrangler deploy       # 部署完成會印出免費網址：https://crypto-spire-mp.<你的子網域>.workers.dev
```

4. 部署成功後，打開瀏覽器確認健康檢查：
   `https://crypto-spire-mp.<你的子網域>.workers.dev/health`
   應回傳：`{"ok":true,"service":"crypto-spire-mp","protocolVersion":1}`。

> 注意：將網址交給前端使用時，WebSocket 端點會是 `wss://crypto-spire-mp.<你的子網域>.workers.dev/ws/<房號>`。

---

## 二、本機開發與測試

```bash
cd mp-server
npm test      # 執行 Node 內建自動化測試（含休眠喚醒與斷線重連模擬）
npm run dev   # 啟動本機 Wrangler 模擬伺服器（預設 http://127.0.0.1:8787）
```

### HTTP API 一覽

| 方法與路徑 | 說明 |
| :--- | :--- |
| `GET /health` | 健康檢查 |
| `POST /api/rooms` | 建立新房間，回傳 4 碼無混淆英數房號（不含 `0/O/1/I`） |
| `GET /api/rooms/:code` | 查詢房間是否存在、人數與狀態 |
| `GET /ws/:code?name=...&hero=...&pid=...&token=...` | 升級為 WebSocket 連線進入房間 |

完整 WebSocket JSON 協定請見 [`PROTOCOL.md`](./PROTOCOL.md)。
