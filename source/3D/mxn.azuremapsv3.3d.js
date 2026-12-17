/*
 * mxn 3D on Azure Maps v3 (MapLibre based): pitched camera, terrain (map.enableElevation with an ElevationTileSource:
 * AWS Terrain Tiles by default, Terrarium encoding, no key) and extruded data layers (PolygonExtrusionLayer, in
 * data/mxn.azuremapsv3.data.js). Not exercised by the automated tests (needs a key).
 */
(function () {

var ZOOM_OFFSET = 1;

mxn.register('azuremapsv3', {
Mapstraction: {

	caps3D: function () {
		var map = this.maps[this.api];
		return { view: true, terrain: !!(map && map.enableElevation), buildings: false, extrude: true, symbols3D: 'columns', tiles3d: false, scene: false, model: false, globe: false };
	},

	set3D: function (on) {
		this.maps[this.api].setCamera({ pitch: on ? 60 : 0, bearing: on ? -20 : 0, type: 'ease', duration: 600 });
		return true;
	},

	setCamera3D: function (cam) {
		var o = { type: 'ease', duration: typeof cam.duration === 'number' ? cam.duration : 1200 };
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') { o.center = [cam.lon, cam.lat]; }
		if (typeof cam.zoom === 'number') { o.zoom = cam.zoom - ZOOM_OFFSET; }
		if (typeof cam.heading === 'number') { o.bearing = cam.heading; }
		if (typeof cam.pitch === 'number') { o.pitch = cam.pitch; }
		this.maps[this.api].setCamera(o);
		return true;
	},

	set3DTerrain: function (on, opts) {
		var map = this.maps[this.api];
		if (!map.enableElevation || !atlas.source.ElevationTileSource) { return false; }
		if (!on) { map.disableElevation(); return true; }
		if (!this.azureDem) {
			this.azureDem = new atlas.source.ElevationTileSource('mxn-dem', { tiles: [opts.source || mxn.terrain3D.terrarium], encoding: opts.encoding || (opts.source ? 'mapbox' : 'terrarium'),
				tileSize: 256, maxZoom: 15 });
			map.sources.add(this.azureDem);
		}
		map.enableElevation(this.azureDem, typeof opts.exaggeration === 'number' ? opts.exaggeration : 1.3);
		if (map.getCamera().pitch < 30) { map.setCamera({ pitch: 60, type: 'ease', duration: 800 }); }
		return true;
	}
}
});

})();
