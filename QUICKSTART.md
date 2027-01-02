# 快速開始：改圖 → 驗證 → 部署

新對話先讀這一份就能動手。網站：https://maxis1718.github.io/skg-design/ ，push `main` 後約 1 分鐘自動部署。

## 1. 開始

```sh
# 容器裡沒有 repo 時，先用 add_repo（access: push）加入 maxis1718/skg-design，再照它給的指令 clone 到 /home/claude/skg-design
cd /home/claude/skg-design && git pull --ff-only
sed -n '/設計師原則/,/^- Current workflow/p' AGENTS.md   # 必讀，只讀這段
grep -n "master-bed" AGENTS.md src/project.json          # 之後用物件 id 查，不要整份讀
python3 tools/records.py show object master-bed
```

`AGENTS.md` 約 130 KB，是歷史紀錄；新的紀錄蓋過舊的。不要整份讀 AGENTS.md、project.json、dist、PDF。

## 2. 改哪裡

| 要改 | 檔案 |
| --- | --- |
| 尺寸、位置、名稱、插座、待辦、釘選 | `src/project.json` |
| 平面圖上的家具線條 | `src/furniture-*.svg`（用 `data-layout="<物件 id>"` 找） |
| 立面 | `project.json → elevations`（資料）、`src/elevation.js`（畫法） |
| 切換、按鈕、互動 | `src/app.js`、`src/shell.html`、`src/style.css` |
| 英文 | `src/i18n.json` 的 `en`（中文原文 → 英文） |

`dist/` 是產物，不改。`RECORD_INDEX.md` 由 build 產生，不手改。

**移動或改一件家具，這幾處要一起改：**
1. 家具 SVG 的座標
2. `objects[].bounds_pt`、`dimensions`、`notes`；換房間再改 `room_id`、`code`
3. 有方案的房間：`roomVersions.<房間>[].objectOverrides`（會蓋過物件本身）
4. `clearances`（選取時畫的距離線）和 `rooms[].plan`（文字區的距離）
5. 跟著它走的插座、天花電源：`electrical.points`

## 3. 座標

- 單位是 PDF pt，左上原點：**1 pt = 3.5277778 cm**，cm × 0.283465 = pt。
- `bounds_pt` = [左, 上, 右, 下]。
- 房間淨尺寸看 `rooms[].bounds_pt`。這些是圖面換算，不是現場實量。

## 4. 方案 A／B／C

- 資料在 `roomVersions.<房間>`，圖在 SVG 的 `<g data-<房間>-plan="<id>">`，對應表是 `app.js` 的 `*_KEYS`，第一個是預設。
- 網址：`?master=b`、`?study=c`、`?kid=b`；其他參數 `?power=1`、`?light=1`、`?net=1`、`?lang=en`、`?view=`、`?scheme=`。
- 直接開某物件：`#object-<id>`；房間：`#<房間 id>`；全屋：`#floor`。
- 只在某方案出現的物件或插座用 `onlyMaster` 這類標籤。插座是實體裝好的，兩案都要看得到，不要隨便加。

## 5. 驗證

```sh
npm run verify                                           # 清英文 → build → check，要看到 PASS
npm run shot -- "?master=b#object-master-bed" qa/a.png   # 截圖；可加 x,y,w,h 裁切、--mobile、--power
```

- 缺英文時會列出來，補進 `src/i18n.json` 再跑一次。
- **截圖一定要打開看**：標示有沒有疊字、家具有沒有壓到牆、門、窗簾、拉門。
- 檢查人走的路（60 以上）、門片和抽屜打開的範圍、插座有沒有被擋。

## 6. 部署

```sh
git add -A src tools AGENTS.md RECORD_INDEX.md && git commit -m "一句話講改了什麼" && git push origin main
gh run list -R maxis1718/skg-design -L 1                 # 看到 success 才算上線
```

- 屋主要求改圖，就是改完直接 push，不用再問。
- 換圖片要改檔名，不然會看到舊的快取。
- 影響以後判斷的決定，在 `AGENTS.md` 最後加一行（日期＋決定）。

## 7. 踩過的坑

- **書房拉門有封板**：桌子直接貼齊封板線（y 269.23），不用再留距離。
- **窗簾盒深 15**：家具離窗那面牆至少 20，布才不會被夾。
- **`check.mjs` 有鎖定的決定**（例如某房間只能有哪幾個方案）：屋主改變決定時，連同那條 assert 一起改。
- **主臥 `objectOverrides` 一定要有 `bounds_pt`**，不然 check 會壞。
- **房名和標示容易疊在一起**：距離線避開房名，放不下就只寫在文字區。

## 8. 回覆屋主

繁體中文、單位 cm、結論先講、條列、越短越好。不用東南西北，講「靠陽台那側」「床尾」。附一張截圖。只改他要的，發現衝突要主動講。
