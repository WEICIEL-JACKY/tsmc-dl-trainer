# 台積電技術員 AI 應徵特訓系統

手機優先的離線練習 PWA，給準備高雄 F22／台南廠製造技術員筆試與面試的人使用。題庫、配題、間隔複習與面試評分都在裝置上完成，不需要 API 金鑰。

本系統為個人應徵練習與學習追蹤工具，非台積電官方網站或官方測驗。

## 功能

- 今日特訓：英文 20、數學 7、長字 5、主管／HR 2、適性與半導體 3，並說明今日為什麼這樣配題
- 30 天日曆：未開始／進行中／已完成。做完可開下一輪，不會被鎖住
- 20 分鐘模擬考、自由練習、錯題重練、單字閃卡（含英文發音）、完整模擬
- 數學 8 類會依弱項加重，並用動態規則換數字；有圖的題會畫長條、折線、表格或圓餅
- 每題都標來源：官方參考資料、公開面試回憶、系統自編模擬
- 面試教練：文字或中文語音，九個面向評分、紅旗、可轉移強項、追問，以及須換成自己經歷的範本
- 儀表板：正確率、7／30 日趨勢、雷達圖、準備度（標明不是官方錄取機率）
- 產生給 Jacky 的唯讀進度連結；匯出備份、同步碼可在手機與電腦之間搬進度

## 開發

```bash
npm install
npm test
npm run typecheck
npm run build
npm run preview
```

預覽位址是 `http://127.0.0.1:4173/tsmc-dl-trainer/`。正式站為 [https://weiciel-jacky.github.io/tsmc-dl-trainer/](https://weiciel-jacky.github.io/tsmc-dl-trainer/)。

GitHub Pages 請選 **GitHub Actions** 作為來源。推上 `main` 後，`.github/workflows/deploy.yml` 會建置並部署 `dist/`。

## 題庫

`seed-data/dataset.json` 是已核對的題庫：官方單字 PDF 288 字、補充與超長單字、66 題靜態數學、28 條動態數學規則、59 題適性／半導體、33 題主管與 HR。動態出題沿用 `seed-data/math_engine_reference.js` 的規則。
