/*
 * mxn commands on CesiumJS: heading/pitch of the camera, 2D/3D scene modes, named imagery, pointer events, canvas export.
 */
(function () {

function cam(ms) { return ms.maps[ms.api].camera; }

mxn.register('cesiumv1', {
Mapstraction: {

	latLonToPixel: function (lat, lon, h) {
		var v = this.maps[this.api], cart = Cesium.Cartesian3.fromDegrees(lon, lat, h || 0);
		// the far side of the globe is hidden
		if (!new Cesium.EllipsoidalOccluder(Cesium.Ellipsoid.WGS84, v.camera.positionWC).isPointVisible(cart)) { return null; }
		var c = v.scene.cartesianToCanvasCoordinates(cart);
		return c ? { x: c.x, y: c.y } : null;
	},
	pixelToLatLon: function (x, y) {
		var v = this.maps[this.api], c = v.camera.pickEllipsoid(new Cesium.Cartesian2(x, y), Cesium.Ellipsoid.WGS84);
		if (!c) { return null; }
		var g = Cesium.Cartographic.fromCartesian(c);
		return { lat: Cesium.Math.toDegrees(g.latitude), lon: Cesium.Math.toDegrees(g.longitude) };
	},
	getBearing: function () { return Math.round(Cesium.Math.toDegrees(cam(this).heading)) % 360; },

	setBearing: function (deg) {
		var c = cam(this);
		c.setView({ destination: c.position.clone(), orientation: { heading: Cesium.Math.toRadians(deg), pitch: c.pitch, roll: 0 } });
		return true;
	},

	getPitch: function () { return Math.round(90 + Cesium.Math.toDegrees(cam(this).pitch)); },

	setPitch: function (deg) {
		var c = cam(this);
		c.setView({ destination: c.position.clone(), orientation: { heading: c.heading, pitch: Cesium.Math.toRadians(Math.min(0, deg - 90)), roll: 0 } });
		return true;
	},

	flyTo: function (lat, lon, zoom) {
		var v = this.maps[this.api];
		v.camera.flyTo({ destination: Cesium.Cartesian3.fromDegrees(lon, lat, mxn.cesiumZoom.toHeight(v, zoom, lat)), duration: 1.2 });
		return true;
	},

	set3D: function (on) {
		var s = this.maps[this.api].scene;
		if (on) { s.morphTo3D(0.8); } else { s.morphTo2D(0.8); }
		return true;
	},

	setBasemapNamed: function (name) {
		if (!mxn.Basemaps.tile(name)) { return false; }
		var layers = this.maps[this.api].imageryLayers;
		var t = mxn.Basemaps.tile(name);
		layers.remove(layers.get(0), true);
		layers.add(new Cesium.ImageryLayer(new Cesium.UrlTemplateImageryProvider({ url: mxn.util.sanitizeTileURL(t.url), subdomains: t.subdomains || undefined,
			maximumLevel: t.maxZoom, credit: new Cesium.Credit(t.attribution || '', true) })), 0);
		this.currentMap.name = name;
		return true;
	},

	basemapNames: function () { return ['osm', 'streets', 'satellite', 'topo', 'light', 'dark', 'terrain', 'hybrid']; },

	setControlVisible: function () { return false; },
	controlNames: function () { return []; },

	onPointer: function (type, fn) {
		var v = this.maps[this.api];
		var T = Cesium.ScreenSpaceEventType;
		var t = { click: T.LEFT_CLICK, dblclick: T.LEFT_DOUBLE_CLICK, move: T.MOUSE_MOVE, down: T.LEFT_DOWN, up: T.LEFT_UP }[type];
		if (t === undefined) { return null; }
		var h = new Cesium.ScreenSpaceEventHandler(v.scene.canvas);
		h.setInputAction(function (e) {
			var pos = e.position || e.endPosition;
			var cart = v.camera.pickEllipsoid(pos, v.scene.globe.ellipsoid);
			if (!cart) { return; }
			var c = Cesium.Cartographic.fromCartesian(cart);
			fn({ lat: Cesium.Math.toDegrees(c.latitude), lon: Cesium.Math.toDegrees(c.longitude), x: pos.x, y: pos.y });
		}, t);
		if (type === 'dblclick') { v.cesiumWidget.screenSpaceEventHandler.removeInputAction(T.LEFT_DOUBLE_CLICK); }
		return function () { h.destroy(); };
	},

	exportImage: function () {
		var v = this.maps[this.api];
		return new Promise(function (resolve) {
			var done = v.scene.postRender.addEventListener(function () { done(); resolve(v.canvas.toDataURL('image/png')); });
			v.scene.requestRender();
		});
	}
}
});

})();
