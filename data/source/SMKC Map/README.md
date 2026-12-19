# SMKC ward boundaries - digitised from the "Final Ward Map 2025"

Source: SMKC combined map PDF (raster scan) + ward notification (English/Marathi).

## Files
| File | What |
|---|---|
| smkc_wards_approx.geojson | 20 ward polygons, WGS84 (EPSG:4326). **Approximately** georeferenced |
| smkc_wards_approx_shapefile.zip | same layer as ESRI Shapefile (QGIS-ready) |
| smkc_wards_image_px.geojson | same polygons in raw image-pixel coordinates (y down, 150 dpi render) - exact vectorisation, no georeferencing |
| regeoref.py | re-aligns the layer using landmarks you pick (see below) |
| smkc_wards_preview.png / smkc_qa_overlay_on_original.png | preview, and my polygons drawn over the original map (QA) |

Attributes: ward_no, population, sc_pop, st_pop (table on the map; sums match the printed totals 5,02,793 / 73,032 / 3,496), area_km2, locality (only where the notification text was unambiguous).

## How accurate?
* **Shapes / topology: good.** Boundaries were extracted from the red ward lines on the map, traced and snapped so neighbouring wards share edges exactly (no gaps, no overlaps, all valid). Residual error is a few metres-to-tens of metres at map scale.
* **Position on the Earth: approximate (expect up to ~1 km).** The map has no coordinates. Placement uses: north arrow on the map (map is rotated ~36 deg from north), scale from the official corporation area (118.18 km2 = sum of polygon areas), and Miraj Junction station (16.81972N, 74.63889E) as the anchor. Cross-checks land Sangli/Miraj in the right places, but treat absolute position as unverified.
* Fix it in ~5 minutes: load the GeoJSON over OSM in QGIS, note 3-6 spread-out points (road/rail junctions on ward corners) as approx vs true lon/lat, then run `regeoref.py` (usage in its header).
