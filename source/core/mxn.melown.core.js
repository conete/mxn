mxn.register('melown', {	

  Mapstraction: {
		
	init: function(element, api){

		if (typeof Melown === 'undefined') {
				throw new Error(api + ' map script not imported');
			}
			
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

		this.maps[api] = map = Melown.mapBrowser(element.id, {
			map: "https://cdn.melown.com/mario/store/melown2015/map-config/melown/Intergeo-Melown-Earth/mapConfig.json",
			position: ["subj",9.987766,53.552479,"fix",400000.00,0.00,-12.20,0.00,7605.80,23.03],
			authorization: "https://cdn.melown.com/mario/get-token/qduLbzCFlqh8W5PESjzy"
		});
		
		map.on('map-loaded', function(){
			map.flyTo(["obj",14.403566,50.087933,"fix",244.2,78.12,-62.32,0.00,207.71,55.00]); 
			map.setAutorotate(6);			
		});
				
		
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

