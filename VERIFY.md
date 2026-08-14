# GeoJSON Map Editor (Phase 1)

VSCode 拡張機能: `.geojson` を内蔵マップ(オフライン / エアギャップ対応)で開いて表示・編集する。

## 実装状況
- **Phase 1 (完了)**: `.geojson` のカスタムエディタ化、webview の React+TS 化、
  内蔵 PMTiles ベースマップ表示、既存 GeoJSON のマップ描画、ホスト⇔webview 双方向同期。
- **Phase 2 (完了)**: 作図ツールバー(編集/点/線/面/円/削除)、Draw/Modify/Snap/Translate、
  選択ハイライト＋頂点●、Circle の Point+radius 変換、作図→ドキュメント反映(edit 同期)。
- **Phase 3 (完了)**: プロパティ編集パネル、ワークスペース settings.json の
  `geojson-edit.fields`(string/number/boolean/enum)によるフィールド定義。
- **仕上げ (完了)**: データ保全(feature id / top-level 独自メンバー保持)、
  新規作成コマンド＋空ファイル雛形、初回ロードでデータ範囲にズーム、
  webview の minify、`.vsix` パッケージ化(`npm run package`)。

## フィールド定義(Phase 3)
ワークスペース `settings.json` に定義する(例):
```json
"geojson-edit.fields": [
  { "key": "name", "type": "string", "label": "名称" },
  { "key": "category", "type": "enum", "label": "分類", "options": ["都市", "経路"] },
  { "key": "population", "type": "number", "label": "人口" },
  { "key": "visited", "type": "boolean", "label": "訪問済み" }
]
```
- 「✏️ 編集」で地物を選択すると右側にプロパティパネルが出る。
- **選択中の編集はすべて下書き**。地図上でのドラッグ/頂点編集、パネルの座標・プロパティ入力のいずれも、**「更新」ボタンを押すまでファイルに保存されない**(未確定時は「未確定の変更」表示)。
  - **「更新」**で下書きをまとめて確定・保存。**「取消」/Esc/空白クリック/別地物の選択/ツール切替**で下書きを破棄し、選択時の状態へ復元。
  - 空欄のプロパティはキー削除。左パネル最下部の「フィールド設定を開く」またはコマンド `GeoJSON Edit: フィールド設定を開く` で設定画面へ。
- **name / color(組み込み)**: 設定が無くても常にパネルに表示。`name` は地図上にラベル表示(編集中も表示)、`color` はカラーピッカーで HEX 着色(点=マーカー/線=線色/面・円=枠線＋半透明の塗り)。**編集中も実際の色で表示し即時反映**(編集中は輪郭が点線)。「クリア」で既定色。
- **座標(緯度経度)の表示・編集**: パネル上部の「座標」で選択地物の座標を編集できる。
  - 点=緯度経度、円=中心の緯度経度＋半径(m)、線・面=頂点の表(各行を編集、＋で頂点追加/×で削除。線は2点・面のリングは3点を下限に維持)。入力欄は**緯度/経度の順**。
  - 座標の入力欄に**フォーカスすると対応する地図の頂点がハイライト**(円は中心)。
  - **パネル入力は Enter またはフォーカスアウトで地図の図形へ即反映**(保存は「更新」時)。プロパティ入力も同様に Enter/フォーカスアウトで反映(チェック/選択は即時)。
  - **地図優先**: 地図でドラッグ/頂点編集すると、パネルの値は地図の値で上書きされる。

## 使い方(Phase 2)
- **左パネル**で操作:
  - **新規Feature追加**: ボタン→メニューから 点 / 線 / 面 / 円 を選んで地図上に作図(線・面はダブルクリックで確定)。1つ作図すると**自動選択され編集**に移る。
  - **Feature 一覧**: 行(または ✏️)クリックで選択し**その地物へパン/ズーム**。**🗑** で削除(`Ctrl+Z` で復元)。各行の先頭に**形状アイコン**(点=●/線=折れ線/面=多角形/円=○)を表示。
  - **並び替え**: 一覧見出しの「並び」で **名前順**(既定) / **種別順**(点→線→面→円、同種内は名前順)を選択。いずれも昇順。`name` 未設定の地物は末尾にファイル記述順で並び、表示される `点 #3` の番号はファイル内の位置に固定(並べ替えても変わらない)。
- 選択中の編集: 頂点ドラッグ / **Shift+ドラッグで平行移動**(全図形) / 円のふちでリサイズ / **Alt+クリックで頂点削除**(線2点・面リング3点を下限)。
- 削除: 選択して **Delete / Backspace** キー、または一覧の 🗑。
- 編集の解除は、空白をクリック または **Esc キー**。
- **コピー＆ペースト**: 選択中に **Ctrl+C**(Mac は Cmd+C)でコピー、**Ctrl+V** で少しずらして複製(同一エディタ内。円も複製可)。
- 作図・編集・削除は約0.3秒後にファイルへ反映(dirty 表示)。`Ctrl+S` で保存。
- テキストで開き直すと GeoJSON を確認可能。円は中心 Point + `properties.radius`(メートル)。

## 前提
- `media/world.pmtiles` (約 3.8MB) が配置済みであること。

## ビルドと実行
1. `npm install`
2. `npm run build`
3. VSCode でこのフォルダを開き **F5**(「Run Extension」)→ Extension Development Host が起動。
4. その新しいウィンドウで `samples/sample.geojson` を開く
   (自動的に GeoJSON Map Editor で開く。テキストで開き直すには
   エディタ右上「…」→「Reopen With…」→ Text Editor)。

## 期待する動作
- 世界の輪郭(青線)の上に、東京の点(橙)・東京↔大阪の線(黄)・パリ近郊のポリゴン(水色)が表示される。
- テキストエディタで開き直して座標を書き換えて保存 → マップ側に反映(update 同期)。
- (Phase 2 で)マップ上の作図がファイルへ反映される(edit 同期)。

## テストと CI
`npm run verify` で型検査 → ビルド → テスト → オフライン検査 → 依存監査を通す(CI と同内容)。

- `test/extension/documentText.test.ts` — 無変更判定(改行コード/末尾改行/キー順)の単体テスト。
- `test/extension/replaceDocument.test.ts` — `samples/sample.geojson` を使った書き込み判定(#17 回帰)。
- `test/extension/webviewHtml.test.ts` — CSP。外部ホストを許可していないこと。
- `test/webview/geojsonRoundTrip.test.ts` — id / 独自メンバー / 円 / bbox の往復。
- `test/webview/mapController.test.ts` — 選択・解除で `edit` を送らないこと(#17 回帰)、
  下書きの確定/取消、**Feature の並び順が編集で入れ替わらないこと**、`dispose()` の後始末。
- `test/webview/circle.test.ts` — 円半径の緯度補正。

webview のテストは jsdom 上で本物の OpenLayers を動かす(地図サイズ 0 のため描画は走らない)。

## Feature の並び順
`VectorSource.getFeatures()` は R-tree 順を返すため、**ジオメトリを編集すると順序が入れ替わる**。
そのままではファイル全体の並びが変わって差分が膨らみ、`#N` ラベルもずれるため、
読み込み順(その後は作図順)を `WeakMap` で覚えて `orderedFeatures()` で安定化している。
保存内容と Feature 一覧の両方がこの順序を使う。

## 双方向同期の仕組み
- ファイルは通常の TextDocument のまま。編集は WorkspaceEdit 経由なので dirty 状態・
  Undo/Redo・保存・差分表示がすべて VSCode 標準で機能する。
- host → webview: `init` / `update`、webview → host: `ready` / `edit`
  (`src/extension/protocol.ts`)。
- **選択/選択解除はファイルを変更しない**: 選択中の見た目はレイヤ側の style 関数で描き分ける
  (`createGeojsonLayer` に選択判定を渡す)。OpenLayers の `Select` に `style` を渡すと
  `Feature.setStyle()` が呼ばれ、これが `changefeature` を発火して実際の編集と区別できなく
  なるため、`style: null` で無効化している。
- **内容が変わらない `edit` は書き込まない**: webview は常に全文を再シリアライズして送るため、
  内容が同じでも整形(キー順・インデント・改行コード・末尾改行)が元ファイルと一致しない。
  ホスト側では改行コードと末尾改行を元ファイルに合わせたうえで JSON として同値かを比較し、
  同値なら WorkspaceEdit を発行しない(何も編集していないのに dirty になるのを防ぐ)。
  書き込む場合も元ファイルの改行コードを維持するので、差分が全行に広がらない。
