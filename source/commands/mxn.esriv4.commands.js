/*
 * mxn commands on the ArcGIS Maps SDK: rotation, 2D <-> 3D (MapView <-> SceneView sharing the map), named basemaps,
 * ArcGIS widgets as controls, view screenshots, the ArcGIS World geocoder.
 */
(function () {

var WIDGETS = { compass: 'Compass', fullscreen: 'Fullscreen', locate: 'Locate', home: 'Home', layers: 'LayerList', legend: 'Legend',
	basemapgallery: 'BasemapGallery', search: 'Search', measure: 'Measurement', sketch: 'Sketch', print: 'Print', bookmarks: 'Bookmarks',
	daylight: 'Daylight', elevationprofile: 'ElevationProfile', table: 'FeatureTable' };

function importWidget(name) {
	var mod = 'esri/widgets/' + name;
	return window.$arcgis && window.$arcgis.import ? window.$arcgis.import([mod]).then(function (m) { return m[0]['default'] || m[0]; }) :
		new Promise(function (resolve, reject) { window.require([mod], resolve, reject); });
}

mxn.register('esriv4', {
Mapstraction: {

	setPopupsEnabled: function (on) {
		var v = this.maps[this.api];
		v.popupEnabled = !!on;
		if (!on && v.closePopup) { v.closePopup(); }
	},

	latLonToPixel: function (lat, lon, h) {
		var v = this.maps[this.api], E = mxn.esri;
		if (!v.ready) { return null; }
		// a real Point: the 3D scene does not take a plain object (the 2D view does)
		var pt = E && E.Point ? new E.Point({ longitude: lon, latitude: lat, z: h || 0 }) : { type: 'point', longitude: lon, latitude: lat, z: h || 0, spatialReference: { wkid: 4326 } };
		// the far side of the 3D globe is hidden (toScreen gives it a place anyway)
		if (v.type === '3d' && v.camera && v.viewingMode !== 'local') {
			var ecef = function (lo, la, hh) { var r = 6371000 + (hh || 0), a = lo * Math.PI / 180, b = la * Math.PI / 180; return [r * Math.cos(b) * Math.cos(a), r * Math.cos(b) * Math.sin(a), r * Math.sin(b)]; };
			var cp = v.camera.position, C = ecef(cp.longitude, cp.latitude, cp.z), P = ecef(lon, lat, h);
			if ((C[0] - P[0]) * P[0] + (C[1] - P[1]) * P[1] + (C[2] - P[2]) * P[2] < 0) { return null; }
		}
		var p = v.toScreen(pt);
		return p && isFinite(p.x) ? { x: p.x, y: p.y } : null;
	},
	getBearing: function () {
		var v = this.maps[this.api];
		var r = v.type === '3d' ? (v.camera ? v.camera.heading : 0) : -v.rotation;
		return Math.round(((r % 360) + 360) % 360);
	},

	setBearing: function (deg) {
		var v = this.maps[this.api];
		if (v.type === '3d') { v.goTo({ heading: deg }); } else { v.goTo({ rotation: -deg }); }
		return true;
	},

	getPitch: function () {
		var v = this.maps[this.api];
		return v.type === '3d' && v.camera ? Math.round(v.camera.tilt) : 0;
	},

	setPitch: function (deg) {
		var v = this.maps[this.api];
		if (v.type !== '3d') {
			if (!(deg > 0)) { return true; }
			// a MapView cannot tilt: switch to the SceneView on the same map, then tilt it
			this.providerHook('set3D', [true]);
			this.is3D = true;
			v = this.maps[this.api];
		}
		v.when(function () { v.goTo({ tilt: deg })['catch'](function () { }); });
		return true;
	},

	flyTo: function (lat, lon, zoom) {
		this.maps[this.api].goTo({ center: [lon, lat], zoom: zoom }, { duration: 800 });
		return true;
	},

	/** swaps MapView <-> SceneView on the same container and map (layers, graphics and data layers stay) */
	set3D: function (on) {
		var E = mxn.esri, v = this.maps[this.api];
		if ((v.type === '3d') === on) { return true; }
		var Ctor = on ? E.SceneView : E.MapView;
		var opts = { container: v.container, map: this.esriMap, center: v.center, zoom: Math.round(v.zoom) };
		if (!on) { opts.constraints = { snapToZoom: true }; }
		var widgets = this.esriWidgets || {};
		Object.keys(widgets).forEach(function (k) { try { v.ui.remove(widgets[k]); widgets[k].destroy(); } catch (e) { /* gone */ } });
		this.esriWidgets = {};
		(this.dataLayers || []).forEach(function (l) { if (l._esriEditor) { try { l._esriEditor.destroy(); } catch (e) { /* gone */ } l._esriEditor = null; } });
		v.container = null;
		var nv = new Ctor(opts);
		this.maps[this.api] = nv;
		this.esriDataClick = null;   // the data-layer click handler belongs to the old view
		var me = this;
		this.providerHook('esriWireView', [nv, opts.zoom]);
		// client-side graphics switch between 2D and 3D symbols; feature layers get their 3D renderer
		(this.dataLayers || []).forEach(function (l) {
			if (l.native3D) { return; }
			if (l.native) { me.providerHook('dataNativeUpdate', [l]); } else if (l.handle) { l.redraw(); }
		});
		nv.when(function () { if (on) { nv.goTo({ tilt: 55 }, { animate: false })['catch'](function () { }); } me.endPan.fire(); });
		return true;
	},

	setBasemapNamed: function (name) {
		var bm = mxn.esriBasemapFor(name);
		if (!bm) { return false; }
		this.esriMap.basemap = bm;
		this.currentMap.name = name;
		return true;
	},

	basemapNames: function () { return this.providerHook('esriBasemapNames', [], []); },

	setControlVisible: function (name, on) {
		var key = String(name).toLowerCase();
		if (key === 'zoom' || key === 'attribution') {
			if (on) { this.maps[this.api].ui.add(key); } else { this.maps[this.api].ui.remove(key); }
			return true;
		}
		var W = WIDGETS[key];
		if (!W) { return false; }
		var me = this, view = this.maps[this.api];
		this.esriWidgets = this.esriWidgets || {};
		if (!on) {
			if (this.esriWidgets[key]) { view.ui.remove(this.esriWidgets[key]); this.esriWidgets[key].destroy(); delete this.esriWidgets[key]; }
			return true;
		}
		if (this.esriWidgets[key]) { return true; }
		importWidget(W).then(function (Ctor) {
			var opts = { view: view };
			if (key === 'measure') { opts.activeTool = 'distance'; }
			if (key === 'sketch') { opts.layer = me.graphics; opts.creationMode = 'update'; }
			me.esriWidgets[key] = new Ctor(opts);
			view.ui.add(me.esriWidgets[key], key === 'compass' || key === 'home' || key === 'locate' ? 'top-left' : 'top-right');
		});
		return true;
	},

	controlNames: function () { return ['zoom', 'scale', 'attribution'].concat(Object.keys(WIDGETS)); },

	onPointer: function (type, fn) {
		var view = this.maps[this.api];
		var ev = { click: 'click', dblclick: 'double-click', move: 'pointer-move', down: 'pointer-down', up: 'pointer-up' }[type];
		if (!ev) { return null; }
		var h = view.on(ev, function (e) {
			if (type === 'dblclick' || type === 'down') { if (type === 'dblclick') { e.stopPropagation(); } }
			var p = e.mapPoint || view.toMap({ x: e.x, y: e.y });
			if (p) { fn({ lat: p.latitude, lon: p.longitude, x: e.x, y: e.y }); }
		});
		return function () { h.remove(); };
	},

	exportImage: function () {
		return this.maps[this.api].takeScreenshot({ format: 'png' }).then(function (s) { return s.dataUrl; });
	},

	pixelToLatLon: function (x, y) {
		var p = this.maps[this.api].toMap({ x: x, y: y });
		return p ? { lat: p.latitude, lon: p.longitude } : null;
	},

	/** ArcGIS World Geocoding Service (or mxn.config.esriGeocoder for an Enterprise locator) */
	geocodeNative: function (text) {
		var url = mxn.config.esriGeocoder || 'https://geocode-api.arcgis.com/arcgis/rest/services/World/GeocodeServer';
		var opts = { address: { SingleLine: text }, maxLocations: 5, outFields: ['Match_addr'] };
		return mxn.esri.locator.addressToLocations(url, opts).then(function (res) {
			return res.map(function (c) {
				var e = c.extent;
				var g = e && mxn.esri.webMercatorUtils.canProject && e.spatialReference && e.spatialReference.isWebMercator ? mxn.esri.webMercatorUtils.webMercatorToGeographic(e) : e;
				return { label: c.address, lat: c.location.latitude, lon: c.location.longitude, score: c.score, bbox: g ? [g.ymin, g.ymax, g.xmin, g.xmax] : null };
			});
		});
	}
}
});

})();
