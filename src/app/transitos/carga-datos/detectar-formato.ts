export type Tipo = 'facturados' | 'noFacturados' | 'ambos';

export const autopistas = {
  ACFACTURADO: 'Autopista Central', ACNOFACTURADO: 'Autopista Central',
  CNORTEF: 'Costanera Norte', CNORTENF: 'Costanera Norte',
  VSUR: 'Vespucio Sur', VSURNF: 'Vespucio Sur',
  VNORTE: 'Vespucio Norte', VNORTENF: 'Vespucio Norte',
  STGOLAMPA: 'Santiago Lampa', STGOLAMPANF: 'Santiago Lampa',
  RMAIPO: 'Ruta Maipo', VORIENTE: 'Vespucio Oriente', RPASS: 'Ruta Pass',
  SURVIAS: 'Survías', CANOPSA: 'Canopsa', RUTASUR: 'Ruta Sur', NAHUELBUTA: 'Nahuelbuta'
};

export type Formato = keyof typeof autopistas;
export interface Opcion {
  formato: Formato;
  tipo: Tipo;
}

const opcion = (formato: Formato, tipo: Tipo): Opcion => ({ formato, tipo });
export const opcionesCsv = [
  opcion('ACFACTURADO', 'facturados'), opcion('ACNOFACTURADO', 'noFacturados'),
  opcion('CNORTEF', 'facturados'), opcion('CNORTENF', 'noFacturados'),
  opcion('VSUR', 'facturados'), opcion('VSURNF', 'noFacturados')
];
const segunEstado = (formato: Formato) => [opcion(formato, 'facturados'), opcion(formato, 'noFacturados')];
export const opcionesExcel = [
  opcion('VNORTE', 'facturados'), opcion('VNORTENF', 'noFacturados'),
  opcion('STGOLAMPA', 'facturados'), opcion('STGOLAMPANF', 'noFacturados'),
  opcion('RMAIPO', 'ambos'), ...segunEstado('RMAIPO'), opcion('VORIENTE', 'ambos'), opcion('RPASS', 'ambos'),
  ...segunEstado('RPASS'), ...segunEstado('SURVIAS'),
  opcion('CANOPSA', 'noFacturados'), opcion('RUTASUR', 'facturados'), opcion('NAHUELBUTA', 'facturados')
];

export function detectarFormato(datos: any[], csv: boolean): Opcion[] {
  const fila = datos[0];
  if (!fila) return [];
  if (csv) {
    if (fila[2] === 'PATENTE' && fila[3] === 'PORTICO') return [opcion('ACNOFACTURADO', 'noFacturados')];
    if (fila[3] === 'Patente') return [opcion('ACFACTURADO', 'facturados')];
    const nf = fila[0] === 'NumeroRegistro';
    if (!nf && fila[0] !== 'FechaHora') return [];
    const norte = opcion(nf ? 'CNORTENF' : 'CNORTEF', nf ? 'noFacturados' : 'facturados');
    const sur = opcion(nf ? 'VSURNF' : 'VSUR', norte.tipo);
    const ejes = new Set<string>(datos.slice(1).map(r => String(r[nf ? 11 : 8] ?? '').trim().toUpperCase()));
    const esNorte = (eje: string) => ['CN', 'NOR', 'AMB'].includes(eje);
    if (ejes.has('VS') && Array.from(ejes).some(esNorte)) {
      throw new Error('El CSV mezcla Costanera Norte y Vespucio Sur. Carga un archivo por autopista.');
    }
    if (ejes.size === 1 && ejes.has('VS')) return [sur];
    if (ejes.size && Array.from(ejes).every(esNorte)) return [norte];
    return [norte, sur];
  }

  const campos = new Set<string>();
  for (const registro of datos) {
    for (const campo of Object.keys(registro)) campos.add(campo);
  }
  const tiene = (...nombres: string[]) => nombres.every(n => campos.has(n));
  if (tiene('FechaHora', 'Plaza', 'CategoriaDescripcion')) {
    return tiene('Facturado') ? [opcion('RMAIPO', 'ambos')] : segunEstado('RMAIPO');
  }
  if (tiene('Portico Entrada', 'Fecha Entrada', 'Portico Salida', 'Estado')) return [opcion('VORIENTE', 'ambos')];
  if (tiene('Patente', 'Hora', 'Sentido', 'Valor') && (tiene('Portico') || tiene('Pórtico'))) {
    return [opcion('VNORTE', 'facturados'), opcion('VNORTENF', 'noFacturados')];
  }
  if (tiene('Punto_Cobro', 'Fecha', 'Hora', 'Monto')) {
    return tiene('Facturado') ? [opcion('RPASS', 'ambos')] : segunEstado('RPASS');
  }
  if (tiene('puntoCobro', 'fecha', 'patente')) return [opcion('RUTASUR', 'facturados')];
  const normalizados = Array.from(campos, c => c.replace(/\s/g, '').toLowerCase());
  if (['puntocobro', 'categoría', 'monto'].every(c => normalizados.includes(c))) return segunEstado('SURVIAS');
  if (fila.__EMPTY_3 === 'Nombre/Razón Social') return [opcion('STGOLAMPA', 'facturados')];
  if (fila.__EMPTY === 'Fecha') return [opcion('STGOLAMPANF', 'noFacturados')];
  if (tiene('Fecha Limite Pago', 'Pórtico', 'Estado')) return [opcion('NAHUELBUTA', 'facturados')];
  if (tiene('Pórtico', 'Estado', 'Fecha de Tránsito', 'Tarifa_1')) return [opcion('CANOPSA', 'noFacturados')];
  return [];
}
