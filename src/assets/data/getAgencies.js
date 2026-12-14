//Cómo usarlo
//Abre shalom.com.pe/agencias y espera a que carguen los marcadores.
//F12 → Console, pega todo el bloque y presiona Enter.
//Si te pide mover el mapa, arrástralo o haz zoom una vez.
//Espera 1 a 3 minutos. Al final se descarga agencias.json y también queda copiado en el portapapeles.

(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // 1) Capturar el mapa si no lo tenemos (o si es el div con id="map")
  if (!window.miMapa || typeof window.miMapa.eachLayer !== 'function') {
    const _fire = L.Map.prototype.fire;
    L.Map.prototype.fire = function (...args) {
      window.miMapa = this;
      return _fire.apply(this, args);
    };
    console.log('👉 Mueve el mapa un poco (arrastra o zoom) para capturarlo...');
    for (let i = 0; i < 600 && !window.miMapa; i++) await sleep(100);
    L.Map.prototype.fire = _fire; // restaurar
    if (!window.miMapa) return console.error('No se capturó el mapa. Mueve el mapa y vuelve a pegar el script.');
  }
  const mapa = window.miMapa;

  // 2) Listar marcadores
  const markers = [];
  mapa.eachLayer(l => { if (l instanceof L.Marker) markers.push(l); });
  console.log(`Marcadores encontrados: ${markers.length}`);

  // 3) Leer el panel lateral que muestra la info del marcador
  const leerPanel = nombre => {
    const hoja = [...document.querySelectorAll('body *')]
      .find(e => e.children.length === 0 && /LUNES/i.test(e.textContent));
    let panel = hoja;
    while (panel && !panel.innerText.includes(nombre)) panel = panel.parentElement;
    return panel ? panel.innerText.trim() : null;
  };

  // 4) Clic simulado en cada marcador
  const crudo = [];
  for (const [i, mk] of markers.entries()) {
    const nombre = mk.getPopup()?.getContent();
    const { lat, lng } = mk.getLatLng();

    mk.fire('click', { latlng: mk.getLatLng() });

    let info = null;
    for (let t = 0; t < 20 && !info; t++) {   // espera hasta 2 s por marcador
      await sleep(100);
      info = leerPanel(nombre);
    }
    crudo.push({ lat, lng, nombre, info });
    if (i % 50 === 0) console.log(`${i}/${markers.length}`);
  }
  mapa.closePopup();
  window.datosRaw = crudo;

  const sinInfo = crudo.filter(d => !d.info);
  console.log(`${crudo.length} registros, ${sinInfo.length} sin info`);

  // 5) Parsear a campos
  const lineas = s => s.split('\n').map(x => x.trim()).filter(Boolean);
  const estructurado = crudo.map(d => {
    const L_ = d.info ? lineas(d.info) : [];
    const iLun = L_.findIndex(x => /^LUNES/i.test(x));
    const iDom = L_.findIndex(x => /^DOMINGOS/i.test(x));
    const iTel = L_.findIndex(x => /^\(?\d{2,3}\)?[\s\d-]{6,}$/.test(x));
    const iKm  = L_.findIndex(x => /\bkm\b/i.test(x));
    return {
      nombre: d.nombre,
      lat: d.lat,
      lng: d.lng,
      ubicacion: L_[1] ?? null,
      direccion: L_[2] ?? null,
      tipo: iKm >= 0 ? (L_[iKm + 1] ?? null) : null,
      horario_lunes_sabado: iLun >= 0 ? (L_[iLun + 1] ?? null) : null,
      horario_domingo: iDom >= 0 ? (L_[iDom + 1] ?? null) : null,
      telefono: iTel >= 0 ? L_[iTel] : null
    };
  });
  window.agencias = estructurado;

  // 6) Descargar y copiar
  const json = JSON.stringify(estructurado, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  a.download = 'agencias.json';
  a.click();
  try { copy(json); } catch {}

  console.table(estructurado.slice(0, 5));
  console.log('✅ Listo: agencias.json descargado');
})();