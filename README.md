# Filora（フィローラ）— Phase 1 試作版

Windows のエクスプローラー風のファイル管理アプリ。React Native + Expo + TypeScript で作った Web 版の試作です。
iPad / iPhone の Safari で開いてすぐ使える形を目指しています。いつか App Store に出すための第一歩です。

## できること（Phase 1）

- **エクスプローラー風 UI**：左にフォルダーツリー、右にファイル一覧、パンくずリスト
- **表示切替**：リスト / グリッド
- **検索**：ファイル名で絞り込み（フォルダー横断）
- **並べ替え**：名前 / 更新日 / サイズ、昇順・降順
- **フォルダー作成**：今いるフォルダーの中に新しいフォルダーを作れる
- **ファイル取り込み（Web）**：ファイル選択からローカルファイルを追加。写真・PDF・動画はその場でプレビューできる
- **プレビュー**
  - 写真：アプリ内で表示
  - PDF：ブラウザー標準のビューアーで開く（iframe）
  - 動画：ブラウザー標準の video プレーヤーで再生
  - Word / Excel：公開 URL のものだけ Microsoft のオンライン表示で開く。ローカルファイルはプレビュー不可のためダウンロードを案内する（オンライン表示には公開 URL が必要なため）
  - Google Workspace（.gdoc など）：ローカルファイルとしては存在しないクラウド形式のため、プレビュー不可の旨を表示
- **サンプルファイル付き**：何も取り込まなくても、写真・PDF・動画・Office ファイルのサンプルで UI を試せる

## 技術スタック

- Expo SDK 58 / React Native 0.88 / React 19 / TypeScript（strict）
- 単一ファイル構成：`App.tsx`（フォルダーツリー・一覧・検索・並べ替え・プレビュー・取り込み）
- 依存パッケージは最小限（`expo`, `react-native`, `expo-status-bar` のみ）

## 動かし方

```bash
cd filora
npm install
npm run web        # Web 版（開発サーバー）
npm run android    # Android
npm run ios        # iOS（Mac が必要）
npm run typecheck  # tsc --noEmit
npm run export:web # Web 向け静的エクスポート
```

## ⚠️ Web 版を動かす前に必要な承認（未対応）

Web 向けのビルド（`npm run web` / `npm run export:web`）には `react-dom` と
`react-native-web` が必要ですが、**まだインストールされていません**。
インストールコマンドの承認が時間切れで未回答のため、再実行していません。

```bash
npx expo install react-dom react-native-web
```

上記の承認が得られ次第インストールして、Web エクスポートを再確認してください。
現状の確認結果：

- `npx tsc --noEmit`：✅ 通過
- `npx expo export --platform android`：✅ 成功（594 モジュール、1.5 MB の Hermes バンドルを `dist/` に出力）
- `npx expo export --platform web`：❌ 失敗 — `react-dom@19.3.0` / `react-native-web@^0.21.4` が未インストールのため

## 既知の制限（Phase 1）

- 取り込んだファイルはメモリー内のみ（ブラウザーを閉じると消える）
- iCloud / Google Drive との連携はない（サイドバー相当の案内文のみ）
- Office / Google Workspace ファイルの「中身のプレビュー」は、公開 URL やクラウド連携がないとできない

## Phase 2（予定）

- Google Drive 連携（Google アカウント連携＋ Drive API。ドキュメント等は PDF / Office 形式に変換してプレビュー）
- iCloud Drive 連携
- 取り込んだファイルの永続化（IndexedDB）
- EAS Build による iOS ネイティブ化 → TestFlight → App Store 申請準備
  - TestFlight / App Store には有料の Apple Developer Program（年 99 ドル）が必要です

## ファイル構成

```
filora/
  App.tsx        # アプリ本体（UI・状態管理・プレビュー・取り込み）
  app.json       # Expo 設定
  index.ts       # エントリーポイント
  package.json   # 依存関係・スクリプト
  assets/        # アイコン・スプラッシュ
```
