/*
 * mxn.3d.js -- 3D on every map that can show it, and a CesiumJS globe for the ones that cannot.
 *
 *   map.toggle3D(true)                          2D <-> 3D view (commands module): ArcGIS SceneView, tilted GL maps,
 *                                               Cesium, Google photorealistic 3D, Baidu / AMap / Tencent / 2GIS tilt ...
 *   map.setCamera({ lat, lon, zoom, heading, pitch, duration })      map.getCamera()
 *   map.setTerrain(true, { exaggeration })      elevation: ArcGIS world elevation, MapLibre / Azure terrain tiles, Cesium ...
 *   map.setBuildings(true)                      3D buildings: the vendor's own, OpenFreeMap / OpenMapTiles extrusions,
 *                                               Esri's OpenStreetMap 3D Buildings scene layer ...
 *   map.capabilities3D()                        { view, terrain, buildings, extrude, symbols3D, tiles3d, scene, model, globe }
 *   map.addData({ type: '3dtiles', url })       OGC 3D Tiles (Cesium, ArcGIS, Tencent)
 *   map.addData({ type: 'scene', url })         OGC I3S scene layers / ArcGIS SceneServer (ArcGIS, Cesium)
 *   map.addModel({ url, lat, lon, altitude, heading, scale, size })   glTF / GLB models; on ArcGIS also
 *                                               { webStyle: 'EsriRecreationStyle', name: 'Swing' } from Esri's 3D library
 *   model.moveModel({ lat, lon, altitude, heading })                    move / turn it (animations)
 *   layer.setModel({ url | webStyle + name, heading: '{field}', size })  every point of a data layer as a 3D object
 *   layer.extrude('floors', { scale: 3 })       extruded polygons, points as columns (every 3D map, data module)
 *   layer.setSymbol3D('cylinder', { height: 'mag', scale: 20000, radius: 30000 })
 *
 * Provider hooks (3D/mxn.<impl>.3d.js, all optional): caps3D, setCamera3D, getCamera3D, set3DTerrain, set3DBuildings,
 * dataNative3D / dataVisible3D / dataOpacity3D / dataRemove3D / dataZoomTo3D (3D layers).
 *
 * The globe: Leaflet, OpenLayers and the small tile engines have no 3D renderer (OpenLayers' own 3D add-on,
 * ol-cesium, ships only as ES modules that need a bundler). There toggle3D(true) opens a CesiumJS map on top of the
 * 2D one with the same basemap, camera and data layers -- what ol-cesium does -- and toggle3D(false) returns to the
 * 2D map where the globe's camera left off. 3D layers added to such a map open the globe by themselves.
 */
(function () {

'use strict';

var MS = mxn.Mapstraction.prototype;

function hook(ms, name, args, fallback) { return ms.providerHook(name, args || [], fallback); }
function unsupported(ms, what) { return mxn.ProviderError(what + ' is not supported by ' + ms.api, 'unsupported'); }

/**
 * Maps drawn in 3D by the CesiumJS globe (Leaflet, OpenLayers): a Promise for the globe Mapstraction when it is open,
 * opening, or `open` asks for it; null for maps with their own 3D (the call goes to the provider) or when it is closed.
 */
function globeFor(ms, open) {
	if (ms.globe3D) { return Promise.resolve(ms.globe3D); }
	if (ms._globeOpening) { return ms._globeOpening; }
	var c = hook(ms, 'caps3D', [], null);
	if (open && c && c.globe) { ms.is3D = true; return mxn.globe3D.open(ms); }
	return null;
}

/** what this map can do in 3D */
MS.capabilities3D = function () {
	var caps = hook(this, 'caps3D', [], null);
	if (caps) { return caps; }
	var tilt = this.invoker.has('setPitch') || this.invoker.has('set3D');
	return { view: tilt, terrain: false, buildings: false, extrude: false, symbols3D: false, tiles3d: false, scene: false, model: false,
		globe: !tilt && mxn.config.globe3D !== false };
};

/** camera: { lat, lon, zoom, heading (deg from north), pitch (0 = top-down), duration (ms) } -- any subset */
MS.setCamera = function (cam) {
	cam = cam || {};
	var g = globeFor(this, cam.pitch > 0);
	if (g) { return g.then(function (gm) { return gm.setCamera(cam); }); }
	if (hook(this, 'setCamera3D', [cam], false)) { return this.getCamera(); }
	if (typeof cam.lat === 'number' && typeof cam.lon === 'number') {
		var p = new mxn.LatLonPoint(cam.lat, cam.lon);
		if (typeof cam.zoom === 'number') { this.setCenterAndZoom(p, cam.zoom); } else { this.setCenter(p); }
	}
	else if (typeof cam.zoom === 'number') { this.setZoom(cam.zoom); }
	if (typeof cam.heading === 'number' && this.invoker.has('setBearing')) { this.rotateTo(cam.heading); }
	if (typeof cam.pitch === 'number' && this.invoker.has('setPitch')) {
		if (cam.pitch > 0 && this.invoker.has('set3D') && !this.is3D) { this.toggle3D(true); }
		this.setPitch(cam.pitch);
	}
	return this.getCamera();
};

MS.getCamera = function () {
	if (this.globe3D) { return this.globe3D.getCamera(); }
	var c = this.getCenter();
	var cam = { lat: c.lat, lon: c.lon, zoom: this.getZoom(), heading: this.getBearing ? this.getBearing() : 0, pitch: this.getPitch ? this.getPitch() : 0 };
	return mxn.util.merge(cam, hook(this, 'getCamera3D', [], {}) || {});
};

/** terrain on / off ({ exaggeration: 1.5, source: url of Terrarium / Mapbox RGB elevation tiles }) */
MS.setTerrain = function (on, opts) {
	on = on !== false;
	var g = globeFor(this, on);
	if (g) { return g.then(function (gm) { return gm.setTerrain(on, opts); }); }
	if (!on && !this.is3D) { return false; }
	if (on && !this.is3D && this.invoker.has('set3D')) { this.toggle3D(true); }
	if (hook(this, 'set3DTerrain', [on, opts || {}], false) === false) { throw unsupported(this, 'Terrain'); }
	this.terrain3D = on;
	return on;
};

/** 3D buildings on / off */
MS.setBuildings = function (on, opts) {
	on = on !== false;
	var g = globeFor(this, on);
	if (g) { return g.then(function (gm) { return gm.setBuildings(on, opts); }); }
	if (on && !this.is3D && this.invoker.has('set3D')) { this.toggle3D(true); }
	if (hook(this, 'set3DBuildings', [on, opts || {}], false) === false) {
		throw unsupported(this, '3D buildings');
	}
	this.buildings3D = on;
	return on;
};

/** a glTF / GLB model: map.addModel({ url, lat, lon, altitude, heading, scale, name }) */
MS.addModel = function (o) {
	return this.addData(mxn.util.merge({ type: 'model' }, o || {}));
};

/**
 * Size of a glTF / GLB model in its own units (metres): { x, y (height), z }, from the POSITION accessors' min / max that
 * glTF requires (node transforms are ignored). Lets `size` (metres tall) and `scale` work the same on every engine.
 */
var gltfSizes = {};
mxn.gltfSize = function (url) {
	if (gltfSizes[url]) { return gltfSizes[url]; }
	gltfSizes[url] = fetch(url).then(function (r) { if (!r.ok) { throw new Error('HTTP ' + r.status); } return r.arrayBuffer(); }).then(function (buf) {
		var dv = new DataView(buf), json;
		if (dv.getUint32(0, true) === 0x46546C67) {   // 'glTF' binary: the first chunk is the JSON
			var len = dv.getUint32(12, true);
			json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len)));
		}
		else { json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf))); }
		var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
		(json.meshes || []).forEach(function (m) {
			(m.primitives || []).forEach(function (p) {
				var a = p.attributes && json.accessors[p.attributes.POSITION];
				if (a && a.min && a.max) { for (var i = 0; i < 3; i++) { min[i] = Math.min(min[i], a.min[i]); max[i] = Math.max(max[i], a.max[i]); } }
			});
		});
		if (!isFinite(min[0])) { return { x: 1, y: 1, z: 1 }; }
		return { x: max[0] - min[0], y: max[1] - min[1], z: max[2] - min[2] };
	});
	gltfSizes[url]['catch'](function () { delete gltfSizes[url]; });
	return gltfSizes[url];
};

// ------------------------------------------------------------------------------------------------- the globe

/** default elevation source for the GL maps: AWS Terrain Tiles (Terrarium encoding, public dataset, no key) */
mxn.terrain3D = {
	terrarium: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
	attribution: 'Terrain: <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank" rel="noopener">Mapzen Terrain Tiles</a> (SRTM, GMTED, NED, ETOPO1 ...)'
};

/**
 * Opens / closes a CesiumJS globe over a 2D map: same basemap, camera and data layers. Used by the maps without a 3D
 * renderer (3D/mxn.leafletv1.3d.js, 3D/mxn.openlayersv10.3d.js). Returns a Promise for the globe Mapstraction.
 */
mxn.globe3D = {
	open: function (ms) {
		if (ms.globe3D) { return Promise.resolve(ms.globe3D); }
		if (ms._globeOpening) { return ms._globeOpening; }
		var host = ms.currentElement;
		if (window.getComputedStyle && getComputedStyle(host).position === 'static') { host.style.position = 'relative'; }
		var el = document.createElement('div');
		el.className = 'mxn-globe3d';
		el.id = (host.id || 'mxn') + '-globe3d';
		// above the 2D map's panes and controls, below page tools laid over the map (z-index 800 and up)
		el.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;z-index:790;background:#000';
		host.appendChild(el);
		host.classList.add('mxn-globe-open');
		if (!document.getElementById('mxn-globe-style')) {
			var st = document.createElement('style');
			st.id = 'mxn-globe-style';
			st.textContent = '.mxn-globe-open > .leaflet-control-container, .mxn-globe-open > .ol-viewport > .ol-overlaycontainer-stopevent { visibility: hidden }';
			document.head.appendChild(st);
		}
		var c = ms.getCenter(), z = ms.getZoom();
		ms._globeOpening = mxn.load('cesium', { modules: ['data', 'commands', '3d'] }).then(function (r) {
			var g = new mxn.Mapstraction(el, r[0].apiId, { center: c, zoom: z });
			g.globeOf = ms;
			g.click.addHandler(function (n, src, a) { ms.click.fire(a); });   // map clicks reach the 2D map's handlers
			var base = ms.currentMap && ms.currentMap.name;
			if (base && typeof base === 'string' && mxn.Basemaps.tile(base)) { try { g.setBasemap(base); } catch (e) { /* keep Cesium's default */ } }
			ms.globe3D = g;
			(ms.dataLayers || []).forEach(function (l) { mxn.globe3D.copyLayer(l, g); });
			ms._globeOpening = null;
			g.toggle3D(true);
			g.setPitch(55);
			return g;
		}, function (e) { el.remove(); ms._globeOpening = null; throw e; });
		return ms._globeOpening;
	},

	close: function (ms) {
		var g = ms.globe3D;
		if (!g) { return false; }
		var c = g.getCenter(), z = g.getZoom();
		ms.globe3D = null;
		var el = g.currentElement;
		try { g.maps[g.api].destroy(); } catch (e) { /* already gone */ }
		if (el && el.parentNode) { el.parentNode.classList.remove('mxn-globe-open'); el.parentNode.removeChild(el); }
		ms.setCenterAndZoom(c, Math.max(1, Math.round(z)));
		return true;
	},

	/** a 2D map's data layer on the globe: client-side features as GeoJSON (same style, labels, classes, filter, selection), server layers by their options */
	copyLayer: function (l, g) {
		if (l.options.internal) { return null; }
		var ms = l.map;
		if (ms.dataLayerRemoved && !ms._globeRemoveHook) {
			ms._globeRemoveHook = true;
			ms.dataLayerRemoved.addHandler(function (n, src, args) {
				var gl = ms.globe3D, rm = args && args.layer;
				if (!gl || !rm) { return; }
				(gl.dataLayers || []).slice().forEach(function (c) { if (c.globeSource === rm) { c.remove(); } });
			});
		}
		var o = l.options, copy;
		if (l.native) {
			if (!mxn.policy.allows(g.api, l.type)) { return null; }
			copy = g.addData(mxn.util.merge({}, o));
		}
		else {
			copy = g.addData({ type: 'geojson', name: l.name, data: l.features, style: mxn.util.merge({}, l.style), label: l.label, popup: l.popup, opacity: l.opacity });
			// later changes on the 2D layer (style, extrude, classify, filter, selection, label, new features) follow on the globe
			var sync = function () {
				if (!copy.map || copy.map !== l.map.globe3D) { l.changed.removeHandler(sync); return; }
				copy.style = mxn.util.merge({}, l.style);
				copy.label = l.label; copy.popup = l.popup; copy.opacity = l.opacity; copy.visible = l.visible;
				copy.classes = l.classes;
				copy.filterFn = l.filterFn; copy.filterWhere = l.filterWhere;
				copy.selection = l.selection;
				copy.features = l.features;
				copy.redraw();
			};
			l.changed.addHandler(sync);
			sync();
			// clicks on the globe count as clicks on the 2D layer (picking, selection, 3D editing)
			copy.featureClick.addHandler(function (n, src, a) { l._clicked(a.feature, a.location); });
		}
		copy.globeSource = l;
		return copy;
	}
};

/** for engines without 3D: the hooks that route 3D calls to the globe */
mxn.globe3D.hooks = {
	caps3D: function () {
		return { view: true, terrain: true, buildings: !!mxn.keys.get('cesium'), extrude: true, symbols3D: true, tiles3d: true, scene: true, model: true, globe: true };
	},
	set3D: function (on) {
		var ms = this;
		if (on) {
			mxn.globe3D.open(ms)['catch'](function (e) { if (window.console) { console.warn('mxn: the 3D globe could not open: ' + e.message); } });
		}
		else { mxn.globe3D.close(ms); }
		return true;
	},
	/** 3D layers on a 2D map open the globe and live there */
	dataNative3D: function (layer) {
		var ms = this;
		return mxn.globe3D.open(ms).then(function (g) {
			var copy = g.addData(mxn.util.merge({}, layer.options));
			layer.globeCopy = copy;
			return copy.ready;
		});
	},
	dataModelMove3D: function (layer, o) { if (layer.globeCopy) { layer.globeCopy.moveModel(o); } },
	dataVisible3D: function (layer, on) { if (layer.globeCopy) { if (on) { layer.globeCopy.show(); } else { layer.globeCopy.hide(); } } },
	dataOpacity3D: function (layer, op) { if (layer.globeCopy) { layer.globeCopy.setOpacity(op); } },
	dataRemove3D: function (layer) { if (layer.globeCopy) { layer.globeCopy.remove(); layer.globeCopy = null; } },
	dataZoomTo3D: function (layer) { if (layer.globeCopy) { layer.globeCopy.zoomTo(); } }
};

// 2D data layers added while the globe is open appear on it too
var addData = MS.addData;
if (addData) {
	MS.addData = function (o) {
		var l = addData.apply(this, arguments);
		var g = this.globe3D;
		if (g && l && !l.native3D && !(o && o.internal)) {
			l.ready.then(function () { if (g === l.map.globe3D) { l.globeCopy2D = mxn.globe3D.copyLayer(l, g); } })['catch'](function () { });
		}
		return l;
	};
}

})();
