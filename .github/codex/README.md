# Codex 每週自主優化（提案模式）

本流程獨立於既有「資料更新 / GitHub Pages 部署」與 ChatGPT 的台股資料稽核排程，**不會直接覆蓋正式網站**。

## 目前設計
- 排程：每週六台灣時間 10:00（GitHub Actions UTC 每週六 02:00），也可以手動執行。
- 工作：Codex 依照 [自動優化指令](auto-optimize-prompt.md)，每次最多提出一項可驗證的低風險 UI / 效能 / 稳定性改善。
- 測試：進行修改範圍檢查、`git diff --check` 以及 `python -B scripts/validate_site.py .`。
- 交付：有修改且測試通過，才建立 **Draft Pull Request**；無安全改善時不建立 PR。
- 安全：只能修改現有前端根目錄 .html/.css/.js 與測試檔，不可碰行情數據、抓取程式、GitHub Actions、金融公式或部署設定。
- 以最小權限執行 Codex，交由**另一個工作**建立 PR；只有人工合併後才會進入原本的部署流程。

## 上線前必須完成的設定

1. 在 GitHub 專案的 **Settings → Secrets and variables → Actions** 新增 repository secret，名稱 **OPENAI_API_KEY**。此金鑰是 OpenAI API 平台金鑰，**不是 ChatGPT Plus 登入資訊**，會依 API 使用量另外計費；不要將金鑰貼進程式碼或聊天。
2. 在 **Settings → Actions → General → Workflow permissions**，確認允許 GitHub Actions 建立 Pull Request（GitHub 畫面通常為 **Allow GitHub Actions to create and approve pull requests**）。若組織層級不允許，需改採獨立 GitHub App token，不能放寬為自動 push main。
3. 合併建立此流程的 PR。之後才能從 **Actions → Codex 每週自動優化（只建立待審核 PR） → Run workflow** 手動測試，或等待排程。
4. 第一次檢查：確認 Codex 能執行、所有離線回歸測試通過、產生的修改只在允許的路徑，以及草稿 PR 未直接影響正式網站。

## 重要限制
- **未合併本設定 PR、未設金鑰前，不代表自動優化已開始。** 沒有金鑰時排程會顯示失敗且不會呼叫 API。
- 這是自動找問題、改碼與建立待審核 PR，不是無限制修到完全正確，也不代表已經核對真實的官方行情。
- 網站的 **官方行情來源正確性** 須由既有稽核及額外正式資料驗證處理；不得以本流程的模擬資料或離線測試通過當作官方資料正確的證據。
- 修改 PR 產生時，GitHub 使用預設 `GITHUB_TOKEN` 建立的 PR 可能不會再次觸發某些 `pull_request` 工作流程。因此本流程在提出 PR 前強制跑離線測試，正式合併前仍應人工審查。
- 每週一次且每次僅改善一項，有助於控制 API 成本及變更風險；需求成熟後可再擴大範圍。
