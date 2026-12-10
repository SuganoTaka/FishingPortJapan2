import AppShell from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default function Page() {
  // Google Maps のキーはサーバー側で実行時に読む（ビルドし直さずに切り替えられる）
  const googleApiKey =
    process.env.GOOGLE_MAPS_API_KEY ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ||
    "";
  const googleMapId =
    process.env.GOOGLE_MAPS_MAP_ID ||
    process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID ||
    "DEMO_MAP_ID";

  // WindTide（別アプリ）をモーダル表示するためのベースURL
  const windtideUrl =
    process.env.WINDTIDE_URL || process.env.NEXT_PUBLIC_WINDTIDE_URL || "";

  // ノット手帖（別プロジェクト STFK）の公開パス
  const notebookUrl =
    process.env.NOTEBOOK_URL || process.env.NEXT_PUBLIC_NOTEBOOK_URL || "/fishing-knots/index.html";

  return (
    <AppShell
      googleApiKey={googleApiKey}
      googleMapId={googleMapId}
      windtideUrl={windtideUrl}
      notebookUrl={notebookUrl}
    />
  );
}
