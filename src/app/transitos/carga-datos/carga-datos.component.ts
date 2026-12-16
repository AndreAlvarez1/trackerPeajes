import { Component } from '@angular/core';
import { Papa } from 'ngx-papaparse';
import { firstValueFrom } from 'rxjs';
import { ConectorService } from 'src/app/services/conector.service';
import { FormatosService } from 'src/app/services/formatos.service';
import { TransitoModel } from 'src/app/models/transito.model';
import * as XLSX from 'xlsx';
import { autopistas, detectarFormato, Formato, Opcion, opcionesCsv, opcionesExcel } from './detectar-formato';

interface ArchivoCarga {
  nombre: string;
  datos: any[];
  opciones: Opcion[];
  seleccion: Opcion | null;
  detectada: string;
  tarifa: boolean;
  aviso: string;
  error: string;
  nuevos: TransitoModel[];
  repetidos: number;
  guardados: number | null;
  pagina: number;
}

@Component({
  selector: 'app-carga-datos',
  templateUrl: './carga-datos.component.html',
  styleUrls: ['./carga-datos.component.css']
})
export class CargaDatosComponent {
  archivos: ArchivoCarga[] = [];
  tarea = '';
  arrastrando = false;
  panelAbierto = true;
  verificado = false;
  mensaje = '';
  detalle?: ArchivoCarga;
  readonly porPagina = 100;
  readonly autopistas = autopistas;
  readonly cargaManual = Array.from(new Set(Object.values(autopistas)), nombre => {
    const csv = opcionesCsv.filter(o => autopistas[o.formato] === nombre);
    return {
      nombre,
      acepta: csv.length ? '.csv' : '.xls,.xlsx',
      opciones: csv.length ? csv : opcionesExcel.filter(o => autopistas[o.formato] === nombre)
    };
  });
  readonly etiquetas = { facturados: 'Facturados', noFacturados: 'No facturados', ambos: 'Según cada tránsito' };

  constructor(private papa: Papa, private conex: ConectorService, private formatos: FormatosService) {}

  get porVerificar() { return this.archivos.filter(a => a.guardados === null); }
  get puedeVerificar() {
    const pendientes = this.porVerificar;
    return pendientes.length > 0 && pendientes.every(a => a.seleccion !== null);
  }
  get totalNuevos() { return this.archivos.reduce((s, a) => s + a.nuevos.length, 0); }

  desdeInput(event: Event, opcion?: Opcion) {
    const input = event.target as HTMLInputElement;
    const archivos = Array.from(input.files || []);
    input.value = '';
    return this.agregar(archivos, opcion);
  }

  soltar(event: DragEvent) {
    event.preventDefault();
    this.arrastrando = false;
    return this.agregar(Array.from(event.dataTransfer?.files || []));
  }

  async agregar(files: File[], opcionManual?: Opcion) {
    if (this.tarea || !files.length) return;
    this.invalidar();
    this.tarea = 'Leyendo archivos…';
    try {
      for (const file of files) {
        const item: ArchivoCarga = { nombre: file.name, datos: [], opciones: [], seleccion: null, detectada: '',
          tarifa: false, aviso: '', error: '', nuevos: [], repetidos: 0, guardados: null, pagina: 0 };
        this.archivos.push(item);
        try {
          const csv = /\.csv$/i.test(file.name);
          if (!csv && !/\.xlsx?$/i.test(file.name)) throw new Error('Usa un archivo CSV, XLS o XLSX.');
          const disponibles = csv ? opcionesCsv : opcionesExcel;
          if (opcionManual && !disponibles.some(o => o.formato === opcionManual.formato && o.tipo === opcionManual.tipo)) {
            throw new Error(`El formato de archivo no corresponde a ${autopistas[opcionManual.formato]}.`);
          }
          const contenido = await file.arrayBuffer();
          if (csv) {
            let texto: string;
            try { texto = new TextDecoder('utf-8', { fatal: true }).decode(contenido); }
            catch { texto = new TextDecoder('windows-1252').decode(contenido); }
            const resultado = this.papa.parse(texto, { skipEmptyLines: 'greedy' });
            if (resultado.errors.some(e => e.type === 'Quotes')) throw new Error('Revisa las comillas del CSV.');
            item.datos = resultado.data;
            if (item.datos.length < 2) throw new Error('El CSV no contiene tránsitos.');
          } else {
            const libro = XLSX.read(contenido, { type: 'array' });
            item.datos = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { raw: true });
            if (!item.datos.length) throw new Error('La primera hoja no contiene tránsitos.');
          }
          const candidatas = detectarFormato(item.datos, csv);
          if (opcionManual) {
            item.opciones = disponibles;
            this.elegir(item, opcionManual);
            continue;
          }
          item.opciones = candidatas.length ? candidatas : disponibles;
          const nombres = new Set(candidatas.map(o => autopistas[o.formato]));
          if (nombres.size === 1) item.detectada = Array.from(nombres)[0];
          if (candidatas.length === 1) this.elegir(item, candidatas[0]);
          else if (nombres.size === 1) item.aviso = 'Selecciona el estado de facturación.';
          else item.aviso = 'Selecciona la autopista y el tipo de tránsito.';
        } catch (err) {
          item.error = err instanceof Error ? err.message : 'No se pudo leer el archivo.';
        }
      }
    } finally { this.tarea = ''; }
  }

  elegir(item: ArchivoCarga, seleccion: Opcion | null) {
    this.invalidar();
    item.seleccion = seleccion;
    item.error = '';
    if (seleccion) {
      item.tarifa = !['RPASS', 'SURVIAS', 'CANOPSA', 'RUTASUR', 'NAHUELBUTA'].includes(seleccion.formato);
    }
  }

  corregir(item: ArchivoCarga) {
    item.opciones = /\.csv$/i.test(item.nombre) ? opcionesCsv : opcionesExcel;
    item.detectada = '';
    item.aviso = 'Selecciona la autopista y el tipo de tránsito.';
    this.elegir(item, null);
  }

  tarifaFija(formato?: Formato) {
    return formato === 'CNORTEF' || formato === 'CNORTENF';
  }

  quitar(item: ArchivoCarga) {
    this.archivos = this.archivos.filter(a => a !== item);
    this.invalidar();
  }

  invalidar() {
    this.verificado = false;
    this.mensaje = '';
    this.detalle = undefined;
    for (const a of this.porVerificar) {
      a.nuevos = [];
      a.repetidos = 0;
      a.pagina = 0;
    }
  }

  private preparar(item: ArchivoCarga, opcion: Opcion): TransitoModel[] {
    if (opcion.tipo === 'ambos' && (opcion.formato === 'RPASS' || opcion.formato === 'RMAIPO') &&
        item.datos.some(t => !['true', 'false'].includes(String(t.Facturado).trim().toLowerCase()))) {
      throw new Error('Hay filas sin un estado de facturación válido. Revisa la columna Facturado.');
    }
    const filas = this.formatos[opcion.formato](item.datos, this.conex.empresaId);
    if (!Array.isArray(filas) || !filas.length) throw new Error('Revisa el formato elegido y las columnas del archivo.');
    for (const [i, t] of filas.entries()) {
      if (!t.patente || t.portico == null || !String(t.fecha).match(/^\d{4}-\d{2}-\d{2}$/) ||
          !t.hora || t.monto == null || !Number.isFinite(Number(t.monto))) {
        throw new Error('Revisa los datos del tránsito ' + (i + 1) + ' y el formato elegido.');
      }
      if (opcion.tipo !== 'ambos' && ['RPASS', 'SURVIAS', 'RMAIPO'].includes(opcion.formato)) {
        t.estado = opcion.tipo === 'facturados' ? 'facturado' : 'noFacturado';
      }
      t.aplicaTarifa = item.tarifa && !(this.tarifaFija(opcion.formato) && t.eje === 'NOR') ? 1 : 0;
    }
    return filas;
  }

  async verificar() {
    if (this.tarea || !this.puedeVerificar) return;
    this.invalidar();
    this.tarea = 'Verificando tránsitos…';
    try {
      const lote: { archivo: ArchivoCarga; fila: TransitoModel; estado: string }[] = [];
      let invalido = false;
      for (const archivo of this.porVerificar) {
        const opcion = archivo.seleccion!;
        archivo.error = '';
        try {
          for (const fila of this.preparar(archivo, opcion)) {
            const estado = opcion.tipo === 'ambos' ? fila.estado : (opcion.tipo === 'facturados' ? 'facturado' : 'noFacturado');
            lote.push({ archivo, fila, estado });
          }
        } catch (err) {
          invalido = true;
          archivo.error = err instanceof Error ? err.message : 'No se pudo interpretar el archivo.';
        }
      }
      if (invalido) return;
      // Una sola comparación incluye los repetidos entre archivos del mismo lote.
      const claves = lote.map(({ fila: t, estado }) => ({ companyId: t.companyId, patente: t.patente,
        autopistaId: t.autopistaId, portico: t.portico, fecha: t.fecha, hora: t.hora, estado }));
      const resp = await firstValueFrom(this.conex.guardarDato('/post/verificarTransitos/ambos', claves)) as { posiciones: number[]; duplicados: number };
      if (!Array.isArray(resp.posiciones) || resp.posiciones.length + resp.duplicados !== lote.length ||
          resp.posiciones.some(i => !Number.isInteger(i) || i < 0 || i >= lote.length)) {
        throw new Error('Respuesta de verificación incompleta.');
      }
      const nuevos = new Set(resp.posiciones);
      if (nuevos.size !== resp.posiciones.length) throw new Error('Posiciones de verificación repetidas.');
      lote.forEach(({ archivo, fila }, i) => {
        if (nuevos.has(i)) archivo.nuevos.push(fila);
        else archivo.repetidos++;
      });
      this.verificado = true;
      if (!this.totalNuevos) this.mensaje = 'Sin tránsitos nuevos. Todos los tránsitos del lote están repetidos.';
    } catch (err: any) {
      this.mensaje = err.error?.mensaje || 'No se pudo verificar el lote. Vuelve a intentarlo.';
    } finally { this.tarea = ''; }
  }

  async guardar() {
    if (this.tarea || !this.verificado || !this.totalNuevos) return;
    this.mensaje = '';
    this.detalle = undefined;
    try {
      for (const archivo of this.porVerificar) {
        if (!archivo.nuevos.length) continue;
        this.tarea = 'Guardando ' + archivo.nombre + '…';
        const resp = await firstValueFrom(this.conex.guardarDato('/post/loteTransitos/' + archivo.seleccion!.tipo,
          archivo.nuevos)) as { insertados: number; duplicados: number };
        if (!Number.isInteger(resp.insertados) || !Number.isInteger(resp.duplicados) ||
            resp.insertados < 0 || resp.duplicados < 0 || resp.insertados + resp.duplicados !== archivo.nuevos.length) {
          throw new Error('Respuesta de guardado incompleta.');
        }
        archivo.guardados = resp.insertados;
        archivo.repetidos += resp.duplicados;
        archivo.nuevos = [];
        archivo.datos = [];
      }
      this.mensaje = 'Importación completada.';
    } catch (err: any) {
      this.mensaje = err.error?.mensaje || 'No se pudo confirmar el último archivo. Puedes reintentar los pendientes.';
    } finally { this.tarea = ''; }
  }
}
