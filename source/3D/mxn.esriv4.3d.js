/*
 * mxn 3D on the ArcGIS Maps SDK (4.x / 5.x): SceneView camera, world elevation, OpenStreetMap 3D buildings,
 * scene layers (I3S: buildings, integrated meshes, point clouds -- any SceneServer url), OGC 3D Tiles and glTF models.
 * toggle3D (commands module) swaps the MapView for a SceneView on the same map; the calls below switch to 3D by
 * themselves. Extruded polygons and 3D point symbols are in data/mxn.esriv4.data.js.
 * Terrain: Esri's World Elevation (public, no key). Buildings: Esri's OpenStreetMap 3D Buildings scene layer.
 */
(function () {

var OSM_BUILDINGS = 'https://basemaps3d.arcgis.com/arcgis/rest/services/OpenStreetMap3D_Buildings_v1/SceneServer';

function esriImport(names) {
	return window.$arcgis && window.$arcgis.import ? window.$arcgis.import(names).then(function (m) { return m.map(function (x) { return x['default'] || x; }); }) :
		new Promise(function (resolve, reject) { window.require(names, function () { resolve(Array.prototype.slice.call(arguments)); }, reject); });
}

function ensure3D(ms) {
	if (ms.maps[ms.api].type !== '3d') { if (ms.toggle3D) { ms.toggle3D(true); } else { ms.providerHook('set3D', [true]); ms.is3D = true; } }
	return ms.maps[ms.api];
}

mxn.register('esriv4', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: true, buildings: true, extrude: true, symbols3D: true, tiles3d: true, scene: true, model: true, globe: false };
	},

	setCamera3D: function (cam) {
		var v = ensure3D(this), c = this.getCenter();
		var target = { center: [typeof cam.lon === 'number' ? cam.lon : c.lon, typeof cam.lat === 'number' ? cam.lat : c.lat] };
		if (typeof cam.zoom === 'number') { target.zoom = cam.zoom; }
		if (typeof cam.heading === 'number') { target.heading = cam.heading; }
		if (typeof cam.pitch === 'number') { target.tilt = cam.pitch; }
		v.when(function () { v.goTo(target, { duration: typeof cam.duration === 'number' ? cam.duration : 1200 })['catch'](function () { }); });
		return true;
	},

	getCamera3D: function () {
		var v = this.maps[this.api];
		return v.type === '3d' && v.camera ? { altitude: Math.round(v.camera.position.z), heading: Math.round(v.camera.heading), pitch: Math.round(v.camera.tilt) } : {};
	},

	set3DTerrain: function (on, opts) {
		if (on) { ensure3D(this); }
		this.esriMap.ground = on ? 'world-elevation' : null;
		if (on && opts && typeof opts.exaggeration === 'number' && this.esriMap.ground && 'verticalExaggeration' in this.esriMap.ground) {
			this.esriMap.ground.verticalExaggeration = opts.exaggeration;
		}
		return true;
	},

	set3DBuildings: function (on) {
		var me = this;
		if (!on) {
			if (this.esriBuildings) { this.esriMap.remove(this.esriBuildings); this.esriBuildings = null; }
			return true;
		}
		ensure3D(this);
		if (this.esriBuildings) { return true; }
		esriImport(['esri/layers/SceneLayer']).then(function (m) {
			me.esriBuildings = new m[0]({ url: OSM_BUILDINGS, title: 'OpenStreetMap 3D Buildings', popupEnabled: true });
			me.esriMap.add(me.esriBuildings);
		})['catch'](function (e) { if (window.console) { console.warn('mxn: 3D buildings could not load: ' + e.message); } });
		return true;
	},

	/** 3D layers: scene (any SceneServer: Layer.fromArcGISServerUrl picks scene / mesh / point cloud), 3dtiles, model */
	dataNative3D: function (layer) {
		var me = this, o = layer.options;
		ensure3D(this);
		var add = function (h) { h.title = h.title || layer.name; h.mxnLayer = layer; layer.handle = h; me.esriMap.add(h); return h.load ? h.load().then(function () { return h; }) : h; };
		if (layer.type === 'scene') {
			return esriImport(['esri/layers/Layer']).then(function (m) { return m[0].fromArcGISServerUrl({ url: o.url, properties: { title: layer.name, opacity: layer.opacity } }); }).then(add);
		}
		// ArcGIS draws 3D Tiles holding an integrated mesh (photogrammetry such as Google's photorealistic tiles); building
		// tilesets in other schemas load but may not draw -- use a scene layer (I3S) or Cesium for those
		if (layer.type === '3dtiles') {
			return esriImport(['esri/layers/IntegratedMesh3DTilesLayer']).then(function (m) { return add(new m[0]({ url: o.url, title: layer.name, opacity: layer.opacity })); });
		}
		// a model: a point graphic with an object symbol that references the glTF file, or a symbol of Esri's 3D library
		// (webStyle + name); size in metres (without it the model keeps its own size)
		var E = mxn.esri;
		var gl = new E.GraphicsLayer({ title: layer.name, elevationInfo: { mode: 'relative-to-ground' } });
		var g = new E.Graphic({ geometry: { type: 'point', longitude: o.lon, latitude: o.lat, z: o.altitude || 0, hasZ: true },
			symbol: mxn.esriModels.symbol(o), attributes: { name: layer.name }, popupTemplate: o.popup ? { title: layer.name, content: o.popup } : null });
		mxn.esriModels.fit(g, o);
		gl.add(g);
		return add(gl);
	},

	/** moves (and turns) the model of a model layer -- animations */
	dataModelMove3D: function (layer, o) {
		var h = layer.handle, g = h && h.graphics && h.graphics.getItemAt(0);
		if (!g) { return; }
		g.geometry = { type: 'point', longitude: o.lon, latitude: o.lat, z: o.altitude || 0, hasZ: true, spatialReference: { wkid: 4326 } };
		// turning: one symbol per 5 degrees, reused -- a new symbol every frame makes ArcGIS build new render resources
		// until it reaches its memory limit
		var base = g._mxnBase || g.symbol, l0 = base && base.symbolLayers && base.symbolLayers.getItemAt(0);
		if (!l0 || typeof o.heading !== 'number') { return; }
		var hd = Math.round((o.heading + (o.webStyle ? 0 : 180)) / 5) * 5 % 360;   // glTF files: see modelSymbol
		if (!g._mxnTurns || g._mxnTurns.base !== base) { g._mxnTurns = { base: base }; }
		var c = g._mxnTurns[hd];
		if (!c) {
			c = g._mxnTurns[hd] = base.clone();
			c.symbolLayers.getItemAt(0).heading = hd;
			if (typeof o.pitch === 'number') { c.symbolLayers.getItemAt(0).tilt = o.pitch; }
		}
		if (g.symbol !== c) { g.symbol = c; }
	},

	dataVisible3D: function (layer, on) { if (layer.handle) { layer.handle.visible = on; } },
	dataOpacity3D: function (layer, op) { if (layer.handle) { layer.handle.opacity = op; } },
	dataRemove3D: function (layer) { if (layer.handle) { this.esriMap.remove(layer.handle); } },
	dataZoomTo3D: function (layer) {
		var v = this.maps[this.api], h = layer.handle, o = layer.options;
		if (layer.type === 'model' && h && h.graphics && h.graphics.length) {
			var g = h.graphics.getItemAt(0);
			v.when(function () { v.goTo({ target: g, tilt: 65, heading: (o.heading || 0) + 200 })['catch'](function () { }); });
			return;
		}
		if (h && h.fullExtent) { v.goTo(h.fullExtent)['catch'](function () { }); }
	}
}
});

})();
