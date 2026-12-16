import { Component, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import Swal from 'sweetalert2';
import { ConectorService } from 'src/app/services/conector.service';
import { ExcelService } from 'src/app/services/excel.service';
import { FormatosService } from 'src/app/services/formatos.service';

@Component({
  selector: 'app-todos',
  templateUrl: './todos.component.html',
  styleUrls: ['./todos.component.css']
})
export class TodosComponent implements OnInit {

  loading               = false;
  loading2              = false;
  searchString          = '';

  autopista: any;
  autopistas: any[]     = [{id:0,nombre:'Todas', selected:true}];
  private consulta?: Subscription;
  transitos: any[]      = [];
  date = new Date();
  firstDay            = new Date(this.date.getFullYear(), this.date.getMonth(), 1).toISOString();
  lastDay             = new Date(this.date.getFullYear(), this.date.getMonth() + 1, 0).toISOString();

  constructor(private conex: ConectorService,
              private formato: FormatosService,
              public excelService: ExcelService) { }

  ngOnInit(): void {
    this.firstDay = this.formato.modificarFecha2(this.firstDay);
    this.lastDay  = this.formato.modificarFecha2(this.lastDay);
    this.loading = true;
    this.conex.getDatos('/generales/autopista').subscribe({
      next: (resp: any) => {
        this.autopistas = [{ id: 0, nombre: 'Todas', selected: false },
          ...resp.datos.map((a: any) => ({ ...a, selected: a.id === 6 }))];
        this.loading = false;
        this.filtrarFecha();
      },
      error: () => { this.loading = false; this.errorConsulta(); }
    });
  }

  filtrarFecha() {
    this.consulta?.unsubscribe();
    this.transitos = [];
    const ids = this.autopistas.filter(a => a.id && a.selected).map(a => a.id);
    if (!ids.length) {
      this.loading2 = false;
      return;
    }
    this.loading2 = true;
    const filtro = this.autopistas[0].selected ? '' : '?autopistas=' + ids.join(',');
    const nombres = new Map(this.autopistas.map(a => [a.id, a.nombre]));
    this.consulta = this.conex.getDatos(`/listadoTransitos/${this.conex.empresaId}/${this.firstDay}/${this.lastDay}${filtro}`)
      .subscribe({
        next: (resp: any) => {
          this.transitos = resp.datos.map((t: any) => ({ ...t, autopista: nombres.get(t.autopistaId) }));
          this.loading2 = false;
        },
        error: () => { this.loading2 = false; this.errorConsulta(); }
      });
  }

  private errorConsulta() {
    Swal.fire('No se pudieron cargar los tránsitos', 'Vuelve a consultar el período.', 'error');
  }

  selectAutopista(a: any) {
    a.selected = !a.selected;
    if (a.id === 0) {
      for (const auto of this.autopistas) auto.selected = a.selected;
    } else {
      this.autopistas[0].selected = this.autopistas.slice(1).every(auto => auto.selected);
    }
    this.filtrarFecha();
  }

  selectTransito(c:any){
    console.log('transito', c)
  }

  exportAsXLSX(datos:any, titulo:string): void {    
    const exportar = [];

    for (let d of datos){
        let isFacturado = 'Facturado';
        if (!d.facturado){
          isFacturado = 'No facturado';
        }
        const newRegistro = {
                                patente: d.patente,
                                portico: d.portico,
                                eje: d.eje,
                                fecha: d.fecha,
                                hora: d.hora,
                                autopista: d.autopista,
                                monto: d.monto,
                                facturado: isFacturado
                            }
        exportar.push(newRegistro);
    }
    const nombreArchivo = titulo;
    this.excelService.exportAsExcelFile(exportar, nombreArchivo);
}



}
