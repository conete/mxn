/*
 * mxn 3D on 2GIS MapGL: the map draws its buildings in 3D; 3D is a pitched, rotated camera (up to 60 degrees).
 */
(function () {

mxn.register('twogisv1', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: false, buildings: 'always', extrude: false, symbols3D: false, tiles3d: false, scene: false, model: false, globe: false };
	},

	setCamera3D: function (cam) {
		var map = this.maps[this.api], d = { duration: typeof cam.duration === 'number' ? cam.duration : 1000 };
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') { map.setCenter([cam.lon, cam.lat], d); }
		if (typeof cam.zoom === 'number') { map.setZoom(cam.zoom, d); }
		if (typeof cam.heading === 'number') { map.setRotation(cam.heading, d); }
		if (typeof cam.pitch === 'number') { map.setPitch(Math.min(60, cam.pitch), d); }
		return true;
	},

	set3DBuildings: function (on) { return on; }   // always on in the 2GIS styles
}
});

})();
