(function (root) {
  'use strict';
  const bounds = [[-38.7, 144.3], [-37.1, 146.3]];
  const streets = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
  const attribution = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';
  const addresses = new Map();
  let lastLookup = 0;

  function addressLookup(lat, lng) {
    const key = lat.toFixed(5) + ',' + lng.toFixed(5);
    if (addresses.has(key)) return addresses.get(key);
    if (Date.now()-lastLookup < 1100) return Promise.reject(Error('Wait a moment and try again.'));
    lastLookup=Date.now();
    const url = new URL('https://nominatim.openstreetmap.org/reverse');
    url.search = new URLSearchParams({lat,lon:lng,format:'jsonv2',zoom:18});
    const lookup = fetch(url,{signal:AbortSignal.timeout(7000)}).then(async response=>{
      if(!response.ok)throw Error('Address lookup unavailable.');
      const data=await response.json();
      return data.display_name || 'No street address found here.';
    }).catch(error=>{addresses.delete(key);throw error;});
    addresses.set(key,lookup);
    return lookup;
  }

  function pinTools(L,map) {
    let placing = false, pin;
    const control = L.control({position:'topright'});
    control.onAdd = () => {
      const button = document.createElement('button');
      button.type='button';
      button.className='vtd-map-pin';
      button.textContent='Drop pin';
      button.setAttribute('aria-pressed','false');
      L.DomEvent.disableClickPropagation(button);
      button.addEventListener('click',()=>{
        placing=!placing;
        button.setAttribute('aria-pressed',String(placing));
        button.textContent=placing?'Select a spot':'Drop pin';
        map.getContainer().classList.toggle('vtd-pin-placing',placing);
      });
      const drop = ({latlng}) => {
        if (!placing) return;
        button.click();
        pin?.remove();
        pin=L.marker(latlng,{draggable:true}).addTo(map);
        const popup = () => {
          const point=pin.getLatLng();
          const body=document.createElement('div');
          const status=document.createElement('p');
          status.textContent=point.lat.toFixed(5)+', '+point.lng.toFixed(5);
          const lookup=document.createElement('button');
          lookup.type='button';
          lookup.textContent='Look up address';
          lookup.onclick=async()=>{
            lookup.disabled=true;
            status.textContent='Looking up address…';
            try { status.textContent=await addressLookup(point.lat,point.lng); }
            catch (error) { status.textContent=error.message || 'Address lookup unavailable.'; lookup.disabled=false; }
          };
          const remove=document.createElement('button');
          remove.type='button';
          remove.textContent='Remove pin';
          remove.onclick=()=>{pin?.remove();pin=null;};
          body.append(status,lookup,remove);
          pin.bindPopup(body).openPopup();
        };
        pin.on('dragend',popup);
        popup();
      };
      map.on('click',drop);
      button.addEventListener('keydown',event=>{
        if(placing && event.key==='Enter'){event.preventDefault();drop({latlng:map.getCenter()});}
      });
      return button;
    };
    control.addTo(map);
  }

  function inside(coordinates) {
    return coordinates && Number.isFinite(coordinates.latitude) && Number.isFinite(coordinates.longitude) &&
      coordinates.latitude >= bounds[0][0] && coordinates.latitude <= bounds[1][0] &&
      coordinates.longitude >= bounds[0][1] && coordinates.longitude <= bounds[1][1];
  }

  function markers(clubs) {
    return clubs.filter(club => inside(club.coordinates)).map(club => ({
      id: club.id, name: club.name, lat: club.coordinates.latitude, lng: club.coordinates.longitude
    }));
  }

  function script(src) {
    return new Promise((resolve, reject) => {
      const element = document.createElement('script');
      const timeout = setTimeout(() => failed(), 7000);
      element.src = src;
      function failed() {
        clearTimeout(timeout);
        element.remove();
        reject(Error('The map library could not load.'));
      }
      element.onload = () => { clearTimeout(timeout); resolve(); };
      element.onerror = failed;
      document.head.append(element);
    });
  }

  let loading;
  function load() {
    if (!loading) loading = (async () => {
      if (!root.L) {
        const css = document.createElement('link');
        css.rel = 'stylesheet';
        css.href = 'web/vendor/leaflet/leaflet.css';
        document.head.append(css);
        await script('web/vendor/leaflet/leaflet.js');
      }
      return root.L;
    })().catch(error => { loading = null; throw error; });
    return loading;
  }

  async function mountNetwork(container, clubs, onClubSelect, { signal, onTileError = () => {}, selectedId } = {}) {
    const L = await load();
    if (signal?.aborted || !container.isConnected) throw new DOMException('Map closed before loading.', 'AbortError');
    const map = L.map(container, {
      maxBounds: bounds, maxBoundsViscosity: 1, minZoom: 9, maxZoom: 19,
      worldCopyJump: false, scrollWheelZoom: false
    });
    const points = markers(clubs);
    if (points.length) {
      map.fitBounds(L.latLngBounds(points.map(point => [point.lat, point.lng])).pad(.15), { maxZoom: 15 });
    } else map.fitBounds(bounds);
    L.control.scale({ imperial: false }).addTo(map);
    map.attributionControl.addAttribution(attribution);

    const groups = new Map(clubs.map(club => [club.id, club.group]));
    const colors = { selected: '#b8f4d9', section: '#238271', competition: '#527eaa', history: '#9a8fa9' };
    points.sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));
    for (const point of points) {
      const active = point.id === selectedId;
      const group = active ? 'selected' : groups.get(point.id) || 'section';
      const label = document.createElement('span');
      label.textContent = point.name;
      L.circleMarker([point.lat, point.lng], {
        radius: active ? 11 : group === 'section' ? 7 : group === 'competition' ? 5 : 4,
        color: active ? '#286b5e' : '#f8fbf9', fillColor: colors[group],
        fillOpacity: group === 'history' ? .72 : 1, weight: active ? 4 : 1.5
      }).addTo(map).bindTooltip(label, { permanent: active, direction: 'top', offset: [0, -9] })
        .on('click', () => onClubSelect({ id: point.id, name: point.name }));
    }

    let destroyed = false;
    pinTools(L,map);
    const layer=L.tileLayer(streets,{attribution,maxZoom:19,noWrap:true,referrerPolicy:'strict-origin-when-cross-origin'});
    const ready=new Promise(resolve=>{
      const timeout = setTimeout(settle, 3000);
      function settle(){
        clearTimeout(timeout);
        layer.off('load',settle);
        signal?.removeEventListener('abort',settle);
        resolve();
      }
      layer.once('load',settle);
      signal?.addEventListener('abort',settle,{once:true});
      layer.on('tileerror',onTileError).addTo(map);
    });

    const observer = new ResizeObserver(() => {
      if (destroyed) return;
      map.invalidateSize({ pan: false });
      map.setMinZoom(Math.max(9, map.getBoundsZoom(L.latLngBounds(bounds), true)));
    });
    observer.observe(container);
    function destroy() {
      if (destroyed) return;
      destroyed = true;
      observer.disconnect();
      signal?.removeEventListener('abort', destroy);
      map.remove();
    }
    signal?.addEventListener('abort', destroy, { once: true });
    return { map, destroy, ready, focusSelected() {
      const point = points.find(item => item.id === selectedId);
      if (point) map.setView([point.lat, point.lng], 17);
    }};
  }

  const api = { bounds, inside, markers, mountNetwork };
  root.BRTAClubMap = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
/* BRTA Power Ratings 9.9g */
