import { HttpClient } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { Avance, Historial, Intento, describirPaso } from './descargas';
import { HomeComponent } from './home.component';
import { DetalleTransitosComponent } from './detalle-transitos.component';

describe('Home de descargas', () => {
  const carga: Intento = {cuenta:'contrato-1',reporte:'VSURNF',dia:'2026-12-16',estado:'ok',modo:'carga',
    origen:'manual',archivo:'local',leidos:6,nuevos:4,duplicados:2,insertados:4};
  const error: Intento = {...carga,estado:'error',archivo:'fallo_descarga',codigo:'SESION_CERRADA'};
  function iniciar(data: Historial) {
    const http = {get:()=>of(data)} as unknown as HttpClient;
    const c = new HomeComponent(http,{} as AuthService);
    c.ngOnInit();
    return c;
  }
  it('solo muestra consultas y cargas de Vespucio Sur aunque llegue un historial antiguo',()=>{
    const c=iniciar({configurado:true,datos:[carga,{...carga,reporte:'CNORTENF'},
      {...carga,modo:'simulacion' as any}]});
    expect(c.resultados.length).toBe(1);
    expect(c.filas.length).toBe(1);
    expect(c.contrato(c.resultados[0].cuenta)).toBe('Contrato 1');
  });
  it('muestra el último reporte de cada cuenta independientemente de los filtros del historial',()=>{
    const c=iniciar({datos:[carga,{...carga,dia:'2026-12-15'},{...carga,cuenta:'sur',reporte:'VSURNF'}],
      configurado:true});
    expect(c.historialAbierto).toBeFalse();
    expect(c.resultados.length).toBe(2);
    expect(c.resultados[0].dia).toBe('2026-12-16');
    c.filtro='Errores';
    c.filtrar();
    expect(c.filas.length).toBe(0);
    expect(c.resultados.length).toBe(2);
  });
  it('abre el reporte exacto, ordena por horario, pagina y filtra patentes y fechas',()=>{
    const datos=Array.from({length:30},(_,i)=>({patente:i%2?'TEST01':'TEST02',portico:'P1',
      fecha:i<15?'2026-12-10':'2026-12-11',hora:'10:01:'+String(i).padStart(2,'0'),monto:123,eje:'CN'}));
    const get=jasmine.createSpy().and.callFake((url:string)=>of(url.endsWith('/transitos/28') ? datos :
      {datos:[{...carga,detalle:'28'}],configurado:true}));
    const c=new HomeComponent({get} as unknown as HttpClient,{} as AuthService);
    const visor=new DetalleTransitosComponent({} as AuthService);
    visor.ventana={nativeElement:{showModal:()=>{},querySelector:()=>null} as unknown as HTMLDialogElement};
    c.ngOnInit();
    expect(get).toHaveBeenCalledTimes(1);
    c.verTransitos(visor,c.resultados[0]);
    expect(visor.visibles[0].hora).toBe('10:01:29');
    expect(visor.fin).toBe(25);
    visor.paginar(25);
    expect(visor.fin).toBe(30);
    visor.patente='test-01';
    visor.fecha='2026-12-11';
    visor.filtrar();
    expect(visor.inicio).toBe(0);
    expect(visor.visibles.length).toBe(8);
    visor.limpiar();
    expect(visor.datos.length).toBe(0);
    expect(visor.visibles.length).toBe(0);
  });
  it('filtra los registros de la empresa y suma solo cargas confirmadas',()=>{
    const c=iniciar({datos:[carga,error,{...carga,cuenta:'sur',reporte:'VSURNF',modo:'consulta',insertados:0}],configurado:true});
    expect(c.resumen.guardados).toBe(4);
    c.filtro='Errores';
    c.filtrar();
    expect(c.resumen.nuevos).toBeNull();
    expect(c.filas.length).toBe(1);
    c.cuenta='sur';
    c.filtrar();
    expect(c.filas.length).toBe(0);
    expect(c.cuentas).toContain('sur');
  });
  it('cierra la sesión si caduca',()=>{
    const logOut = jasmine.createSpy();
    const c = new HomeComponent({get:()=>throwError(()=>({status:401}))} as unknown as HttpClient,
      {logOut} as unknown as AuthService);
    c.ngOnInit();
    expect(logOut).toHaveBeenCalled();
  });
  it('solo el botón inicia la ejecución y conserva los resultados al pasar al segundo contrato',async ()=>{
    const avance:Avance = {activo:true,modo:'carga',inicio:'2026-12-16T11:00:00Z',pasos:[
      {reporte:'VSURNF',cuenta:'sur',etapas:['conectando'],estado:'ejecutando'},
      {reporte:'VSURNF',cuenta:'contrato-2',etapas:[],estado:'pendiente'}
    ]};
    const post = jasmine.createSpy().and.returnValue(of(avance));
    let consultas=0;
    const http = { post, get:(url:string)=>{
      if (url.endsWith('/progreso')) {
        consultas++;
        avance.pasos[0]={...avance.pasos[0],estado:'ok',nuevos:4,duplicados:2,insertados:4};
        avance.pasos[1]={...avance.pasos[1],estado:'ejecutando',etapas:['conectando','descargando']};
        return of(avance);
      }
      return of({datos:[carga],configurado:true,modo:'carga'});
    }};
    const c = new HomeComponent(http as unknown as HttpClient,{} as AuthService);
    c.ngOnInit();
    expect(post).not.toHaveBeenCalled();
    c.actualizar();
    c.actualizar();
    expect(post).toHaveBeenCalledTimes(1);
    expect(c.pasos[0].mensaje).toBe('Conectando con Vespucio Sur…');
    expect(c.pasos[1].mensaje).toBe('En espera');
    await new Promise(resolve=>setTimeout(resolve,20));
    c.ngOnDestroy();
    expect(consultas).toBe(1);
    expect(c.pasos[0].mensaje).toBe('Actualizado');
    expect(c.pasos[0].nuevos).toBe(4);
    expect(c.pasos[1].mensaje).toBe('Descargando…');
  });
  it('recupera el avance sin enviar de nuevo el inicio tras perder la respuesta',async ()=>{
    const avance: Avance = {activo:true,modo:'consulta',inicio:new Date().toISOString(),
      pasos:[{reporte:'VSURNF',cuenta:'contrato-2',etapas:['conectando'],estado:'ejecutando'}]};
    const post = jasmine.createSpy().and.returnValue(throwError(()=>({status:0})));
    const http = {post,get:(url:string)=>{
      if (url.endsWith('/progreso')) {
        avance.pasos[0].estado='error';
        avance.pasos[0].codigo='ACCESO_RECHAZADO';
        avance.activo=false;
        return of(avance);
      }
      return of({datos:avance.activo ? [] : [error],configurado:true,modo:'consulta',avance:post.calls.any()?avance:undefined});
    }};
    const c = new HomeComponent(http as unknown as HttpClient,{} as AuthService);
    c.ngOnInit();
    c.actualizar();
    expect(c.recuperar).toBeTrue();
    c.actualizar();
    await new Promise(resolve=>setTimeout(resolve,20));
    c.ngOnDestroy();
    expect(post).toHaveBeenCalledTimes(1);
    expect(c.enCurso).toBeFalse();
    expect(c.conProblemas).toBe(1);
    expect(c.filas.length).toBe(1);
    expect(c.pasos[0].mensaje).toContain('rechazó');
  });
  it('sin cuentas solo vuelve a consultar la configuración',async ()=>{
    const post = jasmine.createSpy();
    const get = jasmine.createSpy().and.returnValue(of({datos:[carga],configurado:true,
      avance:{inicio:new Date().toISOString(),activo:false,modo:'consulta',codigo:'SIN_CUENTAS',pasos:[]}}));
    const c = new HomeComponent({post,get} as unknown as HttpClient,{} as AuthService);
    c.ngOnInit();
    expect(c.bloqueo).toBe('SIN_CUENTAS');
    expect(c.avance).toBeUndefined();
    c.actualizar();
    expect(get).toHaveBeenCalledTimes(2);
    expect(c.resumen.guardados).toBe(4);
    expect(post).not.toHaveBeenCalled();
    c.ngOnDestroy();
  });
  it('distingue convenios vacíos y consultas de una carga',()=>{
    const paso = {cuenta:'sur',reporte:'VSURNF',estado:'ok' as const,etapas:['consultando','sin_movimientos','registrando']};
    expect(describirPaso(paso,'carga').mensaje).toBe('Sin movimientos');
    expect(describirPaso({...paso,etapas:['comparando']},'consulta').mensaje).toContain('sin guardar');
  });
});
