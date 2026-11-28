# Kiwi Studio — Kiwi TCMS 専用フロントエンド

複数プロジェクト共通の Kiwi TCMS サーバーに接続して使う、操作性に特化した専用 Web UI（React + Vite + TypeScript / Python + FastAPI）です。

## 特徴
- **認証不要（個人開発向け自動接続）**: `~/.config/kiwi-tcms/.env.kiwi` または `~/.gemini/config/skills/kiwi-browser-test/.env.kiwi` から認証情報を自動読み込み
- **ダッシュボード**: Product 別のテスト計画・ケース・最新 TestRun の進捗率を一覧表示
- **3ペイン TestPlan / TestCase 管理**: 画面遷移なしで Markdown 編集・プレビュー、一括ステータス変更、一括タグ操作、選択ケースからの TestRun 作成
- **TestRun 実行ワークベンチ**: スプリットビュー + 1クリック/キーボードショートカット（`J`/`K` 移動、`1`–`5` 判定）+ 連続実行モード + コメント・証跡添付
- **入出力 & 仕様書同期 GUI**: CSV / Markdown のインポート・エクスポート、`sync_kiwi_specs.py` の Dry-run プレビューと実行

## クイックスタート（ローカル開発）

```bash
cd ~/tools/kiwi-ui
./dev.sh
```

- Frontend: http://localhost:5173
- Backend API: http://localhost:8787
- API Docs: http://localhost:8787/docs

## Docker Compose で常駐起動

```bash
cd ~/tools/kiwi-ui
docker compose up -d --build
```

- Web UI: http://127.0.0.1:8090
# kiwi-ui
