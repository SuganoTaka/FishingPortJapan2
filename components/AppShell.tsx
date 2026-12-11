"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import MapView from "./MapView";
import Sidebar, { type KindFilter, type ListItem } from "./Sidebar";
import PortDetail from "./PortDetail";
import ShopDetail from "./ShopDetail";
import { haversineKm } from "@/lib/geo";
import { jstNowLocal } from "@/lib/tide";
import { portTitle } from "@/lib/port";
import type {
  FishDataset,
  LatLon,
  Port,
  PortDataset,
  Selection,
  Shop,
  ShopDataset,
} from "@/lib/types";

interface AppShellProps {
  googleApiKey?: string;
  googleMapId?: string;
  windtideUrl?: string;
  notebookUrl?: string;
  shikakeUrl?: string;
}

const KIND_TYPE_CODES = {
  f: [
    { code: "1", label: "第1種" },
    { code: "2", label: "第2種" },
    { code: "3", label: "第3種" },
    { code: "4", label: "第4種" },
    { code: "5", label: "第5種" },
  ],
  h: [
    { code: "11", label: "国際戦略港湾" },
    { code: "12", label: "国際拠点港湾" },
    { code: "13", label: "重要港湾" },
    { code: "14", label: "地方港湾" },
    { code: "15", label: "その他港湾" },
  ],
};

function BrandMark() {
  return (
    <svg width="30" height="30" viewBox="0 0 30 30" aria-hidden="true" className="shrink-0">
      <circle cx="15" cy="15" r="13.4" fill="none" stroke="currentColor" strokeWidth="1.1" opacity="0.55" />
      <path
        d="M2.4 17.6c3.1 0 3.1-2.6 6.2-2.6s3.1 2.6 6.2 2.6 3.1-2.6 6.2-2.6 3.1 2.6 6.2 2.6"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path d="M15 6.6v4.2" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <circle cx="15" cy="13" r="1.7" fill="currentColor" />
    </svg>
  );
}

export default function AppShell({
  googleApiKey = "",
  googleMapId = "DEMO_MAP_ID",
  windtideUrl = "",
  notebookUrl = "/fishing-knots/index.html",
  shikakeUrl = "/shikake/index.html",
}: AppShellProps) {
  const [dataset, setDataset] = useState<PortDataset | null>(null);
  const [shopData, setShopData] = useState<ShopDataset | null>(null);
  const [fish, setFish] = useState<FishDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<KindFilter>("all");
  const [pref, setPref] = useState("");
  const [typeCode, setTypeCode] = useState("");

  const [me, setMe] = useState<LatLon | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [byDistance, setByDistance] = useState(false);

  const [selected, setSelected] = useState<Selection>(null);
  const [focusPoint, setFocusPoint] = useState<LatLon | null>(null);
  const [focusToken, setFocusToken] = useState(0);
  const [routeGeometry, setRouteGeometry] = useState<[number, number][] | null>(null);
  const [listOpen, setListOpen] = useState(false);

  const currentMonth = useMemo(() => Number(jstNowLocal().slice(5, 7)), []);
  const [month, setMonth] = useState(currentMonth);

  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch("/data/ports.json").then(async (r) => {
        if (!r.ok) throw new Error(`港データの取得に失敗 (${r.status})`);
        return (await r.json()) as PortDataset;
      }),
      fetch("/data/shops.json")
        .then(async (r) => (r.ok ? ((await r.json()) as ShopDataset) : null))
        .catch(() => null),
      (async () => {
        try {
          const r = await fetch("/api/fish");
          if (r.ok) return (await r.json()) as FishDataset;
        } catch {
          /* フォールバックへ */
        }
        try {
          const r = await fetch("/data/fish-species.json");
          if (r.ok) return (await r.json()) as FishDataset;
        } catch {
          /* 取得できなければ魚情報なしで動かす */
        }
        return null;
      })(),
    ])
      .then(([ports, shops, fishData]) => {
        if (!alive) return;
        setDataset(ports);
        setShopData(shops);
        setFish(fishData);
        setLoading(false);

        const params = new URLSearchParams(window.location.search);
        const portId = params.get("p");
        const shopId = params.get("s");
        if (portId) {
          const hit = ports.ports.find((p) => p.i === portId);
          if (hit) {
            setSelected({ kind: "port", port: hit });
            setFocusPoint({ lat: hit.la, lon: hit.lo });
            setFocusToken(1);
          }
        } else if (shopId && shops) {
          const hit = shops.shops.find((s) => s.i === shopId);
          if (hit) {
            setSelected({ kind: "shop", shop: hit });
            setFocusPoint({ lat: hit.la, lon: hit.lo });
            setFocusToken(1);
          }
        }
      })
      .catch((err) => {
        if (!alive) return;
        setLoadError(String(err?.message ?? err));
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const locate = useCallback(() => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setLocationError("このブラウザは位置情報に対応していません");
      return;
    }
    setLocating(true);
    setLocationError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setMe({ lat: pos.coords.latitude, lon: pos.coords.longitude });
        setLocating(false);
        setByDistance(true);
      },
      (err) => {
        setLocating(false);
        setLocationError(
          err.code === err.PERMISSION_DENIED
            ? "位置情報の利用が許可されていません。ブラウザの設定から許可してください。"
            : "現在地を取得できませんでした。電波状況を確認して再度お試しください。"
        );
      },
      { timeout: 12000, maximumAge: 60000 }
    );
  }, []);

  const selectPort = useCallback((p: Port) => {
    setSelected({ kind: "port", port: p });
    setFocusPoint({ lat: p.la, lon: p.lo });
    setFocusToken((n) => n + 1);
    setListOpen(false);
    try {
      window.history.replaceState(null, "", `${window.location.pathname}?p=${p.i}`);
    } catch {
      /* noop */
    }
  }, []);

  const selectShop = useCallback((s: Shop) => {
    setSelected({ kind: "shop", shop: s });
    setFocusPoint({ lat: s.la, lon: s.lo });
    setFocusToken((n) => n + 1);
    setListOpen(false);
    try {
      window.history.replaceState(null, "", `${window.location.pathname}?s=${s.i}`);
    } catch {
      /* noop */
    }
  }, []);

  const closeDetail = useCallback(() => {
    setSelected(null);
    setRouteGeometry(null);
    try {
      window.history.replaceState(null, "", window.location.pathname);
    } catch {
      /* noop */
    }
  }, []);

  const ports = useMemo(() => dataset?.ports ?? [], [dataset]);
  const shops = useMemo(() => shopData?.shops ?? [], [shopData]);

  const typeOptions = useMemo(() => {
    if (kind === "f") return KIND_TYPE_CODES.f;
    if (kind === "h") return KIND_TYPE_CODES.h;
    return [...KIND_TYPE_CODES.f, ...KIND_TYPE_CODES.h];
  }, [kind]);

  const normalizedQuery = query.trim().toLowerCase().replace(/\s+/g, "");

  const filteredPorts = useMemo(() => {
    if (kind === "s") return [];
    let list = ports;
    if (kind === "f" || kind === "h") list = list.filter((p) => p.k === kind);
    if (pref) list = list.filter((p) => p.p === pref);
    if (typeCode) list = list.filter((p) => String(p.tc) === typeCode);
    if (normalizedQuery) {
      list = list.filter((p) => {
        const hay = `${p.n}${p.p}${p.a}${p.code}`.toLowerCase().replace(/\s+/g, "");
        return hay.includes(normalizedQuery);
      });
    }
    return list;
  }, [ports, kind, pref, typeCode, normalizedQuery]);

  const filteredShops = useMemo(() => {
    if (kind === "f" || kind === "h") return [];
    let list = shops;
    if (pref) list = list.filter((s) => s.p === pref);
    if (normalizedQuery) {
      list = list.filter((s) => {
        const hay = `${s.n}${s.a}${s.p}`.toLowerCase().replace(/\s+/g, "");
        return hay.includes(normalizedQuery);
      });
    }
    return list;
  }, [shops, kind, pref, normalizedQuery]);

  const items = useMemo(() => {
    const out: ListItem[] = [];
    for (const p of filteredPorts) {
      out.push({
        key: `p:${p.i}`,
        kind: "port",
        title: portTitle(p),
        badge: p.t,
        sub: `${p.p}${p.a && p.a !== p.p ? ` ${p.a}` : ""}`,
        lat: p.la,
        lon: p.lo,
        port: p,
      });
    }
    for (const s of filteredShops) {
      out.push({
        key: `s:${s.i}`,
        kind: "shop",
        title: s.n,
        badge: "釣具店",
        sub: s.a,
        lat: s.la,
        lon: s.lo,
        shop: s,
      });
    }

    if (byDistance && me) {
      out.sort(
        (a, b) =>
          haversineKm(me, { lat: a.lat, lon: a.lon }) -
          haversineKm(me, { lat: b.lat, lon: b.lon })
      );
    } else if (filteredShops.length) {
      const order = (it: ListItem) => (it.kind === "port" ? 0 : 1);
      out.sort((a, b) => {
        if (a.kind !== b.kind) return order(a) - order(b);
        return a.title.localeCompare(b.title, "ja");
      });
    }
    return out;
  }, [filteredPorts, filteredShops, byDistance, me]);

  const onKind = (v: KindFilter) => {
    setKind(v);
    setTypeCode("");
  };

  const onSelectItem = (item: ListItem) => {
    if (item.port) selectPort(item.port);
    else if (item.shop) selectShop(item.shop);
  };

  const selectedKey =
    selected?.kind === "port" ? `p:${selected.port.i}` : selected?.kind === "shop" ? `s:${selected.shop.i}` : null;

  const total = ports.length + shops.length;

  const sidebar = (withClose: boolean) => (
    <Sidebar
      items={items}
      total={total}
      loading={loading}
      query={query}
      onQuery={setQuery}
      kind={kind}
      onKind={onKind}
      pref={pref}
      onPref={setPref}
      typeCode={typeCode}
      onTypeCode={setTypeCode}
      prefectures={dataset?.prefectures ?? []}
      typeOptions={typeOptions}
      byDistance={byDistance}
      onToggleDistance={() => setByDistance((v) => !v)}
      me={me}
      onLocate={locate}
      locating={locating}
      selectedKey={selectedKey}
      onSelect={onSelectItem}
      onClose={withClose ? () => setListOpen(false) : undefined}
    />
  );

  return (
    <div className="h-dvh flex flex-col overflow-hidden bg-paper">
      <header className="shrink-0 h-[var(--header-h)] border-b border-ink/15 bg-paper-2/95 backdrop-blur-sm z-[950]">
        <div className="h-full px-2.5 sm:px-4 flex items-center gap-2 sm:gap-3">
          <div className="flex shrink-0 items-center gap-2 text-ink whitespace-nowrap">
            <BrandMark />
            <div className="leading-none">
              <span className="font-display text-[17px] tracking-[0.02em]">潮見帖</span>
              <span className="ml-2 hidden sm:inline eyebrow align-middle">SHIOMI-CHO</span>
            </div>
          </div>

          <span className="hidden md:block h-6 w-px bg-rule mx-1" />

          <span className="hidden md:flex items-center gap-1.5 text-[10.5px] text-ink-3">
            <span className="inline-flex items-center gap-1">
              <span className="w-[9px] h-[9px] rounded-full bg-port ring-1 ring-white" /> 漁港
              <span className="num ml-0.5">{dataset?.counts.fishing.toLocaleString("ja-JP") ?? "—"}</span>
            </span>
            <span className="inline-flex items-center gap-1 ml-2">
              <span className="w-[9px] h-[9px] rounded-[2px] bg-harbor ring-1 ring-white" /> 港湾
              <span className="num ml-0.5">{dataset?.counts.harbor.toLocaleString("ja-JP") ?? "—"}</span>
            </span>
            <span className="inline-flex items-center gap-1 ml-2">
              <span className="w-[9px] h-[9px] rotate-45 bg-shop ring-1 ring-white" /> 釣具店
              <span className="num ml-0.5">{shopData?.count.toLocaleString("ja-JP") ?? "—"}</span>
            </span>
          </span>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={locate}
              disabled={locating}
              aria-label={locating ? "現在地を取得中" : "現在地を取得"}
              title={locating ? "現在地を取得中" : "現在地を取得"}
              className="inline-flex shrink-0 items-center gap-1.5 px-2 sm:px-2.5 py-1.5 border border-ink/30 text-[11.5px] whitespace-nowrap hover:border-ink hover:bg-paper transition-colors disabled:opacity-50"
            >
              <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                <circle cx="6" cy="6" r="2.2" fill="none" stroke="currentColor" strokeWidth="1.2" />
                <path d="M6 0.8v2M6 9.2v2M0.8 6h2M9.2 6h2" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
              </svg>
              <span className="hidden sm:inline">{locating ? "取得中…" : "現在地"}</span>
            </button>
            <a
              href={notebookUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="ノット手帖（釣り糸の結び方ガイド）を開く"
              className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 border border-teal text-teal text-[10.5px] sm:text-[11.5px] whitespace-nowrap hover:bg-teal hover:text-paper-2 transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M4 2.5c2 0 2 2.6 4 2.6s2-2.6 4-2.6 2 2.6 2 2.6-2 2.6-4 2.6-4 2.6-4 2.6 2 2.6 4 2.6 4-2.6 4-2.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
                <circle cx="8" cy="8" r="1.1" fill="currentColor" />
              </svg>
              ノット手帖
            </a>
            <a
              href={shikakeUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="仕掛帖（仕掛けの組み方ガイド）を開く"
              className="inline-flex shrink-0 items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1.5 border border-teal text-teal text-[10.5px] sm:text-[11.5px] whitespace-nowrap hover:bg-teal hover:text-paper-2 transition-colors"
            >
              <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true">
                <path
                  d="M3.5 2.5v6.2a2.4 2.4 0 0 0 4.8 0V5.3a1.2 1.2 0 0 0-2.4 0v5.6"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                />
                <path d="M8.3 13.6l1.6-1.5M8.3 13.6l-.1-2.1" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
              </svg>
              仕掛帖
            </a>
            <button
              type="button"
              onClick={() => setListOpen(true)}
              className="lg:hidden shrink-0 px-2 sm:px-2.5 py-1.5 bg-ink text-paper-2 text-[11px] sm:text-[11.5px] whitespace-nowrap"
            >
              一覧
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 relative flex">
        <aside className="hidden lg:block w-[352px] xl:w-[376px] shrink-0 min-h-0">
          {sidebar(false)}
        </aside>

        {listOpen && (
          <div className="lg:hidden fixed inset-0 z-[1000] bg-ink/30" onClick={() => setListOpen(false)}>
            <div
              className="absolute inset-x-0 bottom-0 top-[10vh] bg-paper-2 anim-rise"
              onClick={(e) => e.stopPropagation()}
            >
              {sidebar(true)}
            </div>
          </div>
        )}

        <main className="relative flex-1 min-w-0 min-h-0">
          {loadError && (
            <div className="absolute inset-0 z-[600] flex items-center justify-center bg-paper chart-paper p-6">
              <div className="border border-signal/40 bg-paper-2 p-4 max-w-md">
                <p className="text-[13px] font-semibold text-signal">データを読み込めませんでした</p>
                <p className="mt-1 text-[11.5px] text-ink-2">{loadError}</p>
              </div>
            </div>
          )}

          <MapView
            ports={filteredPorts}
            shops={filteredShops}
            selectedPortId={selected?.kind === "port" ? selected.port.i : null}
            selectedShopId={selected?.kind === "shop" ? selected.shop.i : null}
            onSelectPort={selectPort}
            onSelectShop={selectShop}
            me={me}
            routeGeometry={routeGeometry}
            focusPoint={focusPoint}
            focusToken={focusToken}
            googleApiKey={googleApiKey || undefined}
            googleMapId={googleMapId}
          />

          {locationError && !selected && (
            <div className="absolute left-1/2 -translate-x-1/2 top-3 z-[600] max-w-[92%]">
              <div className="flex items-start gap-2 bg-paper-2 border border-signal/40 px-3 py-2 shadow-panel">
                <span className="text-[11px] text-ink-2">{locationError}</span>
                <button
                  type="button"
                  onClick={() => setLocationError(null)}
                  aria-label="閉じる"
                  className="text-ink-3 hover:text-ink shrink-0"
                >
                  <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                    <path d="M1 1l8 8M9 1L1 9" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
                  </svg>
                </button>
              </div>
            </div>
          )}

          {!selected && !loadError && (
            <div className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-6 z-[550] hidden sm:block">
              <div className="bg-paper-2/95 border border-ink/20 px-3 py-1.5 text-[10.5px] text-ink-2 shadow-panel">
                マーカーをタップすると、釣りもの・潮・天気・店舗情報が見られます
              </div>
            </div>
          )}

          {selected && (
            <div
              className="
                anim-slide z-[900]
                fixed inset-x-0 bottom-0 top-[16vh] border-t border-ink/20 shadow-float
                lg:absolute lg:inset-y-0 lg:top-0 lg:right-0 lg:left-auto lg:w-[430px] xl:w-[456px]
                lg:border-t-0 lg:border-l
              "
            >
              {selected.kind === "port" ? (
                <PortDetail
                  port={selected.port}
                  fish={fish}
                  me={me}
                  month={month}
                  currentMonth={currentMonth}
                  onMonthChange={setMonth}
                  onResetMonth={() => setMonth(currentMonth)}
                  onClose={closeDetail}
                  onRouteGeometry={setRouteGeometry}
                  locating={locating}
                  locationError={locationError}
                  onRequestLocation={locate}
                  windtideUrl={windtideUrl || undefined}
                />
              ) : (
                <ShopDetail
                  shop={selected.shop}
                  ports={ports}
                  me={me}
                  onClose={closeDetail}
                  onSelectPort={selectPort}
                />
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
