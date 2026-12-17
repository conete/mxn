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

// ------------------------------------------------------------------------------------------------- glTF objects
// MapLibre has no model layer, so mxn draws glTF objects with three.js in a custom layer (the approach of MapLibre's
// "3D model with three.js" example). three.js is loaded on first use as ES modules from jsDelivr (pages served over
// http(s); set mxn.config.threeModule / threeGLTFLoader to your own copies).
var THREE_VERSION = '0.187.0';
var threeLib = null;
function loadThree() {
	if (!threeLib) {
		var base = 'https://cdn.jsdelivr.net/npm/three@' + THREE_VERSION;
		threeLib = Promise.all([import(mxn.config.threeModule || base + '/+esm'), import(mxn.config.threeGLTFLoader || base + '/examples/jsm/loaders/GLTFLoader.js/+esm')])
			.then(function (m) { return { T: m[0], GLTFLoader: m[1].GLTFLoader }; });
		threeLib['catch'](function () { threeLib = null; });
	}
	return threeLib;
}

/** per map: one three.js scene in one custom layer; objects are placed in metres around the first one */
function models(ms) {
	if (ms.glModels) { return ms.glModels; }
	var map = ms.maps[ms.api], st = ms.glModels = { items: {}, origin: null, files: {} };
	st.ready = loadThree().then(function (lib) {
		var T = st.T = lib.T;
		st.loader = new lib.GLTFLoader();
		st.scene = new T.Scene();
		st.camera = new T.Camera();
		st.scene.add(new T.AmbientLight(0xffffff, 1.7));
		var sun = new T.DirectionalLight(0xffffff, 2.4);
		sun.position.set(70, -90, 140);
		st.scene.add(sun);
		st.layer = {
			id: 'mxn-models', type: 'custom', renderingMode: '3d',
			onAdd: function (m, gl) { st.renderer = new T.WebGLRenderer({ canvas: m.getCanvas(), context: gl, antialias: true }); st.renderer.autoClear = false; },
			render: function (gl, args) { drawModels(ms, st, args); }
		};
		var add = function () { if (map.style && map.style._loaded && !map.getLayer('mxn-models')) { try { map.addLayer(st.layer); } catch (e) { /* style loading */ } } };
		add();
		map.on('styledata', add);
		return st;
	});
	return st;
}

function mercator(ms, lon, lat) { return ms.gl.MercatorCoordinate.fromLngLat([lon, lat], 0); }

/** puts an item where it belongs: position in metres from the origin, heading (clockwise from north), pitch, size */
function placeModel(ms, st, it) {
	if (!it.obj) { return; }
	var mc = mercator(ms, it.lon, it.lat);
	if (!st.origin) { st.origin = mc; }
	var s = st.origin.meterInMercatorCoordinateUnits(), RAD = Math.PI / 180;
	it.obj.position.set((mc.x - st.origin.x) / s, -(mc.y - st.origin.y) / s, it.altitude || 0);
	it.obj.rotation.set(0, 0, Math.PI - (it.heading || 0) * RAD);    // glTF faces +Z; after standing it up it faces south
	it.tilt.rotation.set((it.pitch || 0) * RAD, 0, 0);
	var k = it.size && it.height ? it.size / it.height : (it.scale || 1);
	it.obj.scale.set(k, k, k);
	it.obj.visible = it.visible !== false;
}

function drawModels(ms, st, args) {
	if (!st.origin || !st.renderer) { return; }
	var T = st.T, map = ms.maps[ms.api];
	var matrix = (args && args.defaultProjectionData && args.defaultProjectionData.mainMatrix) || (args && args.modelViewProjectionMatrix) || args;
	var terrain = map.getTerrain && map.getTerrain() && map.queryTerrainElevation;
	if (terrain) {
		Object.keys(st.items).forEach(function (k) { var it = st.items[k]; if (it.obj) { it.obj.position.z = (it.altitude || 0) + (map.queryTerrainElevation([it.lon, it.lat]) || 0); } });
	}
	var s = st.origin.meterInMercatorCoordinateUnits();
	var l = new T.Matrix4().makeTranslation(st.origin.x, st.origin.y, st.origin.z).scale(new T.Vector3(s, -s, s));
	st.camera.projectionMatrix = new T.Matrix4().fromArray(matrix).multiply(l);
	st.renderer.resetState();
	st.renderer.render(st.scene, st.camera);
}

/** adds or updates one object: o = { url, lat, lon, altitude, heading, pitch, scale, size } */
function setModel(ms, key, o) {
	var st = models(ms);
	return st.ready.then(function () {
		var T = st.T, map = ms.maps[ms.api], it = st.items[key];
		if (it && o.url && it.url !== o.url) { if (it.obj) { st.scene.remove(it.obj); } it = null; }
		if (!it && !o.url) { return null; }   // a move for an object that is gone
		if (!it) {
			it = st.items[key] = { url: o.url };
			var file = st.files[o.url] || (st.files[o.url] = new Promise(function (resolve, reject) { st.loader.load(o.url, resolve, undefined, reject); }));
			it.loading = file.then(function (gltf) {
				if (st.items[key] !== it) { return; }
				var inner = gltf.scene.clone(true);
				inner.rotation.x = Math.PI / 2;                    // glTF is Y-up, the map is Z-up
				it.height = new T.Box3().setFromObject(gltf.scene).getSize(new T.Vector3()).y || 1;
				it.tilt = new T.Group();
				it.tilt.add(inner);
				it.obj = new T.Group();
				it.obj.add(it.tilt);
				st.scene.add(it.obj);
				placeModel(ms, st, it);
				map.triggerRepaint();
			});
		}
		['lat', 'lon', 'altitude', 'heading', 'pitch', 'scale', 'size', 'visible'].forEach(function (k) { if (o[k] !== undefined) { it[k] = o[k]; } });
		placeModel(ms, st, it);
		map.triggerRepaint();
		return it.loading;
	});
}

function dropModel(ms, key) {
	var st = ms.glModels, it = st && st.items[key];
	if (!it) { return; }
	if (it.obj) { st.scene.remove(it.obj); }
	delete st.items[key];
	ms.maps[ms.api].triggerRepaint();
}

mxn.register('maplibrev5', {
Mapstraction: {

	/** the glTF objects of a data layer with layer.setModel (from data/mxn.maplibrev5.data.js) */
	modelSync3D: function (layer, items) {
		var ms = this, prefix = 'L' + layer.id + ':', want = {};
		items.forEach(function (m) { want[prefix + m.id] = m; });
		Object.keys((this.glModels && this.glModels.items) || {}).forEach(function (k) { if (k.indexOf(prefix) === 0 && !want[k]) { dropModel(ms, k); } });
		Object.keys(want).forEach(function (k) { setModel(ms, k, want[k]); });
		return true;
	},
	modelVisible3D: function (layer, on) {
		var st = this.glModels, prefix = 'L' + layer.id + ':';
		if (!st) { return; }
		Object.keys(st.items).forEach(function (k) { if (k.indexOf(prefix) === 0) { st.items[k].visible = on; if (st.items[k].obj) { st.items[k].obj.visible = on; } } });
		this.maps[this.api].triggerRepaint();
	},

	/** map.addModel on MapLibre / Mapbox / MapTiler */
	dataNative3D: function (layer) {
		if (layer.type !== 'model') { return undefined; }
		var o = layer.options;
		layer.handle = { modelKey: 'M' + layer.id };
		return setModel(this, layer.handle.modelKey, { url: o.url, lat: o.lat, lon: o.lon, altitude: o.altitude || 0, heading: o.heading || 0, pitch: o.pitch || 0,
			scale: o.scale || 1, size: o.size }).then(function () { return layer.handle; });
	},
	dataModelMove3D: function (layer, o) {
		if (layer.handle && layer.handle.modelKey) { setModel(this, layer.handle.modelKey, { lat: o.lat, lon: o.lon, altitude: o.altitude, heading: o.heading, pitch: o.pitch }); }
	},
	dataVisible3D: function (layer, on) { if (layer.handle && layer.handle.modelKey) { setModel(this, layer.handle.modelKey, { visible: on }); } },
	dataRemove3D: function (layer) { if (layer.handle && layer.handle.modelKey) { dropModel(this, layer.handle.modelKey); } },
	dataZoomTo3D: function (layer) { var o = layer.options; this.providerHook('setCamera3D', [{ lat: o.lat, lon: o.lon, zoom: 18, pitch: 65 }], false); },

	caps3D: function () {
		var map = this.maps[this.api];
		return { view: true, terrain: !!map.setTerrain, buildings: true, extrude: true, symbols3D: 'columns', tiles3d: false, scene: false, model: true, globe: false };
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
