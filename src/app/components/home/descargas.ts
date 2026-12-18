import { autopistas, Formato } from '../../transitos/carga-datos/detectar-formato';

export interface TransitoInforme {
  patente: string;
  fecha: string;
  hora: string;
  portico: string;
  eje: string;
  monto: number;
}

export interface Intento {
  detalle?: string;
  cuenta: string;
  reporte: string;
  inicio?: string;
  dia: string;
  origen: 'manual' | 'asistido' | 'local' | 'programada';
  modo: 'consulta' | 'carga';
  estado: 'ok' | 'error' | 'ejecutando' | 'sin_movimientos';
  archivo?: string;
  codigo?: string;
  leidos?: number;
  nuevos?: number;
  insertados?: number;
  duplicados?: number;
  desde?: string;
  hasta?: string;
  vehiculos?: number;
  duracionMs?: number;
}

export interface AccesoSur {
  id:number;
  sufijo:string;
  activa:boolean;
  version:number;
  contratos:number;
  confirmados:number;
}

export interface Historial {
  accesos?: AccesoSur[];
  gestionaAccesos?: boolean;
  empresa?: number;
  bloqueo?: string;
  datos: Intento[];
  configurado: boolean;
  modo?: 'consulta' | 'carga';
  avance?: Avance;
}

export interface Paso {
  detalle?: string;
  vehiculos?: number;
  cuenta: string;
  reporte: string;
  etapas: string[];
  estado: 'pendiente' | 'ejecutando' | 'ok' | 'error' | 'ocupada' | 'omitida';
  codigo?: string;
  nuevos?: number;
  duplicados?: number;
  insertados?: number;
}
export interface Avance {
  inicio: string;
  activo: boolean;
  modo: 'consulta' | 'carga';
  pasos: Paso[];
  codigo?: string;
}

const archivos: Record<string,string> = {
  descargado:'Descargado', fallo_descarga:'Descarga fallida', sin_movimientos:'Sin movimientos',
  local:'Archivo local', fallo_lectura:'Lectura fallida', sin_fuente:'Sin fuente'
};
const errores: Record<string,string> = {
  SIN_CUENTAS:'No hay cuentas activas configuradas para esta empresa.',
  CONFIGURACION_INVALIDA:'Revisar la configuración de cuentas y fuentes del robot.',
  DESTINO_NO_CONFIRMADO:'Revisar la base de destino antes de guardar.',
  ERROR_BASE:'No se pudo completar la consulta a la base de datos.',
  FALTA_HISTORIAL:'Falta preparar el historial de ejecuciones en la base de datos.',
  EMPRESA_OCUPADA:'Ya hay una actualización de la empresa en otro servidor.',
  FALTA_ROBOT:'El robot no está instalado en este servidor.',
  FALTA_FUENTE:'Falta configurar la fuente del reporte.',
  FUENTE_INVALIDA:'La fuente del reporte no es válida.',
  REVISAR_DESCARGA:'Falló la conexión o se interrumpió la descarga.',
  REVISAR_LECTURA:'No se pudo leer el archivo local.',
  REVISAR_REGISTRO:'No se pudo confirmar el resultado en la base. Revisa el historial.',
  REVISAR_VALIDACION:'No se pudo validar el archivo.',
  SESION_CERRADA:'Se cerró la sesión antes de recibir el archivo.',
  TIEMPO_AGOTADO_ACCESO:'Se agotó la espera al ingresar al portal.',
  TIEMPO_AGOTADO:'Se agotó el tiempo de espera.',
  VERIFICACION_PENDIENTE:'El portal requiere verificación. No se descargó el reporte.',
  ACCESO_PAUSADO:'Acceso en pausa. Revisa el último intento en el portal.',
  ACCESO_OCUPADO:'Ya hay una consulta en curso para este acceso.',
  FALTAN_CREDENCIALES:'Faltan los datos de acceso de la cuenta.',
  REVISAR_CREDENCIAL:'No se pudo abrir la credencial. Revisa la configuración del servidor.',
  REVISAR_CONVENIOS:'Revisar los convenios configurados para esta cuenta.',
  PERIODO_DESACTUALIZADO:'El reporte no cubre la fecha de hoy.',
  TOTAL_NO_COINCIDE:'El total del archivo difiere del informado por el portal.',
  CONVENIO_INCORRECTO:'El convenio del portal no coincide con la cuenta.',
  VERIFICACION_FALLIDA:'Falló la verificación del portal.',
  ACCESO_RECHAZADO:'El portal rechazó el acceso.',
  DESCARGA_FALLIDA:'No se recibió el archivo.',
  SIN_FILAS_POR_CONFIRMAR:'Archivo vacío. Verificar en el portal.',
  FORMATO_DESCONOCIDO:'Formato de archivo inválido.',
  REPORTE_INCORRECTO:'El reporte no coincide con la cuenta.',
  REVISAR_IMPORTACION:'Error al comparar o guardar.',
  INTERRUMPIDA:'Se interrumpió el proceso.'
};
const horaChile = new Intl.DateTimeFormat('es-CL',{
  timeZone:'America/Santiago', hourCycle:'h23', hour:'2-digit', minute:'2-digit', second:'2-digit'
});

export function nombreVia(reporte:string) {
  return reporte === 'CNORTE' ? 'Costanera Norte' : autopistas[reporte as Formato] || reporte;
}
export function mensajeError(codigo?:string) {
  return errores[codigo || ''] || codigo || 'Error';
}

const etapas: Record<string,string> = {
  consultando:'Consultando convenio', recibido:'Archivo validado', sin_movimientos:'Sin movimientos',
  conectando:'Conectando', descargando:'Descargando', leyendo:'Leyendo archivo local',
  validando:'Validando archivo', comparando:'Buscando repetidos', guardando:'Guardando tránsitos',
  registrando:'Registrando resultado'
};

export function describirPaso(p: Paso, modo: Avance['modo']) {
  const via = nombreVia(p.reporte);
  const recorrido = p.etapas.map(e=>etapas[e]).join(' → ');
  let mensaje:string;
  switch (p.estado) {
    case 'pendiente': mensaje = 'En espera'; break;
    case 'ejecutando': {
      const etapa = p.etapas[p.etapas.length-1];
      mensaje = etapa === 'conectando' ? 'Conectando con '+via+'…' :
        (etapas[etapa] || 'Preparando consulta')+'…';
      break;
    }
    case 'ocupada': mensaje = 'Otra ejecución ya está procesando esta cuenta.'; break;
    case 'omitida': mensaje = 'Cuenta omitida'; break;
    case 'error': mensaje = mensajeError(p.codigo); break;
    case 'ok': mensaje = p.etapas.includes('sin_movimientos') ? 'Sin movimientos' : modo === 'carga' ? 'Actualizado' : 'Verificado sin guardar'; break;
  }
  return {...p, via, mensaje, recorrido};
}

export function fila(f: Intento) {
  const instante = f.inicio ? Date.parse(f.inicio.includes('T') ? f.inicio.replace(/(\.\d{3})\d+Z$/, '$1Z') :
    f.inicio.replace(' ','T')+'Z') : null;
  const via = nombreVia(f.reporte);
  const portal = ['descargado','fallo_descarga','sin_movimientos'].includes(f.archivo || '');
  const proceso = f.estado === 'error' ? mensajeError(f.codigo) :
    f.estado === 'ejecutando' ? 'En curso' : f.estado === 'sin_movimientos' ? 'Sin archivo' :
    f.modo === 'consulta' ? 'Verificado sin guardar' :
    f.insertados ? 'Carga correcta' : 'Sin nuevos';
  return {...f, via, portal, proceso, instante, hora: instante == null ? '' : horaChile.format(instante),
    resultado: archivos[f.archivo || ''] || (f.estado === 'ejecutando' ? 'En curso' : 'Sin registro')};
}

export type Fila = ReturnType<typeof fila>;
export function totales(filas: Fila[]) {
  const cargas = filas.filter(f => f.estado === 'ok' && f.modo === 'carga');
  const contar = (estado: string) => filas.filter(f => f.archivo === estado).length;
  const sumar = (k: 'leidos' | 'nuevos' | 'duplicados' | 'insertados') =>
    cargas.length && cargas.every(f => f[k] != null) ? cargas.reduce((n,f) => n + f[k]!,0) : null;
  return {descargados: contar('descargado'), fallidos: contar('fallo_descarga'), sinMovimientos: contar('sin_movimientos'),
    leidos: sumar('leidos'), nuevos: sumar('nuevos'), repetidos: sumar('duplicados'), guardados: sumar('insertados')};
}
