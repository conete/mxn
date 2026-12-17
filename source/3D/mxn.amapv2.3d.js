/*
 * mxn 3D on AMap 2.0: the map is created in 3D view mode, so 3D is a pitched camera; AMap's 3D building blocks and
 * extruded data layers (AMap.Polygon extrusionHeight, in data/mxn.amapv2.data.js). Not exercised by the tests (needs a key).
 */
(function () {

mxn.register('amapv2', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: false, buildings: true, extrude: true, symbols3D: 'columns', tiles3d: false, scene: false, model: false, globe: false };
	},

	setCamera3D: function (cam) {
		var map = this.maps[this.api], d = typeof cam.duration === 'number' ? cam.duration : 1200;
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') {
			map.setZoomAndCenter(typeof cam.zoom === 'number' ? cam.zoom : map.getZoom(), mxn.amap.toA(cam.lat, cam.lon), d === 0, d);
		}
		else if (typeof cam.zoom === 'number') { map.setZoom(cam.zoom, d === 0, d); }
		if (typeof cam.heading === 'number') { map.setRotation(cam.heading, d === 0, d); }
		if (typeof cam.pitch === 'number') { map.setPitch(Math.min(83, cam.pitch), d === 0, d); }
		return true;
	},

	set3DBuildings: function (on) {
		this.maps[this.api].setFeatures(on ? ['bg', 'road', 'point', 'building'] : ['bg', 'road', 'point']);
		return true;
	}
}
});

})();
