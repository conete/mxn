/*
 * mxn 3D on MapLibre GL / Mapbox GL / MapTiler / TomTom: pitched camera, terrain from elevation tiles (AWS Terrain
 * Tiles, Terrarium encoding, public, no key -- or your own Terrarium / Mapbox-RGB tiles), sky, 3D buildings
 * (the style's own fill-extrusion layer, or one mxn adds from an OpenMapTiles "building" layer: OpenFreeMap, MapTiler,
 * VersaTiles; Mapbox Standard's 3D objects). Extruded data layers and columns are in data/mxn.maplibrev5.data.js.
 */
(function () {

var TERRAIN_ID = 'mxn-terrain-dem', SHADE_ID = 'mxn-hillshade';

function buildingLayers(map) {
	var st = map.getStyle();
	return ((st && st.layers) || []).filter(function (l) { return l.type === 'fill-extrusion' && !/^mxn-/.test(l.id); });
}

mxn.register('maplibrev5', {
Mapstraction: {

	caps3D: function () {
		var map = this.maps[this.api];
		return { view: true, terrain: !!map.setTerrain, buildings: true, extrude: true, symbols3D: 'columns', tiles3d: false, scene: false, model: false, globe: false };
	},

	setCamera3D: function (cam) {
		var map = this.maps[this.api], o = { duration: typeof cam.duration === 'number' ? cam.duration : 1200 };
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') { o.center = [cam.lon, cam.lat]; }
		if (typeof cam.zoom === 'number') { o.zoom = Math.max(0, cam.zoom - mxn.glUtil.ZOOM_OFFSET); }
		if (typeof cam.heading === 'number') { o.bearing = cam.heading > 180 ? cam.heading - 360 : cam.heading; }
		if (typeof cam.pitch === 'number') {
			o.pitch = Math.max(0, Math.min(85, cam.pitch));
			if (o.pitch > map.getMaxPitch() && map.setMaxPitch) { map.setMaxPitch(o.pitch); }
		}
		map.easeTo(o);
		return true;
	},

	set3DTerrain: function (on, opts) {
		var map = this.maps[this.api];
		if (!map.setTerrain) { return false; }
		if (!on) {
			map.setTerrain(null);
			if (this.glOverlays[TERRAIN_ID]) { mxn.glUtil.remove(this, this.glOverlays[TERRAIN_ID]); }
			if (this.glOverlays[SHADE_ID]) { mxn.glUtil.remove(this, this.glOverlays[SHADE_ID]); }
			return true;
		}
		// hillshading under the labels so the relief shows on light styles (its own source, as MapLibre recommends)
		if (opts.hillshade !== false && !this.glOverlays[SHADE_ID]) {
			mxn.glUtil.add(this, {
				id: SHADE_ID,
				source: { type: 'raster-dem', tiles: [opts.source || mxn.terrain3D.terrarium], tileSize: 256, maxzoom: 15, encoding: opts.encoding || (opts.source ? 'mapbox' : 'terrarium') },
				layers: [{ id: SHADE_ID, type: 'hillshade', source: SHADE_ID, paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#3d3d3d' } }],
				onAdd: function (m) {
					var first = (m.getStyle().layers || []).filter(function (l) { return l.type === 'symbol'; })[0];
					if (first) { try { m.moveLayer(SHADE_ID, first.id); } catch (e) { /* keep on top */ } }
				}
			});
		}
		var ex = typeof opts.exaggeration === 'number' ? opts.exaggeration : 1.3;
		if (this.glOverlays[TERRAIN_ID]) { map.setTerrain({ source: TERRAIN_ID, exaggeration: ex }); return true; }
		mxn.glUtil.add(this, {
			id: TERRAIN_ID,
			source: { type: 'raster-dem', tiles: [opts.source || mxn.terrain3D.terrarium], tileSize: 256, maxzoom: 15,
				encoding: opts.encoding || (opts.source ? 'mapbox' : 'terrarium'), attribution: opts.source ? '' : mxn.terrain3D.attribution },
			layers: [],
			onAdd: function (m) {
				m.setTerrain({ source: TERRAIN_ID, exaggeration: ex });
				if (m.setSky) { try { m.setSky({ 'sky-color': '#8cc4f2', 'horizon-color': '#dfeefb', 'fog-color': '#ffffff', 'sky-horizon-blend': 0.5, 'horizon-fog-blend': 0.6 }); } catch (e) { /* older style spec */ } }
			}
		});
		if (map.getPitch() < 30) { map.easeTo({ pitch: 60, duration: 800 }); }
		return true;
	},

	set3DBuildings: function (on) {
		var map = this.maps[this.api], me = this;
		// called right after the map is created: the style (and its building source) is not there yet
		var ready = function () { return !!(map.style && (map.style._loaded || map.isStyleLoaded())); };
		if (!ready()) {
			var again = function () { if (ready()) { map.off('styledata', again); me.providerHook('set3DBuildings', [on], false); } };
			map.on('styledata', again);
			return true;
		}
		if (this.glKind === 'mapbox' && map.setConfigProperty) {
			try { map.setConfigProperty('basemap', 'show3dObjects', on); return true; } catch (e) { /* not the Standard style */ }
		}
		var own = buildingLayers(map);
		if (own.length) {
			own.forEach(function (l) { map.setLayoutProperty(l.id, 'visibility', on ? 'visible' : 'none'); });
			return true;
		}
		var id = 'mxn-3d-buildings';
		if (!on) { if (this.glOverlays[id]) { mxn.glUtil.remove(this, this.glOverlays[id]); } return true; }
		if (this.glOverlays[id]) { return true; }
		var st = map.getStyle();
		var src = st && st.sources && Object.keys(st.sources).filter(function (k) { return st.sources[k].type === 'vector'; })[0];
		if (!src) { return false; }   // a raster basemap has no building footprints
		mxn.glUtil.add(this, { id: id, source: st.sources[src], layers: [{ id: id, source: id, 'source-layer': 'building', type: 'fill-extrusion', minzoom: 13,
			paint: { 'fill-extrusion-color': ['interpolate', ['linear'], ['coalesce', ['get', 'render_height'], ['get', 'height'], 10], 0, '#d6d3cd', 60, '#b9b2a6', 200, '#9e9585'],
				'fill-extrusion-height': ['coalesce', ['get', 'render_height'], ['get', 'height'], 10],
				'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], ['get', 'min_height'], 0], 'fill-extrusion-opacity': 0.85 } }] });
		return true;
	}
}
});

})();
