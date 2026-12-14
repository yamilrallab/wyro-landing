(function () {
  // Solo la clave pública (anon). La RLS de leads permite insertar, no leer.
  var SUPABASE_URL = 'https://qixmgrbkqdfponvnkajv.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_vRXwjFYTtZ0fOiae4gnS9Q_2HRSUhYl';
  var WHATSAPP = 'https://wa.me/5491121585520?text=Hola%2C%20tengo%20un%20comercio%20y%20quiero%20informaci%C3%B3n%20sobre%20Wyro';

  // Respaldo si la tabla rubros no responde: EXACTAMENTE la lista de la base y la de
  // linepay (src/utils/rubros.js). Es la misma que viene escrita en el select.
  var RUBROS_RESPALDO = ['Construcción', 'Materiales de construcción', 'Ferretería', 'Electrodomésticos',
    'Mueblería y Deco', 'Tecnología', 'Indumentaria', 'Calzado', 'Artículos deportivos', 'Motos',
    'Bicicletas', 'Óptica', 'Otro'];

  var form = document.getElementById('lead-form');
  if (!form) return;
  var cliente = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  // Sin repetidos y con "Otro" siempre una sola vez, al final
  function ordenarRubros(nombres) {
    var vistos = {}, lista = [];
    nombres.forEach(function (n) {
      n = String(n || '').trim();
      if (n && n !== 'Otro' && !vistos[n]) { vistos[n] = true; lista.push(n); }
    });
    lista.push('Otro');
    return lista;
  }

  function llenarRubros(nombres) {
    var select = form.querySelector('select[name="rubro"]');
    var elegido = select.value;
    var lista = ordenarRubros(nombres);
    while (select.options.length > 1) select.remove(1); // deja "Elegí tu rubro"
    lista.forEach(function (n) {
      var o = document.createElement('option');
      o.textContent = n;
      select.appendChild(o);
    });
    if (elegido && lista.indexOf(elegido) !== -1) select.value = elegido;
  }

  // El select ya trae el respaldo escrito; si la base responde, se reemplaza por la lista de la base
  llenarRubros(RUBROS_RESPALDO);
  cliente.from('rubros').select('nombre, orden').order('orden').then(function (r) {
    if (r.error || !r.data || !r.data.length) {
      if (r.error) console.error('No se pudieron leer los rubros, uso el respaldo:', r.error);
      return;
    }
    llenarRubros(r.data.map(function (x) { return x.nombre; }));
  }, function (err) {
    console.error('No se pudieron leer los rubros, uso el respaldo:', err);
  });
  var errorBox = document.getElementById('lead-error');
  var boton = form.querySelector('button[type="submit"]');
  var textoBoton = boton.textContent;

  function mostrarError(msg, conWhatsApp) {
    errorBox.textContent = msg;
    if (conWhatsApp) {
      var a = document.createElement('a');
      a.href = WHATSAPP;
      a.textContent = 'escribinos por WhatsApp';
      a.style.color = '#B42318';
      errorBox.appendChild(document.createTextNode(' '));
      errorBox.appendChild(a);
      errorBox.appendChild(document.createTextNode('.'));
    }
    errorBox.hidden = false;
  }

  function utm(nombre) {
    var v = new URLSearchParams(window.location.search).get(nombre);
    return v ? v.slice(0, 200) : null;
  }

  // Lleva lo que escriba la gente ("11 2345 6789", "011...", "+54 9 11...") a 549 + 10 dígitos
  function normalizarTelefono(raw) {
    var d = String(raw).replace(/\D/g, '');
    if (d.indexOf('549') === 0 && d.length === 13) d = d.slice(3);
    else if (d.indexOf('54') === 0 && d.length === 12) d = d.slice(2);
    if (d.charAt(0) === '0') d = d.slice(1);
    return d.length === 10 ? '549' + d : null;
  }

  function exito() {
    form.innerHTML =
      '<div style="display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; padding: 24px 8px">' +
        '<span style="width: 56px; height: 56px; border-radius: 50%; background: #E8F7EE; color: #15803D; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 800">✓</span>' +
        '<h3 style="margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -0.5px">¡Listo! Recibimos tus datos</h3>' +
        '<p style="margin: 0; font-size: 16px; line-height: 1.6; color: #4A5266">Un asesor te va a escribir por WhatsApp para activar tu comercio.</p>' +
      '</div>';
  }

  form.addEventListener('submit', async function (e) {
    e.preventDefault();
    errorBox.hidden = true;
    var f = new FormData(form);
    var valor = function (k) { return String(f.get(k) || '').trim(); };

    // Honeypot: si un bot completó el campo oculto, simulamos éxito y no guardamos nada
    if (valor('sitio_web')) { exito(); return; }

    var nombre = valor('nombre'), comercio = valor('comercio'), rubro = valor('rubro'), localidad = valor('localidad');
    if (!nombre || !comercio || !rubro || !localidad || !valor('whatsapp')) {
      mostrarError('Completá todos los campos.');
      return;
    }
    var telefono = normalizarTelefono(valor('whatsapp'));
    if (!telefono) {
      mostrarError('Revisá el WhatsApp: código de área + número, sin el 15. Ej: 11 2345 6789.');
      return;
    }

    boton.disabled = true;
    boton.textContent = 'Enviando...';
    var resultado;
    try {
      resultado = await cliente.from('leads').insert({
        nombre_responsable: nombre,
        nombre_comercio: comercio,
        rubro: rubro,
        localidad: localidad,
        telefono: telefono,
        utm_source: utm('utm_source'),
        utm_medium: utm('utm_medium'),
        utm_campaign: utm('utm_campaign')
      });
    } catch (err) {
      resultado = { error: err };
    }
    if (resultado.error) {
      console.error('Error al guardar el lead:', resultado.error);
      mostrarError('No pudimos enviar tus datos. Probá de nuevo en un rato o', true);
      boton.disabled = false;
      boton.textContent = textoBoton;
      return;
    }
    exito();
  });
})();
