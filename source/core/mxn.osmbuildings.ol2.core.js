mxn.register('osmbuildings.ol2', {	

	Mapstraction: {
	
		init: function(element, api){
			// must use <meta name="referrer" content="no-referrer" /> in HTML
			var self = this;
			
			/*if (typeof jump === 'undefined') {
				throw new Error(api + ' map script not imported');
			}*/


			this.controls = {
				pan: null,
				zoom: null,
				overview: null,
				scale: null,
				map_type: null
			};
			
			/*
			this.layers = {};
			this.overlays = {};
			*/
			//TODO: add the proper maps
			this.currentMapType = mxn.Mapstraction.ROAD;
			this.defaultBaseMaps = [
				{
					mxnType: mxn.Mapstraction.ROAD,
					providerType: 'mxn.BaseMapProviders.Esri',
					nativeType: false
				},
				{
					mxnType: mxn.Mapstraction.SATELLITE,
					providerType: 'mxn.BaseMapProviders.Esri.WorldImagery',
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
			
			//this.initBaseMaps();		

			var map = new OpenLayers.Map('map');
			map.addControl(new OpenLayers.Control.LayerSwitcher());
			map.addLayer(new OpenLayers.Layer.OSM());
			map.setCenter(
			  new OpenLayers.LonLat(13.40988, 52.52111)
				.transform(
				  new OpenLayers.Projection('EPSG:4326'),
				  map.getProjectionObject()
				),
			  16
			);

			var osmb = new OSMBuildings(map).load();

			this.maps[api] = map;
			this.layers = {};		
			this.loaded[api] = true;
			
		}	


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