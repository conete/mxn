/*
 * mxn 3D on CesiumJS: camera, terrain, 3D buildings, OGC 3D Tiles, I3S scene layers, glTF models and Google's
 * photorealistic 3D Tiles. (Extruded polygons and 3D point symbols are in data/mxn.cesiumv1.data.js.)
 *
 * Terrain: Cesium World Terrain when a Cesium ion token is set (mxn.keys.set('cesium', ...)); without one, Esri's
 * public World Elevation 3D service through Cesium's own ArcGISTiledElevationTerrainProvider.
 * Buildings: Cesium OSM Buildings (ion token), else Esri's OpenStreetMap 3D Buildings scene layer (I3S).
 * 3D Tiles: any tileset.json url, or url: 'google' for Google Photorealistic 3D Tiles (needs your Google key with the
 * Map Tiles API enabled; Google's logo and credits are shown by Cesium).
 */
(function () {

var ESRI_ELEVATION = 'https://elevation3d.arcgis.com/arcgis/rest/services/WorldElevation3D/Terrain3D/ImageServer';
var OSM_BUILDINGS_I3S = 'https://basemaps3d.arcgis.com/arcgis/rest/services/OpenStreetMap3D_Buildings_v1/SceneServer';

function rad(d) { return Cesium.Math.toRadians(d); }

function primitiveOf(h) { return h && (h.tileset || h.i3s || h.entity); }

mxn.register('cesiumv1', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: true, buildings: true, extrude: true, symbols3D: true, tiles3d: true, scene: true, model: true, globe: false };
	},

	setCamera3D: function (cam) {
		var v = this.maps[this.api], c = this.getCenter();
		var lat = typeof cam.lat === 'number' ? cam.lat : c.lat, lon = typeof cam.lon === 'number' ? cam.lon : c.lon;
		var zoom = typeof cam.zoom === 'number' ? cam.zoom : this.getZoom();
		var range = mxn.cesiumZoom.toHeight(v, zoom, lat);
		var heading = typeof cam.heading === 'number' ? cam.heading : this.getBearing();
		var pitch = typeof cam.pitch === 'number' ? cam.pitch : this.getPitch();
		v.camera.flyToBoundingSphere(new Cesium.BoundingSphere(Cesium.Cartesian3.fromDegrees(lon, lat, 0), 1), {
			offset: new Cesium.HeadingPitchRange(rad(heading), rad(Math.min(-5, pitch - 90)), range),
			duration: typeof cam.duration === 'number' ? cam.duration / 1000 : 1.2
		});
		return true;
	},

	getCamera3D: function () {
		var v = this.maps[this.api];
		return { altitude: Math.round(v.camera.positionCartographic.height) };
	},

	set3DTerrain: function (on, opts) {
		var v = this.maps[this.api], scene = v.scene;
		if (!on) { v.terrainProvider = new Cesium.EllipsoidTerrainProvider(); return true; }
		var token = mxn.keys.get('cesium');
		var p = opts.source ? Cesium.CesiumTerrainProvider.fromUrl(opts.source) :
			token ? Cesium.CesiumTerrainProvider.fromIonAssetId(1) : Cesium.ArcGISTiledElevationTerrainProvider.fromUrl(ESRI_ELEVATION);
		scene.setTerrain(new Cesium.Terrain(p));
		if (typeof opts.exaggeration === 'number' && 'verticalExaggeration' in scene) { scene.verticalExaggeration = opts.exaggeration; }
		if (!token && !opts.source) { v.creditDisplay.addStaticCredit(new Cesium.Credit('Terrain: Esri World Elevation 3D')); }
		return true;
	},

	set3DBuildings: function (on) {
		var v = this.maps[this.api], me = this;
		if (!on) {
			if (this.cesiumBuildings) { v.scene.primitives.remove(this.cesiumBuildings); this.cesiumBuildings = null; }
			return true;
		}
		if (this.cesiumBuildings) { return true; }
		var p = mxn.keys.get('cesium') ? Cesium.createOsmBuildingsAsync() : Cesium.I3SDataProvider.fromUrl(OSM_BUILDINGS_I3S);
		this.cesiumBuildingsReady = p.then(function (b) { me.cesiumBuildings = v.scene.primitives.add(b); return b; });
		this.cesiumBuildingsReady['catch'](function (e) { if (window.console) { console.warn('mxn: 3D buildings could not load: ' + e.message); } });
		return true;
	},

	dataNative3D: function (layer) {
		var v = this.maps[this.api], o = layer.options, h = {};
		layer.handle = h;
		if (layer.type === 'model') {
			var pos = Cesium.Cartesian3.fromDegrees(o.lon, o.lat, o.altitude || 0);
			h.entity = v.entities.add({ name: layer.name, position: pos, description: o.popup || undefined,
				orientation: mxn.cesium3D.orient(pos, o.heading, o.pitch, o.roll),
				model: { uri: o.url, scale: o.scale || 1, minimumPixelSize: o.minimumPixelSize || 48, heightReference: o.altitude ? Cesium.HeightReference.RELATIVE_TO_GROUND : Cesium.HeightReference.CLAMP_TO_GROUND,
					color: o.color ? Cesium.Color.fromCssColorString(o.color) : undefined } });
			if (o.size && mxn.gltfSize) { mxn.gltfSize(o.url).then(function (d) { h.entity.model.scale = o.size / (d.y || 1); })['catch'](function () { }); }
			return Promise.resolve(h);
		}
		var p;
		if (layer.type === 'scene') { p = Cesium.I3SDataProvider.fromUrl(o.url); }
		else if (o.url === 'google') {
			p = Cesium.createGooglePhotorealistic3DTileset({ key: mxn.keys.get('google') || undefined });
			v.scene.globe.show = o.globe === true;   // Google's tiles include the terrain and replace the globe
		}
		else { p = Cesium.Cesium3DTileset.fromUrl(o.url, { maximumScreenSpaceError: o.maximumScreenSpaceError || 16 }); }
		return p.then(function (t) {
			if (layer.type === 'scene') { h.i3s = v.scene.primitives.add(t); } else { h.tileset = v.scene.primitives.add(t); }
			if (o.height) { mxn.cesium3D.offset(h.tileset || h.i3s, o.height); }
			return h;
		});
	},

	/** moves (and turns) the model of a model layer -- animations */
	dataModelMove3D: function (layer, o) {
		var e = layer.handle && layer.handle.entity;
		if (!e) { return; }
		var pos = Cesium.Cartesian3.fromDegrees(o.lon, o.lat, o.altitude || 0);
		e.position = pos;
		e.orientation = mxn.cesium3D.orient(pos, o.heading, o.pitch, o.roll);
	},

	dataVisible3D: function (layer, on) { var p = primitiveOf(layer.handle); if (p) { p.show = on; } },
	dataOpacity3D: function (layer, op) {
		var h = layer.handle;
		if (h && h.tileset) { h.tileset.style = new Cesium.Cesium3DTileStyle({ color: 'color("white", ' + op + ')' }); }
	},
	dataRemove3D: function (layer) {
		var v = this.maps[this.api], h = layer.handle;
		if (!h) { return; }
		if (h.entity) { v.entities.remove(h.entity); }
		if (h.tileset || h.i3s) { v.scene.primitives.remove(h.tileset || h.i3s); }
		if (layer.options.url === 'google') { v.scene.globe.show = true; }
	},
	dataZoomTo3D: function (layer) {
		var v = this.maps[this.api], p = primitiveOf(layer.handle);
		if (!p) { return; }
		if (layer.handle.entity) { v.flyTo(p, { offset: new Cesium.HeadingPitchRange(0, rad(-30), 250) }); }
		else if (layer.options.url !== 'google') { v.flyTo(p); }
	}
}
});

/** helpers shared with the Cesium data module */
mxn.cesium3D = {
	/**
	 * orientation of a glTF model at `pos` for a heading in degrees clockwise from north. Cesium turns models so that
	 * their +X axis follows the heading; glTF models face +Z, hence the quarter turn -- the same heading points a model
	 * the same way on ArcGIS, MapLibre and Google.
	 */
	orient: function (pos, heading, pitch, roll) {
		return Cesium.Transforms.headingPitchRollQuaternion(pos, new Cesium.HeadingPitchRoll(Cesium.Math.toRadians((heading || 0) - 90), Cesium.Math.toRadians(pitch || 0), Cesium.Math.toRadians(roll || 0)));
	},
	/** lifts / lowers a tileset by `metres` (tilesets whose height does not match the terrain) */
	offset: function (tileset, metres) {
		if (!tileset || !tileset.boundingSphere) { return; }
		var carto = Cesium.Cartographic.fromCartesian(tileset.boundingSphere.center);
		var surface = Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, 0);
		var moved = Cesium.Cartesian3.fromRadians(carto.longitude, carto.latitude, metres);
		tileset.modelMatrix = Cesium.Matrix4.fromTranslation(Cesium.Cartesian3.subtract(moved, surface, new Cesium.Cartesian3()));
	}
};

})();
