import { HttpClient } from '@angular/common/http';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { exhaustMap, Subscription, takeWhile, timeout, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { Avance, describirPaso, fila, Fila, Historial, mensajeError, totales, TransitoInforme } from './descargas';
import type { DetalleTransitosComponent, Reporte } from './detalle-transitos.component';

interface Resultado extends Reporte {
  estado: string;
  resultado: string;
  nuevos?: number;
  duplicados?: number;
  insertados?: number;
  vehiculos?: number;
  dia?: string;
}

@Component({
  selector: 'app-home',
  templateUrl: './home.component.html',
  styleUrls: ['./home.component.css','./historial.css']
})
export class HomeComponent implements OnInit, OnDestroy {
  private consulta?: Subscription;
  private seguimiento?: Subscription;
  private registros: Fila[] = [];
  private readonly url = environment.apiUrl + '/descargas';
  avance?: Avance;
  pasos: ReturnType<typeof describirPaso>[] = [];
  horaInicio = '';
  finalizados = 0;
  porPosicion(index: number) { return index; }
  conProblemas = 0;
  resultados: Resultado[] = [];
  totalLote?: {leidos:number,nuevos:number,duplicados:number,insertados:number};
  historialAbierto = false;
  get delLote() { return !!this.pasos.length; }

  verTransitos(visor:DetalleTransitosComponent, fila:Reporte) {
    if (!fila.detalle) return;
    visor.abrir({...fila,cuenta:this.contrato(fila.cuenta)},this.leer<TransitoInforme[]>(this.url+'/transitos/'+encodeURIComponent(fila.detalle)));
  }
  iniciando = false;
  recuperar = false;
  readonly mensajeError = mensajeError;
  informe?: Historial;
  cargando = false;
  error = '';
  filtros = ['Todo','Portal','Cargas','Errores'];
  filtro = 'Todo';
  cuentas: string[] = [];
  fechas: string[] = [];
  cuenta = '';
  fecha = '';
  filas: Fila[] = [];
  resumen = totales([]);
  limite = 25;

  constructor(private http: HttpClient, private auth: AuthService) {}

  ngOnInit() { this.consultar(); }
  ngOnDestroy() {
    this.consulta?.unsubscribe();
    this.seguimiento?.unsubscribe();
  }

  get enCurso() { return this.iniciando || !!this.avance?.activo; }
  get empresa() { return this.informe?.empresa ?? this.auth.empresa; }
  get totalContratos() {
    return this.informe?.accesos?.filter(a=>a.activa).reduce((s,a)=>s+a.contratos,0) ?? (this.informe?.modo ? 2 : 0);
  }
  contrato(cuenta:string) {
    const partes = /^vs-(\d+)-([12])$/.exec(cuenta);
    if (partes) {
      const acceso = this.informe?.accesos?.find(a=>a.id===Number(partes[1]));
      return (acceso ? 'RUT •••••'+acceso.sufijo : 'Acceso '+partes[1])+' · Contrato '+partes[2];
    }
    return cuenta==='contrato-1' ? 'Contrato 1' : cuenta==='contrato-2' ? 'Contrato 2' : cuenta;
  }

  get bloqueo() {
    const info = this.informe;
    if (!info || this.enCurso) return undefined;
    if (info.bloqueo) return info.bloqueo;
    if (!info.modo) return 'SIN_CUENTAS';
    return info.configurado ? undefined : 'FALTA_HISTORIAL';
  }

  private leer<T>(url: string) {
    return this.http.get<T>(url,{headers:this.auth.headers});
  }

  private mostrar(avance?: Avance) {
    if (avance && avance.inicio !== this.avance?.inicio) {
      this.horaInicio = new Date(avance.inicio).toLocaleString('es-CL',{timeZone:'America/Santiago',hourCycle:'h23'});
    }
    this.avance = avance;
    this.pasos = avance ? avance.pasos.filter(p=>p.reporte==='VSURNF').map(p=>describirPaso(p,avance.modo)) : [];
    this.finalizados = this.pasos.filter(p=>!['pendiente','ejecutando'].includes(p.estado)).length;
    this.conProblemas = this.finalizados - this.pasos.filter(p=>p.estado==='ok').length;
    this.actualizarResultados();
  }

  private actualizarResultados() {
    this.totalLote = undefined;
    if (this.delLote) {
      this.resultados = this.pasos.filter(p=>p.estado!=='pendiente' && p.estado!=='ejecutando')
        .map(p=>({...p,modo:this.avance!.modo,resultado:p.mensaje,
          leidos:p.nuevos!=null && p.duplicados!=null ? p.nuevos+p.duplicados : undefined}));
      const validos = this.resultados.filter(r=>r.estado==='ok');
      if (validos.length && validos.every(r=>r.leidos!=null && r.insertados!=null)) {
        this.totalLote = validos.reduce((s,r)=>({
          leidos:s.leidos+r.leidos!, nuevos:s.nuevos+r.nuevos!,
          duplicados:s.duplicados+r.duplicados!, insertados:s.insertados+r.insertados!
        }),{leidos:0,nuevos:0,duplicados:0,insertados:0});
      }
      return;
    }
    // Tras reiniciar la API solo quedan los intentos registrados por cuenta y reporte.
    const vistos = new Set<string>();
    this.resultados = this.registros.filter(f=>{
      const clave = JSON.stringify([f.cuenta,f.reporte]);
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    }).map(f=>({...f,resultado:f.estado==='sin_movimientos' ? 'Sin movimientos' : f.proceso}));
  }

  private falloSeguimiento(status: number) {
    this.iniciando = false;
    if (status === 401) return this.auth.logOut();
    this.recuperar = true;
    this.error = 'No se pudo confirmar el avance. Consulta el estado antes de iniciar otra actualización.';
  }

  private seguir() {
    this.seguimiento?.unsubscribe();
    this.seguimiento = timer(0,750).pipe(
      exhaustMap(()=>this.leer<Avance | null>(this.url+'/progreso').pipe(timeout(10000))),
      takeWhile(a=>!!a?.activo,true)
    ).subscribe({
      next: a=>{
        if (!a) return this.falloSeguimiento(0);
        this.mostrar(a);
        if (!a.activo) this.consultar();
      },
      error: err=>this.falloSeguimiento(err.status)
    });
  }

  actualizar() {
    if (this.cargando || this.iniciando) return;
    if (!this.informe || this.recuperar || this.bloqueo) return this.consultar();
    if (this.avance?.activo) return;
    this.iniciando = true;
    this.error = '';
    const inicio = this.http.post<Avance>(this.url+'/actualizar',
      {modo:this.informe.modo}, {headers:this.auth.headers});
    this.consulta = inicio.pipe(timeout(15000)).subscribe({
      next: a=>{
        this.iniciando = false;
        this.mostrar(a);
        if (a.activo) this.seguir();
        else this.consultar();
      },
      error: err=>this.falloSeguimiento(err.status)
    });
  }

  consultar() {
    this.cargando = true;
    this.error = '';
    this.consulta = this.leer<Historial>(this.url)
      .pipe(timeout(15000)).subscribe({
        next: informe => {
          this.cargando = false;
          this.recuperar = false;
          const visible = (f:{reporte:string})=>f.reporte==='VSURNF';
          this.informe = {...informe,datos:informe.datos.filter(f=>visible(f) && (f.modo==='carga' || f.modo==='consulta'))};
          this.cargarFilas();
          const avance = informe.avance;
          this.mostrar(avance?.codigo && !avance.activo && avance.codigo === this.bloqueo ? undefined : avance);
          if (informe.avance?.activo) this.seguir();
        },
        error: err => {
          this.cargando = false;
          if (err.status === 401) return this.auth.logOut();
          this.recuperar = true;
          this.error = this.informe ? 'No se pudo actualizar. Se mantiene la consulta anterior.' :
            'No se pudo consultar el historial. Vuelve a intentarlo.';
        }
      });
  }

  private cargarFilas() {
    const datos = this.informe!.datos;
    this.registros = datos.map(fila).sort((a,b) =>
      b.dia.localeCompare(a.dia) || (b.instante || 0) - (a.instante || 0));
    this.fechas = [...new Set(this.registros.map(f=>f.dia))];
    if (!this.fechas.includes(this.fecha)) this.fecha = '';
    this.filtrar();
  }

  filtrar() {
    const via = this.registros;
    this.cuentas = [...new Set(via.map(f=>f.cuenta))];
    if (!this.cuentas.includes(this.cuenta)) this.cuenta = '';
    this.filas = via.filter(f=>
      (!this.cuenta || f.cuenta === this.cuenta) && (!this.fecha || f.dia === this.fecha) &&
      (this.filtro === 'Todo' || (this.filtro === 'Portal' && f.portal) ||
       (this.filtro === 'Cargas' && f.modo === 'carga') ||
       (this.filtro === 'Errores' && f.estado === 'error')));
    this.resumen = totales(this.filas);
    this.limite = 25;
  }

  numero(n?: number | null) { return n == null ? '—' : n.toLocaleString('es-CL'); }
  dia(s: string) { return s.split('-').reverse().join('/'); }
}
