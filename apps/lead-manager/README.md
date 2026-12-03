# bescode Lead Manager

東京/大阪の営業候補をGoogle Places APIで取得し、ブラウザで同期管理するためのWEBアプリです。東京はフィットネスジム、美容室、飲食店、大阪はタクシー会社を対象にします。

## 特徴

- `Leads`、接触履歴、商談パイプラインを1つの画面で管理
- Server-Sent Eventsで複数ブラウザ間の更新を同期
- データは `apps/lead-manager/data/state.json` に保存
- Google Places APIキーはサーバー側環境変数だけで扱い、ブラウザに出さない
- 日次API上限をアプリ側でも制限
- 地域タブで東京/大阪を切り替え、大阪タブではタクシー会社を取得
- リード画面からメールアドレス・電話番号付きの連絡先CSVをダウンロード

## 起動

PowerShellで起動する場合:

```powershell
.\apps\lead-manager\start.ps1
```

実行後にGoogle Maps APIキーを聞かれます。キーは環境変数としてその場で渡すだけで、ファイルには保存しません。

PowerShellの実行ポリシーで `.ps1` がブロックされる場合は、次の `.cmd` を使います。

```powershell
.\apps\lead-manager\start.cmd
```

Node.jsを通常インストール済みの場合は、次の方法でも起動できます。

```powershell
$env:GOOGLE_MAPS_API_KEY="YOUR_API_KEY"
$env:LEAD_MANAGER_PASSWORD="TEAM_PASSWORD"
node apps/lead-manager/server.mjs
```

API取得をまだしない場合は、APIキーなしでも起動できます。

```powershell
node apps/lead-manager/server.mjs
```

ブラウザで開くURL:

```text
http://localhost:4273
```

## API制限

Google Cloud ConsoleのAPIキー制限では、今回の用途なら `Places API` を選びます。

このアプリはGoogle Mapsを画面に表示しないため、通常は `Maps JavaScript API` は不要です。現在地取得もしないため、`Geolocation API` も不要です。

アプリ側の初期設定では、Text Searchを1日12リクエストまでに制限しています。東京都3業種×50件の取得目安は約9リクエスト、大阪タクシー会社50件の取得目安は約3リクエストです。

## チーム共有

今のアプリはローカルNodeサーバーです。共有方法は3段階あります。

1. 同じWi-Fi内で共有する
   - 起動したPCのローカルIPを確認し、チームメンバーに `http://<PCのIP>:4273/` のように共有します。
   - WindowsファイアウォールでNode.jsの受信を許可する必要があります。

2. 小規模に安全共有する
   - TailscaleやCloudflare Tunnelを使い、URLを知っているメンバーだけがアクセスできるようにします。
   - `LEAD_MANAGER_PASSWORD` は必ず設定します。

3. 本番運用にする
   - Render、Railway、Fly.io、VPSなどに配置します。
   - `state.json` ではなく、SupabaseやCloudflare D1などのDBへ移行します。
   - ログインをメンバー別アカウントにします。
