mxn.register('mapzen', {	

  Mapstraction: {
		
	init: function(element, api){

		if (typeof L === 'undefined') {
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
			
		/*		//TODO:  need to rebuild python the js 
		var map = L.map(element.id);
        var layer = Tangram.leafletLayer({
            scene: 'scene.yaml',
            attribution: '<a href="https://mapzen.com/tangram" target="_blank">Tangram</a> | &copy; OSM contributors | <a href="https://mapzen.com/" target="_blank">Mapzen</a>'
        });
        layer.addTo(map);
        map.setView([40.70531887544228, -74.00976419448853], 15);*/
		
		var divMap = document.getElementById(element.id);
		var width = divMap.clientWidth;
		var height = divMap.clientHeight;

		divMap.innerHTML = '<iframe id="wikiFrame" scrolling="no" frameborder="0" width="'+width+'" height="'+height+'" '+
			'src="https://tangrams.github.io/carousel/?tron#16.46606/1.29043/103.85869" '+
			'style="width:'+width+'px; '+height+':600px; border: 1px solid gray; padding: 0px; margin: 0px; resize: both"></iframe>';
			
		this.maps[api] = map;			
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

