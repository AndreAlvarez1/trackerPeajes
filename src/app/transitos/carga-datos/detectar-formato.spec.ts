import { detectarFormato } from './detectar-formato';

describe('Reconocimiento de autopistas', () => {
  const csv = (ejes: string[]) => [['NumeroRegistro'], ...ejes.map(eje => {
    const fila = Array(12).fill('');
    fila[11] = eje;
    return fila;
  })];

  it('distingue concesionarias con el mismo encabezado CSV', () => {
    expect(detectarFormato(csv(['CN', 'AMB', 'NOR']), true)).toEqual([{ formato: 'CNORTENF', tipo: 'noFacturados' }]);
    expect(detectarFormato(csv(['VS']), true)).toEqual([{ formato: 'VSURNF', tipo: 'noFacturados' }]);
    expect(detectarFormato(csv(['desconocido']), true).length).toBe(2);
    expect(() => detectarFormato(csv(['CN', 'VS']), true)).toThrowError(/mezcla/);
  });

  it('reconoce Vespucio Norte sin decidir su facturación', () => {
    const datos = [{ Patente: 'TEST01', Hora: '10:30', Sentido: 'N', Valor: 10, Pórtico: '4' }];
    expect(detectarFormato(datos, false).map(o => o.formato)).toEqual(['VNORTE', 'VNORTENF']);
  });

  it('distingue Punto_Cobro, puntoCobro y Punto Cobro', () => {
    const comun = { Fecha: '', Hora: '', Monto: 0 };
    expect(detectarFormato([{ ...comun, Punto_Cobro: 'A' }], false).map(o => o.tipo)).toEqual(['facturados', 'noFacturados']);
    expect(detectarFormato([{ ...comun, Punto_Cobro: 'A', Facturado: false }], false)).toEqual([{ formato: 'RPASS', tipo: 'ambos' }]);
    expect(detectarFormato([{ puntoCobro: 'A', fecha: '', patente: '' }], false)[0].formato).toBe('RUTASUR');
    expect(detectarFormato([{ ...comun, 'Punto Cobro': 'A', Categoría: 'Auto' }], false)[0].formato).toBe('SURVIAS');
  });

  it('distingue las dos plantillas de Lampa y los encabezados coincidentes de Nahuelbuta y Canopsa', () => {
    expect(detectarFormato([{ __EMPTY: 'Fecha' }], false)[0].formato).toBe('STGOLAMPANF');
    expect(detectarFormato([{ __EMPTY_3: 'Nombre/Razón Social' }], false)[0].formato).toBe('STGOLAMPA');
    const fila = { Pórtico: '', Estado: '', 'Fecha de Tránsito': '', Tarifa_1: '' };
    expect(detectarFormato([fila], false)[0].formato).toBe('CANOPSA');
    expect(detectarFormato([{ ...fila, 'Fecha Limite Pago': '' }], false)[0].formato).toBe('NAHUELBUTA');
    expect(detectarFormato([{ columna: 42 }], false)).toEqual([]);
  });
});
