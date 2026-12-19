# 免費自動網站維護（沒有 API 額度也可執行）

> 本專案原先設計以 OpenAI API key 在 GitHub Actions 執行 Codex。因為不打算額外付費，現已改為 **不需要 OpenAI API 或其他 AI 模型費用** 的 GitHub Actions 規則型維護方案。它不會假裝具備 AI 自主理解及修復任何程式錯誤的能力。

## 兩種真正自動化

### A. 每次正式網站資料更新時優化靜態資源
主部署流程 `.github/workflows/update-institutions.yml` 會在複製網站資源到 `_site/` 後，執行 `scripts/minify_pages_assets.sh _site`。

- 使用固定版本的免費開源 esbuild，僅在暫存發布目錄壓縮 JavaScript / CSS 不必要的空白。
- 原始碼不變；也不壓縮 HTML、改金融數據或修改任何投資公式。
- 只在壓縮結果比較小時才取代暫存發布檔案。
- 壓縮後先驗證 JavaScript 語法，再以現有 `scripts/validate_site.py` 檢查資源、JSON 及離線測試。
- 驗證未通過會停止這次部署，保留既有正式網站，**不直接發布未驗證的修改**。
- PR 上亦會建立相同的預覽網站並檢查縮減後的資源。

### B. 每週自動維護與低風險格式修正
`.github/workflows/codex-weekly-optimize.yml` 每週六台灣時間 10:00 執行，或可手動啟動：

1. 先跑現有離線測試。
2. 用免費開源 Prettier，只整理 `institutional.css` 和 `tools.css` 兩個小型樣式檔。
3. 重跑離線測試。
4. 有變更且測試全過才開 **Draft Pull Request**；否則安全結束並顯示本週無需修正。
5. 永遠不直接合併或部署正式網站。

這個流程只會修正可機械化的格式問題；**不會自動創造新的 UI 功能、判讀金融資料，或自行修正複雜的邏輯問題**。

### C. 自動更新維護工具
`.github/dependabot.yml` 啟用每週 Github Actions 版本更新的建議 PR，須人工核准合併。

## 啟用方式

1. 檢查並合併設定此功能的 PR。
2. GitHub → Settings → Actions → General → Workflow permissions，確認允許 Actions 建立 Pull Request；若沒有開啟，週期測試仍會執行，但有格式變更時開 PR 會失敗。**不需要設定 OPENAI_API_KEY。**
3. Actions →「免費每週網站品質檢查與安全修正提案」→ Run workflow，驗證第一次執行；同時檢查 PR checks 對壓縮後預覽網站的測試結果。

## 想要真正的 AI 程式優化？

若需要 AI 自行提出改版、分析資料錯誤、修正和跑測試，可使用 **ChatGPT Plus 方案內的 Codex 桌面版排程**（須開著電腦及 Codex），或者手動從 Codex 雲端交付任務。可將 `auto-optimize-prompt.md` 作為手動任務指令。這些不需要 OpenAI API key，但仍受 ChatGPT / Codex 方案用量限制。

本專案只啟用無 API 金鑰的規則式 GitHub 自動化；官方股票數據核對依舊使用原有獨立稽核，測試通過不能視為金融資料全數正確。
