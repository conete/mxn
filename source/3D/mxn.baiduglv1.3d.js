/*
 * mxn 3D on Baidu Maps GL: pitched / rotated camera, Baidu's 3D buildings, the "earth" globe view, and extruded
 * data layers and columns (BMapGL.Prism, in data/mxn.baiduglv1.data.js).
 */
(function () {

mxn.register('baiduglv1', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: false, buildings: true, extrude: true, symbols3D: 'columns', tiles3d: false, scene: false, model: false, globe: false };
	},

	setCamera3D: function (cam) {
		var map = this.maps[this.api], B = mxn.baidugl;
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') {
			var z = typeof cam.zoom === 'number' ? cam.zoom + B.ZOFF : map.getZoom();
			if (cam.duration === 0) { map.centerAndZoom(B.toBD(cam.lat, cam.lon), z); } else { map.flyTo(B.toBD(cam.lat, cam.lon), z); }
		}
		else if (typeof cam.zoom === 'number') { map.setZoom(cam.zoom + B.ZOFF); }
		if (typeof cam.heading === 'number') { map.setHeading(cam.heading); }
		if (typeof cam.pitch === 'number') { map.setTilt(Math.min(73, cam.pitch)); }
		return true;
	},

	set3DBuildings: function (on) {
		var map = this.maps[this.api];
		if (!map.setDisplayOptions) { return false; }
		map.setDisplayOptions({ building: on });
		return true;
	}
}
});

})();
