mxn.register('stamen', {	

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
		
		var map = new OpenLayers.Map(element.id);
		map.addLayer(new OpenLayers.Layer.Stamen("watercolor"));
		map.addLayer(new OpenLayers.Layer.Stamen("terrain"));
		map.addLayer(new OpenLayers.Layer.Stamen("toner"));
		map.addLayer(new OpenLayers.Layer.Stamen("toner-lines"));
		
		
		/*var map = new google.maps.Map(document.getElementById("map"), options);
		map.mapTypes.set("Watercolor", new google.maps.StamenMapType("watercolor"));
		map.mapTypes.set("Toner", new google.maps.StamenMapType("toner"));
		map.mapTypes.set("Terrain", new google.maps.StamenMapType("terrain"));
		map.mapTypes.set("Lines", new google.maps.StamenMapType("toner-lines"));*/
		
		
		//this.setCenterAndZoom(new mxn.LatLonPoint(1.29043 , 103.85869), 5);
		map.setCenter(new OpenLayers.LonLat(103.85869, 1.29043 ));
		//map.zoomTo(7);
		
		this.maps[api] = map;
		this.layers = {};		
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