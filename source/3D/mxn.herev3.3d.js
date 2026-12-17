/*
 * mxn 3D on HERE Maps API 3.1 / 3.2 (HARP engine): tilted / rotated camera and extruded polygons and columns
 * (extrusion + elevation options of H.map.Polygon, in data/mxn.herev3.data.js). Not exercised by the tests (needs a key).
 */
(function () {

mxn.register('herev3', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: false, buildings: false, extrude: true, symbols3D: 'columns', tiles3d: false, scene: false, model: false, globe: false };
	},

	set3D: function (on) {
		this.maps[this.api].getViewModel().setLookAtData({ tilt: on ? 60 : 0, heading: on ? 20 : 0 }, true);
		return true;
	},

	setCamera3D: function (cam) {
		var d = {};
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') { d.position = { lat: cam.lat, lng: cam.lon }; }
		if (typeof cam.zoom === 'number') { d.zoom = cam.zoom; }
		if (typeof cam.heading === 'number') { d.heading = cam.heading; }
		if (typeof cam.pitch === 'number') { d.tilt = Math.min(70, cam.pitch); }
		this.maps[this.api].getViewModel().setLookAtData(d, cam.duration !== 0);
		return true;
	}
}
});

})();
