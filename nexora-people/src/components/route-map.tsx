"use client";
import { useEffect, useRef } from "react";
import L from "leaflet";
import type { CommutePlan } from "@/lib/transit/planner";
import type { Journey } from "@/lib/transit/raptor";

const dot = (color: string, label: string) =>
  L.divIcon({ className: "", iconSize: [26, 26], iconAnchor: [13, 13],
    html: `<div style="width:26px;height:26px;border-radius:50%;background:${color};color:#fff;font:600 11px Inter,sans-serif;display:grid;place-items:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(16,30,51,.35)">${label}</div>` });

function draw(map: L.Map, j: Journey, opts: { dashed?: boolean; faded?: boolean }, bounds: L.LatLngBounds) {
  for (const l of j.legs) {
    const pts: [number, number][] = l.kind === "ride" ? l.path ?? [[l.fromLat, l.fromLon], [l.toLat, l.toLon]] : [[l.fromLat, l.fromLon], [l.toLat, l.toLon]];
    pts.forEach((p) => bounds.extend(p));
    if (l.kind === "walk") L.polyline(pts, { color: "#6b778c", weight: 3, dashArray: "2 6", opacity: opts.faded ? 0.5 : 0.9 }).addTo(map);
    else {
      L.polyline(pts, { color: "#fff", weight: 7, opacity: opts.faded ? 0.4 : 0.9 }).addTo(map);
      L.polyline(pts, { color: opts.faded ? "#c2362f" : `#${l.color || "2563EB"}`, weight: 4, dashArray: opts.dashed ? "8 6" : undefined, opacity: opts.faded ? 0.6 : 1 })
        .bindTooltip(`Linha ${l.route}`, { sticky: true }).addTo(map);
      L.circleMarker([l.fromLat, l.fromLon], { radius: 4, color: "#101E33", weight: 2, fillColor: "#fff", fillOpacity: 1 }).bindTooltip(`Embarque: ${l.fromName}`).addTo(map);
      L.circleMarker([l.toLat, l.toLon], { radius: 4, color: "#101E33", weight: 2, fillColor: "#fff", fillOpacity: 1 }).bindTooltip(`Desembarque: ${l.toName}`).addTo(map);
    }
  }
}

export default function RouteMap({ plan, height = 260 }: { plan: CommutePlan; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const map = L.map(ref.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: "© OpenStreetMap" }).addTo(map);
    const b = L.latLngBounds([]);
    const out = plan.outbound.journey ?? plan.outbound.bestOutsidePolicy?.journey;
    const back = plan.inbound.journey ?? plan.inbound.bestOutsidePolicy?.journey;
    if (back) draw(map, back, { dashed: true, faded: !plan.inbound.journey }, b);
    if (out) draw(map, out, { faded: !plan.outbound.journey }, b);
    const first = out?.legs[0] ?? back?.legs[back.legs.length - 1];
    const last = out?.legs[out.legs.length - 1] ?? back?.legs[0];
    if (first) { L.marker([first.fromLat, first.fromLon], { icon: dot("#101E33", "C") }).bindTooltip("Residência (aprox.)").addTo(map); b.extend([first.fromLat, first.fromLon]); }
    if (last) { L.marker([last.toLat, last.toLon], { icon: dot("#2563EB", "P") }).bindTooltip("Posto").addTo(map); b.extend([last.toLat, last.toLon]); }
    if (b.isValid()) map.fitBounds(b, { padding: [24, 24] });
    else map.setView([-19.92, -43.94], 12);
    return () => { map.remove(); };
  }, [plan]);
  return (
    <div className="relative overflow-hidden rounded-lg border border-line">
      <div ref={ref} style={{ height }} className="z-0" />
      <div className="absolute bottom-2 left-2 z-[400] flex gap-3 rounded-md bg-white/95 px-2 py-1 text-[11px] text-ink-2 shadow">
        <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-4 bg-primary" />Ida</span>
        <span className="flex items-center gap-1"><span className="inline-block w-4 border-t-2 border-dashed border-primary" />Volta</span>
        <span className="flex items-center gap-1"><span className="inline-block w-4 border-t-2 border-dotted border-ink-3" />A pé</span>
      </div>
    </div>
  );
}
