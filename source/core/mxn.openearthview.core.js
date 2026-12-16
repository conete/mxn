mxn.register('openearthview', {	

  Mapstraction: {
		
	init: function(element, api){

		/*if (typeof Melown === 'undefined') {
			throw new Error(api + ' map script not imported');
		}*/
			
		this.layers = {};
		this.defaultBaseMaps = [
				{
					mxnType: mxn.Mapstraction.ROAD,
					providerType: 'mxn.BaseMapProviders.Esri',	//TODO: change to cartociudad
					//http://www.ign.es/wmts/ign-base?layer=IGNBaseTodo&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=19&TileRow=12
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.SATELLITE,
					providerType: 'mxn.BaseMapProviders.Esri.WorldImagery', 	//TODO: change to cartociudad
					//http://www.ign.es/wmts/pnoa-ma?layer=OI.OrthoimageCoverage&tilematrixset=EPSG%3A3857&Service=WMTS&Request=GetTile&Version=1.0.0&Format=image%2Fjpeg&TileMatrix=5&TileCol=14&TileRow=10
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.HYBRID,
					providerType: 'mxn.BaseMapProviders.Esri.WorldTopoMap',
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.PHYSICAL,
					providerType: 'mxn.BaseMapProviders.Esri.WorldPhysical',
					nativeType: false
				}
			];

	
		var me = this;
		var layers = this.layers;		
		var controls;
		var map;
		
		var world = new OpenEarthView.World(element.id);
            // world.updateSceneLazy();
            world.addLayer(new OpenEarthView.Layer.OSM(
                "OpenStreetMap", [
                    "https://a.tile.openstreetmap.org/${z}/${x}/${y}.png",
                    "https://b.tile.openstreetmap.org/${z}/${x}/${y}.png",
                    "https://c.tile.openstreetmap.org/${z}/${x}/${y}.png"
                ]));
            // world.addLayer(new OpenEarthView.Layer.Building(
            //     "OpenEarthView", [
            //         'http://localhost:8081/3dtile?format=geojson&xtile=${x}&ytile=${y}&zoom=${z}&factor=${f}'
            //     ]));

            // http://localhost:8083/proxycache-geojson?tile=${z},${x},${y}


            // world.addLayer(new OpenEarthView.Layer.OSM(
            //     "OpenCycleMap", [
            //         "https://c.tile.opencyclemap.org/cycle/${z}/${x}/${y}.png"
            //     ]));

            // world.addLayer(new OpenEarthView.Layer.OSM(
            //     "GoogleMap", [
            //         "https://mt0.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}",
            //         "https://mt1.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}",
            //         "https://mt2.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}",
            //         "https://mt3.google.com/vt/lyrs=y&x=${x}&y=${y}&z=${z}"
            //     ], {
            //         mapTextureRequest: 10
            //     }));

            // world.addLayer(new OpenEarthView.Layer.Elevation(
            //     "OpenEarthView", [
            //         'http://localhost:8084/oevElevation?tile=${z},${x},${y},${lod}'
            //     ]));
            // world.addTerrain(new OpenEarthView.Terrain.FlatTerrain("FlatTerrain"));

            // UNESCO
            // world.setCenter(2.3057599523656336, 48.849568465379264);
            // LOUVRE
            world.setCenter(103.85869, 1.29043);
            // MANHATTAN
            // world.setCenter(286.02073690310226, 40.747508647167834);
				
		this.maps[api] = world;	
		this.loaded[api] = true;
		
	},
	
	disableScrollWheelZoom: function () {
		//this.controls.navigation.disableZoomWheel();
	},

	enableDragging: function () {
		//this.controls.navigation.activate();
	},
	
	enableDoubleClickZoom: function () {
		//null function as this is handled by checking the options in the event handler
	},
	

},

LatLonPoint: {		

},

Marker: {	
},

Polyline: {	

},

TileMap: {
}

});

