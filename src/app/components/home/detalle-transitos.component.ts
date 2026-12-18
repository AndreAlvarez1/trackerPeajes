import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { Observable, Subscription, timeout } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { TransitoInforme } from './descargas';

export interface Reporte {
  via: string;
  cuenta: string;
  reporte: string;
  detalle?: string;
  modo: string;
  leidos?: number;
}

@Component({
  selector:'app-detalle-transitos',
  templateUrl:'./detalle-transitos.component.html',
  styleUrls:['./detalle-transitos.component.css']
})
export class DetalleTransitosComponent implements OnDestroy {
  @ViewChild('ventana') ventana!: ElementRef<HTMLDialogElement>;
  private consulta?: Subscription;
  reporte?: Reporte;
  datos: TransitoInforme[] = [];
  visibles: TransitoInforme[] = [];
  fechas: string[] = [];
  patente = '';
  fecha = '';
  cargando = false;
  error = '';
  inicio = 0;
  readonly tamano = 25;
  readonly pesos = new Intl.NumberFormat('es-CL',{maximumFractionDigits:2});

  constructor(private auth:AuthService) {}

  abrir(reporte:Reporte, cargar:Observable<TransitoInforme[]>) {
    this.limpiar();
    this.reporte = reporte;
    this.cargando = true;
    this.ventana.nativeElement.showModal();
    this.consulta = cargar.pipe(timeout(20000)).subscribe({
      next: datos=>{
        this.cargando = false;
        if (!Array.isArray(datos)) {
          this.error = 'Actualiza el servidor para consultar los tránsitos.';
          return;
        }
        this.datos = datos.slice().sort((a,b)=>b.fecha.localeCompare(a.fecha) || b.hora.localeCompare(a.hora));
        this.fechas = [...new Set(this.datos.map(t=>t.fecha))];
        this.filtrar();
      },
      error: err=>{
        this.cargando = false;
        if (err.status===401) return this.auth.logOut();
        this.error = err.status===404 ? 'El detalle ya no está disponible. Vuelve a actualizar las descargas.' :
          'No se pudo consultar el archivo. Cierra el detalle y vuelve a intentarlo.';
      }
    });
  }

  dia(fecha:string) { return fecha.split('-').reverse().join('/'); }
  get fin() { return Math.min(this.inicio+this.tamano,this.visibles.length); }
  filtrar() {
    const normalizar = (s:string)=>s.toUpperCase().replace(/[.\s-]/g,'');
    const busca = normalizar(this.patente);
    this.visibles = this.datos.filter(t=>(!this.fecha || t.fecha===this.fecha) && normalizar(t.patente).includes(busca));
    this.paginar(0);
  }
  paginar(inicio:number) {
    this.inicio = inicio;
    const lista = this.ventana.nativeElement.querySelector('.lista');
    if (lista) lista.scrollTop = 0;
  }

  limpiar() {
    this.consulta?.unsubscribe();
    this.reporte = undefined;
    this.error = this.fecha = this.patente = '';
    this.datos = this.visibles = [];
    this.fechas = [];
    this.inicio = 0;
  }
  ngOnDestroy() { this.limpiar(); }
}
