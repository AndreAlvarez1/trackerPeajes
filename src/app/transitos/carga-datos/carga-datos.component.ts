import { Component } from '@angular/core';
import { Papa } from 'ngx-papaparse';
import { firstValueFrom } from 'rxjs';
import { ConectorService } from 'src/app/services/conector.service';
import { FormatosService } from 'src/app/services/formatos.service';
import { TransitoModel } from 'src/app/models/transito.model';
import Swal from 'sweetalert2';
import * as XLSX from 'xlsx';

type Tipo = 'facturados' | 'noFacturados' | 'ambos';
const archivos = {
  ACFACTURADO: ['Central', 'facturados'], ACNOFACTURADO: ['Central', 'noFacturados'],
  CNORTEF: ['Costanera Norte', 'facturados'], CNORTENF: ['Costanera Norte', 'noFacturados'],
  VSUR: ['Vespucio Sur', 'facturados'], VSURNF: ['Vespucio Sur', 'noFacturados'],
  VNORTE: ['Vespucio Norte', 'facturados'], VNORTENF: ['Vespucio Norte', 'noFacturados'],
  STGOLAMPA: ['Santiago Lampa', 'facturados'], STGOLAMPANF: ['Santiago Lampa', 'noFacturados'],
  RMAIPO: ['Ruta Maipo', 'ambos'], VORIENTE: ['Vespucio Oriente', 'ambos'],
  RPASS: ['Ruta Pass', 'ambos'], SURVIAS: ['Survias', 'facturados'],
  CANOPSA: ['Canopsa', 'noFacturados'], RUTASUR: ['Ruta Sur', 'facturados'],
  NAHUELBUTA: ['Nahuelbuta', 'facturados']
} as const;
type Formato = keyof typeof archivos;

@Component({
  selector: 'app-carga-datos',
  templateUrl: './carga-datos.component.html',
  styleUrls: ['./carga-datos.component.css']
})
export class CargaDatosComponent {
  verificando = false;
  guardando = false;
  nuevos: TransitoModel[] = [];
  duplicados = 0;
  inicio = 0;
  readonly porPagina = 100;
  autopista = '';
  private activo?: Formato;
  private tipo: Tipo = 'facturados';

  aplicaTarifa: Record<Formato, boolean> = {
    ACFACTURADO: true, ACNOFACTURADO: true, CNORTEF: true, CNORTENF: true,
    VSUR: true, VSURNF: true, VNORTE: true, VNORTENF: true, STGOLAMPA: true,
    STGOLAMPANF: true, RMAIPO: true, VORIENTE: true, RPASS: false,
    SURVIAS: false, CANOPSA: false, RUTASUR: false, NAHUELBUTA: false
  };

  constructor(private papa: Papa, private conex: ConectorService, private formatos: FormatosService) {}

  async cargar(event: Event, formato: Formato, csv = false) {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo || this.guardando || this.verificando) return;
    input.value = '';
    this.verificando = true;
    this.nuevos = [];
    this.duplicados = 0;
    this.inicio = 0;
    this.activo = formato;
    [this.autopista, this.tipo] = archivos[formato];
    try {
      let datos: any[];
      if (csv) {
        datos = this.papa.parse(await archivo.text()).data;
      } else {
        const libro = XLSX.read(await archivo.arrayBuffer(), { type: 'array' });
        datos = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]], { raw: true });
      }
      const filas = this.formatos[formato](datos, this.conex.empresaId);
      if (!Array.isArray(filas)) throw new Error('El archivo no corresponde al formato seleccionado.');
      if (!filas.length) throw new Error('El archivo no contiene tránsitos.');
      const claves = filas.map(({ companyId, patente, autopistaId, portico, fecha, hora, estado }) =>
        ({ companyId, patente, autopistaId, portico, fecha, hora, estado }));
      const resp = await firstValueFrom(this.conex.guardarDato('/post/verificarTransitos/' + this.tipo, claves)) as
        { posiciones: number[]; duplicados: number };
      this.duplicados = resp.duplicados;
      this.nuevos = resp.posiciones.map(i => filas[i]);
      this.actualizarTarifas(formato);
      if (!this.nuevos.length) {
        Swal.fire('Sin tránsitos nuevos', 'Los ' + this.duplicados + ' tránsitos del archivo están repetidos.', 'info');
      }
    } catch (err: any) {
      Swal.fire('No se pudo verificar el archivo', err.error?.mensaje || err.message || 'Revisa el formato y vuelve a intentar.', 'error');
    } finally {
      this.verificando = false;
    }
  }

  aplicarTarifa(formato: Formato) {
    if (this.guardando) return;
    if (formato === 'CNORTEF' || formato === 'CNORTENF') {
      Swal.fire('Costanera Norte', 'Se aplica tarifa excepto en el eje NOR.', 'info');
      return;
    }
    this.aplicaTarifa[formato] = !this.aplicaTarifa[formato];
    if (formato === this.activo) this.actualizarTarifas(formato);
  }

  private actualizarTarifas(formato: Formato) {
    const costanera = formato === 'CNORTEF' || formato === 'CNORTENF';
    for (const fila of this.nuevos) {
      fila.aplicaTarifa = this.aplicaTarifa[formato] && !(costanera && fila.eje === 'NOR') ? 1 : 0;
    }
  }

  async guardar() {
    if (this.guardando || this.verificando || !this.nuevos.length) return;
    this.guardando = true;
    try {
      const resp = await firstValueFrom(this.conex.guardarDato('/post/loteTransitos/' + this.tipo, this.nuevos)) as
        { insertados: number; duplicados: number };
      const omitidos = this.duplicados + resp.duplicados;
      this.nuevos = [];
      Swal.fire('Importación completada', 'Guardados: ' + resp.insertados + '. Repetidos: ' + omitidos + '.', 'success');
    } catch (err: any) {
      Swal.fire('No se pudo confirmar el guardado', err.error?.mensaje || 'Puedes reintentar el mismo lote.', 'error');
    } finally {
      this.guardando = false;
    }
  }
}
