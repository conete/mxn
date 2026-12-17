/*
 * mxn 3D on Tencent Maps GL: pitched camera, the vector map's 3D buildings, extruded data layers
 * (ExtrudablePolygonStyle, in data/mxn.tencentglv1.data.js), glTF models (TMap.model.GLTFModel) and 3D Tiles
 * (TMap.model.Tileset3D) from the "model" library. Coordinates in GCJ-02 like the rest of the engine.
 */
(function () {

mxn.register('tencentglv1', {
Mapstraction: {

	caps3D: function () {
		return { view: true, terrain: false, buildings: true, extrude: true, symbols3D: 'columns', tiles3d: !!(TMap.model && TMap.model.Tileset3D), scene: false,
			model: !!(TMap.model && TMap.model.GLTFModel), globe: false };
	},

	setCamera3D: function (cam) {
		var o = {};
		if (typeof cam.lat === 'number' && typeof cam.lon === 'number') { o.center = mxn.tencentgl.toTX(cam.lat, cam.lon); }
		if (typeof cam.zoom === 'number') { o.zoom = cam.zoom; }
		if (typeof cam.heading === 'number') { o.rotation = cam.heading; }
		if (typeof cam.pitch === 'number') { o.pitch = Math.min(80, cam.pitch); }
		this.maps[this.api].easeTo(o, { duration: typeof cam.duration === 'number' ? cam.duration : 1200 });
		return true;
	},

	set3DBuildings: function (on) {
		var map = this.maps[this.api];
		if (this.currentMap.name === 'satellite') { return false; }
		map.setBaseMap({ type: 'vector', features: on ? ['base', 'building3d', 'point', 'label', 'arrow'] : ['base', 'building2d', 'point', 'label', 'arrow'] });
		return true;
	},

	dataNative3D: function (layer) {
		var map = this.maps[this.api], o = layer.options, T = mxn.tencentgl;
		if (layer.type === 'model' && TMap.model && TMap.model.GLTFModel) {
			var m = new TMap.model.GLTFModel({ url: o.url, map: map, position: T.toTX(o.lat, o.lon), rotation: [0, o.heading || 0, 0], scale: o.scale || 1 });
			layer.handle = { obj: m };
			return layer.handle;
		}
		if (layer.type === '3dtiles' && TMap.model && TMap.model.Tileset3D) {
			layer.handle = { obj: new TMap.model.Tileset3D({ url: o.url, map: map }) };
			return layer.handle;
		}
		return undefined;
	},
	dataModelMove3D: function (layer, o) {
		var m = layer.handle && layer.handle.obj;
		if (!m || !m.setPosition) { return; }
		m.setPosition(mxn.tencentgl.toTX(o.lat, o.lon));
		if (m.setRotation) { m.setRotation([0, o.heading || 0, 0]); }
	},
	dataVisible3D: function (layer, on) { var h = layer.handle; if (h && h.obj) { if (on) { h.obj.show(); } else { h.obj.hide(); } } },
	dataRemove3D: function (layer) { var h = layer.handle; if (h && h.obj) { h.obj.remove ? h.obj.remove() : h.obj.destroy(); } },
	dataZoomTo3D: function (layer) { var o = layer.options; if (typeof o.lat === 'number') { this.setCamera3D({ lat: o.lat, lon: o.lon, zoom: 17, pitch: 60 }); } }
}
});

})();
