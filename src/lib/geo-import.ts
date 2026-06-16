// 选区文件解析：GeoJSON / Shapefile(.shp/.zip) / KML → 统一取多边形外环
// → WGS84 [lon,lat] 顶点列表。移植参考实现 tests/ui/index.html 的
// extractPolygon，并加坐标软校验。

import shp from "shpjs";
import { kml as kmlToGeoJSON } from "@tmcw/togeojson";

export interface ParsedPolygon {
  coordinates: [number, number][];
  vertexCount: number;
  warnings: string[];
  name?: string;
}

interface GeoLike {
  type?: string;
  features?: { geometry?: GeoLike; properties?: { name?: string } }[];
  geometry?: GeoLike;
  coordinates?: unknown;
}

/** 从任意 GeoJSON-ish 对象取第一个多边形外环。 */
function extractRing(gj: GeoLike): { ring: number[][]; name?: string } {
  let geom: GeoLike | undefined = gj;
  let name: string | undefined;

  if (gj.type === "FeatureCollection") {
    const feat = gj.features?.[0];
    if (!feat) throw new Error("FeatureCollection 为空");
    geom = feat.geometry;
    name = feat.properties?.name;
  } else if (gj.type === "Feature") {
    geom = gj.geometry;
  }

  if (!geom || !geom.type) throw new Error("未找到 geometry 对象");

  let ring: unknown;
  if (geom.type === "Polygon") {
    ring = (geom.coordinates as number[][][])[0];
  } else if (geom.type === "MultiPolygon") {
    ring = (geom.coordinates as number[][][][])[0]?.[0];
  } else {
    throw new Error(`几何类型须为 Polygon / MultiPolygon，当前为：${geom.type}`);
  }
  if (!Array.isArray(ring)) throw new Error("多边形坐标为空");
  return { ring: ring as number[][], name };
}

/**
 * 坐标软校验：只保留客观正确的检查。
 * 后端 selection.py 按多边形自身 bbox 查询、数据为全国分布
 * （app/geoutil.py），不存在固定经度区间，故不再做经度区间提示。
 */
function validateCoords(coords: [number, number][]): string[] {
  const warnings: string[] = [];

  // 真正的问题：坐标超出经纬度取值范围，多半是投影坐标系（非经纬度）。
  if (coords.some(([lon, lat]) => Math.abs(lon) > 180 || Math.abs(lat) > 90)) {
    warnings.push(
      "坐标超出经纬度范围，疑似投影坐标系。请改用 WGS84/EPSG:4326 经纬度。",
    );
    return warnings;
  }

  // 数据源存在落在约 (0,0) 的脏点；选区跨到该区会把脏点圈入（对接说明 §5）。
  if (coords.some(([lon, lat]) => Math.abs(lon) < 1 && Math.abs(lat) < 1)) {
    warnings.push("检测到疑似 (0,0) 脏坐标顶点，可能把脏点圈入导致结果异常。");
  }

  return warnings;
}

function finalize(ring: number[][], name?: string): ParsedPolygon {
  let coords = ring.map(
    (p) => [Number(p[0]), Number(p[1])] as [number, number],
  );
  // 闭合环首尾重复时去掉末点（后端只要顶点）。
  if (coords.length >= 2) {
    const a = coords[0];
    const b = coords[coords.length - 1];
    if (a[0] === b[0] && a[1] === b[1]) coords = coords.slice(0, -1);
  }
  if (coords.length < 3) throw new Error("多边形顶点不足 3 个");
  return {
    coordinates: coords,
    vertexCount: coords.length,
    warnings: validateCoords(coords),
    name,
  };
}

/** 按扩展名分派解析一个选区文件。 */
export async function parseGeoFile(file: File): Promise<ParsedPolygon> {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";

  if (ext === "geojson" || ext === "json") {
    const gj = JSON.parse(await file.text()) as GeoLike;
    const { ring, name } = extractRing(gj);
    return finalize(ring, name);
  }

  if (ext === "kml") {
    const doc = new DOMParser().parseFromString(await file.text(), "text/xml");
    const gj = kmlToGeoJSON(doc) as unknown as GeoLike;
    const { ring, name } = extractRing(gj);
    return finalize(ring, name);
  }

  if (ext === "zip") {
    // shpjs 解析含 shp/dbf/prj 的 zip → GeoJSON（多图层时取第一层）。
    const buf = await file.arrayBuffer();
    const out = (await shp(buf)) as GeoLike | GeoLike[];
    const gj = Array.isArray(out) ? out[0] : out;
    const { ring, name } = extractRing(gj);
    return finalize(ring, name);
  }

  if (ext === "shp") {
    // 裸 .shp：parseShp 返回几何数组（无属性）。注意 shp 不重投影。
    const buf = await file.arrayBuffer();
    const geoms = shp.parseShp(buf) as GeoLike[];
    if (!geoms?.length) throw new Error(".shp 内无几何");
    const { ring } = extractRing({ type: "Feature", geometry: geoms[0] });
    return finalize(ring);
  }

  throw new Error(`不支持的文件类型：.${ext}（支持 .geojson/.json/.kml/.shp/.zip）`);
}

export const ACCEPTED_GEO_EXTENSIONS = ".geojson,.json,.kml,.shp,.zip";
