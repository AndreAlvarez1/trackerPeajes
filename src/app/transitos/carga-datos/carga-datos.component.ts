import { Component, OnInit } from '@angular/core';
import { Papa } from 'ngx-papaparse';
import { ParamsModel } from 'src/app/models/params.model';
import { ConectorService } from 'src/app/services/conector.service';
import { FormatosService } from 'src/app/services/formatos.service';
import * as XLSX from 'xlsx';

import Swal from 'sweetalert2'
import { NgForm } from '@angular/forms';
import { forkJoin } from 'rxjs';


@Component({
  selector: 'app-carga-datos',
  templateUrl: './carga-datos.component.html',
  styleUrls: ['./carga-datos.component.css']
})
export class CargaDatosComponent implements OnInit {

  loading             = false;
  loading2            = false;
  guardando           = false;
  params: ParamsModel = new ParamsModel();
  newTransitos:any    = [];
  autopista           = '';
  tipo                = '';
  
  date                = new Date();
  // firstDay         = new Date(this.date.getFullYear(), this.date.getMonth(), 1).toISOString();
  firstDay            = new Date(this.date.getFullYear(), this.date.getMonth() - 6, 1).toISOString();
  lastDay             = new Date(this.date.getFullYear(), this.date.getMonth() + 1, 0).toISOString();
  textoLoading        = 'Cargando Facturados'

  

  facturados:any[]    = [];
  noFacturados:any[]  = [];

  aplicaTarifa        = {
                            ACFACTURADO: true,
                            ACNOFACTURADO: true,
                            CNORTEF: true,
                            CNORTENF: true,
                            VSUR: true,
                            VSURNF: true,
                            VNORTE: true,
                            VNORTENF: true,
                            RMAIPO: true,
                            STGOLAMPA: true,
                            STGOLAMPANF:true,
                            VORIENTE: true,
                            RPASS: false,
                            SURVIAS: false,
                            CANOPSA:false,
                            RUTASUR: false,
                            NAHUELBUTA: false
                        }


  constructor(private papa: Papa,
              private conex: ConectorService,
              private formatos: FormatosService) { 
      this.params = JSON.parse(localStorage.getItem('paramsTracker') || '');
  }

  ngOnInit(): void {
    this.firstDay = this.formatos.modificarFecha2(this.firstDay);
    this.lastDay  = this.formatos.modificarFecha2(this.lastDay);
    this.getFacturados();
  }



  info(){
    console.log('facturados', this.facturados);
    console.log('No facturados', this.noFacturados);
    console.log('news', this.newTransitos);
  }


  filtrarFecha(f:NgForm) {
    this.loading2 = true;
    // Defino los locales que queremos para desplegar los informes
    this.newTransitos = [];

    console.log("filtrar", f.value);

    const fechaIni = f.value["fechaIni"]
    const fechaFin = f.value["fechaFin"]
    this.getFacturados();


    }




  getFacturados(){
    this.loading      = true;
    this.newTransitos = [];
    this.conex.getDatos(`/transitos/transitosF/${this.firstDay}/${this.lastDay}`)
    // this.conex.getDatos('/generales/transitosF')
              .subscribe( (resp:any) => {
                     this.facturados = resp['datos'];
                     this.getNoFacturados();
                     })
  }
 
  getNoFacturados(){
    this.textoLoading = 'Cargando no facturados'
    this.conex.getDatos(`/transitos/transitosNF/${this.firstDay}/${this.lastDay}`)
    .subscribe( (resp:any) => { 
                  this.noFacturados = resp['datos']; 
                  this.loading = false; 
                  this.info();
                })
  }

  addXlsx(event: any, autopista:string){
    this.newTransitos = [];

    console.log('event xlsx', event)
    const file= event.target.files[0];     
    console.log('aca', event.target.files[0]);
    let fileReader = new FileReader();    
    fileReader.readAsArrayBuffer(file);     
    fileReader.onload = (e) => {    
        const arrayBuffer:any = fileReader.result;    
        var data = new Uint8Array(arrayBuffer);    
        var arr = new Array();    
        for(var i = 0; i != data.length; ++i) arr[i] = String.fromCharCode(data[i]);    
        var bstr = arr.join("");    
        var workbook = XLSX.read(bstr, {type:"binary"});    
        var first_sheet_name = workbook.SheetNames[0];    
        var worksheet = workbook.Sheets[first_sheet_name];    
        console.log(XLSX.utils.sheet_to_json(worksheet,{raw:true})); 
        
        const arraylist = XLSX.utils.sheet_to_json(worksheet,{raw:true});     

        this.tojson2(arraylist, autopista);
      
    }    
  }

 
  convertFile(event: any, autopista:string) {
    this.newTransitos = [];

    console.log('event', event)
    this.loading2 = true;

    let file = event.target.files[0];

    const reader = new FileReader();
    reader.readAsText(file);
    reader.onload = () => {
      // console.log('aca', reader.result, autopista);
      this.tojson(reader.result, autopista)
    };
}


tojson(csvData:any, autopista:string){
  console.log('voy co tojson')
  this.papa.parse(csvData,{
    complete: (result) => {
        console.log('Parsed: ', result);
        switch(autopista){
          case 'ACFACTURADO': // Autopista central facturados - Incluye interurbanos
            const transitos1 = this.formatos.ACFACTURADO(result.data, this.params.user.companyId);
            this.tipo         = 'facturados'
            this.autopista    = 'Central Facturados';
            if (transitos1 == 'error'){
              this.error('No es el formato de excel que corresponde');
            } else {
            this.verificarRepetidos(transitos1, this.aplicaTarifa.ACFACTURADO, 'ACFACTURADO');
            }
            break;

          case 'ACNOFACTURADO':  // Autopista central No facturados
            const transitos2 = this.formatos.ACNOFACTURADO(result.data, this.params.user.companyId);
            this.verificarRepetidosNF(transitos2, this.aplicaTarifa.ACNOFACTURADO, 'ACNOFACTURADO');
            this.tipo         = 'No facturados'
            if (transitos2 == 'error'){
              this.error('No es el formato de excel que corresponde');
            } else {
            this.autopista    = 'Central No Facturados';
            }
            break;
        
          case 'CNORTEF':  // Costanera norte No facturados
            this.autopista    = 'Costanera Norte Facturados';
            const transitos3:any = this.formatos.CNORTEF(result.data, this.params.user.companyId);
            this.tipo = 'facturados'
            if (transitos3 == 'error'){
              this.error('No es el formato de excel que corresponde');
            } else {
              this.verificarRepetidos(transitos3, this.aplicaTarifa.CNORTEF, 'CNORTEF');
            }
            break;
       
            case 'CNORTENF':  // Costanera norte No facturados
            this.autopista    = 'Costanera Norte No Facturados';
            const transitos4:any = this.formatos.CNORTENF(result.data, this.params.user.companyId);
            this.tipo = 'No facturados'
            if (transitos4 == 'error'){
              this.error('No es el formato de excel que corresponde');
            } else {
              this.verificarRepetidosNF(transitos4, this.aplicaTarifa.CNORTENF, 'CNORTENF');
            }
            break;
    
            case 'VSUR':  //Vespucio Sur facturados
            this.autopista    = 'Vespucio Sur Facturados';
            const transitos5:any = this.formatos.VSUR(result.data, this.params.user.companyId);
            this.tipo = 'facturados'
            if (transitos5 == 'error'){
              this.error('No es el formato de excel que corresponde');
            } else {
              this.verificarRepetidos(transitos5, this.aplicaTarifa.VSUR, 'VSUR');
            }
            break;
       
            case 'VSURNF':  // Vespucio Sur No facturados
            this.autopista    = 'Vespucio Sur No Facturados';
            const transitos6:any = this.formatos.VSURNF(result.data, this.params.user.companyId);
            this.tipo = 'No facturados'
            if (transitos6 == 'error'){
              this.error('No es el formato de excel que corresponde');
            } else {
              this.verificarRepetidosNF(transitos6, this.aplicaTarifa.VSURNF, 'VSURNF');
            }
         
            break;



      
            
  
  
        }
    }
});
}

tojson2(datos:any, autopista:string){
  switch(autopista){
    case 'VNORTE':  //Vespucio Norte facturados
      this.autopista    = 'Vespucio Norte Facturados';
      const transitos1:any = this.formatos.VNORTE(datos, this.params.user.companyId);
      this.tipo = 'facturados'
      if (transitos1 == 'error'){
        this.error('No es el formato de excel que corresponde');
      } else {
        this.verificarRepetidos(transitos1, this.aplicaTarifa.VNORTE, 'VNORTE');
      }
      break;
      
      case 'VNORTENF':  // Vespucio Norte No facturados
      this.autopista       = 'Vespucio Norte No Facturados';
      const transitos2:any = this.formatos.VNORTENF(datos, this.params.user.companyId);
      this.tipo = 'No facturados'
      if (transitos2 == 'error'){
        this.error('No es el formato de excel que corresponde');
      } else {
        this.verificarRepetidosNF(transitos2, this.aplicaTarifa.VNORTENF, 'VNORTENF');
      }
      break;
   

   
      case 'RMAIPO': 
        this.autopista       = 'Ruta Maipo';
        const transitos3:any = this.formatos.RMAIPO(datos, this.params.user.companyId);
        this.tipo = 'ambos'
        if (transitos3 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosAmbos(transitos3, this.aplicaTarifa.RMAIPO);
        }
        break;

        case 'STGOLAMPA': 
        this.autopista    = 'Santiago Lampa Facturados';
        const transitos4:any = this.formatos.STGOLAMPA(datos, this.params.user.companyId);
        this.tipo = 'facturados'
        if (transitos4 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidos(transitos4, this.aplicaTarifa.STGOLAMPA, 'STGOLAMPA');
        }
        break;
      
        case 'STGOLAMPANF': 
        this.autopista    = 'Santiago Lampa Facturados';
        const transitos8:any = this.formatos.STGOLAMPANF(datos, this.params.user.companyId);
        this.tipo = 'No facturados'
        if (transitos8 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosNF(transitos8, this.aplicaTarifa.STGOLAMPANF, 'STGOLAMPANF');
        }
        break;

        case 'VORIENTE':  // Vespucio No
        this.autopista       = 'Vespucio Norte No Facturados';
        const transitos5:any = this.formatos.VORIENTE(datos, this.params.user.companyId);
        this.tipo = 'ambos'
          if (transitos5 == 'error'){
            this.error('No es el formato de excel que corresponde');
          } else {
            this.verificarRepetidosAmbos(transitos5, this.aplicaTarifa.VORIENTE);
          }
        break;

        case 'RPASS':  // Ruta PAss
        this.autopista    = 'Ruta pass';
        const transitos6:any = this.formatos.RPASS(datos, this.params.user.companyId);
        this.tipo = 'ambos'
        if (transitos6 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosAmbos(transitos6, this.aplicaTarifa.RPASS);
        }
        break;
   
        case 'SURVIAS':  
        this.autopista    = 'Survias';
        const transitos7:any = this.formatos.SURVIAS(datos, this.params.user.companyId);
        this.tipo = 'facturados'
        if (transitos7 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosAmbos(transitos7, this.aplicaTarifa.SURVIAS);
        }
        break;
   
        case 'RUTASUR':  
        console.log('ruta sur');
        this.autopista    = 'RUTASUR';
        const transito11:any = this.formatos.RUTASUR(datos, this.params.user.companyId);
        console.log('transito11', transito11);
        this.tipo = 'facturados'
        if (transito11 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosAmbos(transito11, this.aplicaTarifa.RUTASUR);
        }
        break;
 
 
        case 'CANOPSA':  
        console.log('es canopsa');
        this.autopista    = 'CANOPSA';
        const transitos9:any = this.formatos.CANOPSA(datos, this.params.user.companyId);
        this.tipo = 'No facturados'
        if (transitos9 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosAmbos(transitos9, this.aplicaTarifa.CANOPSA);
        }
        break;
       
        case 'NAHUELBUTA':  
        console.log('es NAHUELBUTA');
        this.autopista    = 'NAHUELBUTA';
        const transitos12:any = this.formatos.NAHUELBUTA(datos, this.params.user.companyId);
        this.tipo = 'facturados'
        if (transitos12 == 'error'){
          this.error('No es el formato de excel que corresponde');
        } else {
          this.verificarRepetidosAmbos(transitos12, this.aplicaTarifa.NAHUELBUTA);
        }
        break;



 
    }
}


// --- Deduplicación eficiente -------------------------------------------
// En vez de recorrer facturados/noFacturados con .find() por cada fila nueva
// (O(n * m)), armamos una sola vez un Set con la clave de cada tránsito
// existente y consultamos ahí (O(1) por fila -> O(n + m) en total).
//
// La clave incluye autopista y pórtico: en varias autopistas la hora se guarda
// solo como HH:MM y un mismo auto cruza más de un pórtico dentro del mismo
// minuto, así que sin pórtico se descartaban tránsitos reales como repetidos.

private clave(t:any): string {
  const txt = (v:any) => String(v ?? '').trim().toUpperCase();
  return [t.autopistaId, txt(t.patente), txt(t.portico), txt(t.fecha), txt(t.hora)].join('|');
}

private setDeClaves(transitos:any[]): Set<string> {
  return new Set(transitos.map(t => this.clave(t)));
}

// Descarta los que ya están en la BD y también los repetidos dentro del mismo
// excel (los archivos de las concesionarias a veces traen la fila dos veces).
private soloNuevos(transitos:any[], existentes:any[]): any[] {
  const claves = this.setDeClaves(existentes);
  const nuevos: any[] = [];

  for (let t of transitos){
    const k = this.clave(t);
    if (claves.has(k)) continue;
    claves.add(k);
    nuevos.push(t);
  }

  return nuevos;
}

// Rango de fechas que cubre el excel recién leído. Comparamos contra ese rango
// y no contra la ventana fija de 6 meses del formulario: los excels traen
// tránsitos retroactivos que quedaban fuera de la ventana y, al no encontrarse
// en memoria, se reinsertaban en cada carga.
private rangoDelExcel(transitos:any[]){
  const fechas = transitos.map((t:any) => t.fecha).filter((f:any) => !!f).sort();
  return {
    ini: fechas[0] || this.firstDay,
    fin: fechas[fechas.length - 1] || this.lastDay
  };
}

// Trae los tránsitos ya guardados para ese rango. Se pide en cada carga, no
// solo en ngOnInit: si no, después de guardar un lote la lista en memoria
// quedaba vieja y el mismo excel volvía a pasar entero como "nuevo".
private traerExistentes(tabla:string, transitos:any[]){
  const { ini, fin } = this.rangoDelExcel(transitos);
  return this.conex.getDatos(`/transitos/${tabla}/${ini}/${fin}`);
}

private errorDeVerificacion(){
  this.loading2     = false;
  this.newTransitos = [];
  Swal.fire({
    icon: 'error',
    title: 'No se pudo verificar',
    text: 'No se pudieron leer los tránsitos ya cargados. No se guardó nada, vuelve a subir el excel.'
  })
}

private avisarSiNoHayNuevos(){
  if (this.newTransitos.length == 0){
    Swal.fire({
      icon: 'warning',
      title: 'No hay nuevos transitos',
      text: 'Todos los transitos del excel ya existian en la base de datos',
    })
  }
  this.loading2 = false;
  console.log('newtransitos', this.newTransitos);
}

private aplicarTarifaYEjeExcluido(transitos:any[], aplicaTarifa:boolean, autopista:string){
  for (let t of transitos){
    t.aplicaTarifa = aplicaTarifa ? 1 : 0;

    if ((autopista == 'CNORTEF' || autopista == 'CNORTENF') && t.eje == 'NOR'){
      t.aplicaTarifa = 0;
    }
  }
}

verificarRepetidos(transitos:any, aplicaTarifa:boolean, autopista:string){
  console.log('AUTOPISTA', autopista, transitos);
  this.aplicarTarifaYEjeExcluido(transitos, aplicaTarifa, autopista);
  this.loading2 = true;

  this.traerExistentes('transitosF', transitos)
      .subscribe({
        next: (resp:any) => {
          this.facturados = resp['datos'];
          this.newTransitos.push(...this.soloNuevos(transitos, this.facturados));
          this.avisarSiNoHayNuevos();
        },
        error: () => this.errorDeVerificacion()
      });
}

verificarRepetidosNF(transitos:any, aplicaTarifa:boolean, autopista:string){
  this.aplicarTarifaYEjeExcluido(transitos, aplicaTarifa, autopista);
  this.loading2 = true;

  this.traerExistentes('transitosNF', transitos)
      .subscribe({
        next: (resp:any) => {
          this.noFacturados = resp['datos'];
          this.newTransitos.push(...this.soloNuevos(transitos, this.noFacturados));
          this.avisarSiNoHayNuevos();
        },
        error: () => this.errorDeVerificacion()
      });
}

verificarRepetidosAmbos(transitos:any, aplicaTarifa:boolean){
  for (let t of transitos){
    t.aplicaTarifa = aplicaTarifa ? 1 : 0;
  }

  this.loading2 = true;

  const facturadosNuevos   = transitos.filter((t:any) => t.estado == 'facturado');
  const noFacturadosNuevos = transitos.filter((t:any) => t.estado != 'facturado');

  forkJoin({
    f:  this.traerExistentes('transitosF', transitos),
    nf: this.traerExistentes('transitosNF', transitos)
  }).subscribe({
      next: (resp:any) => {
        this.facturados   = resp.f['datos'];
        this.noFacturados = resp.nf['datos'];
        this.newTransitos.push(...this.soloNuevos(facturadosNuevos, this.facturados));
        this.newTransitos.push(...this.soloNuevos(noFacturadosNuevos, this.noFacturados));
        this.avisarSiNoHayNuevos();
      },
      error: () => this.errorDeVerificacion()
    });
}




aplicarTarifa(tipo:string){

  let aplica = 0;

  switch (tipo) {
    case 'ACFACTURADO':
      this.aplicaTarifa.ACFACTURADO = !this.aplicaTarifa.ACFACTURADO
      
      if (this.aplicaTarifa.ACFACTURADO){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }

      break;
    case 'ACNOFACTURADO':
      this.aplicaTarifa.ACNOFACTURADO = !this.aplicaTarifa.ACNOFACTURADO
      if (this.aplicaTarifa.ACNOFACTURADO){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }

      break;
    case 'CNORTEF':
      // this.aplicaTarifa.CNORTEF = !this.aplicaTarifa.CNORTEF
      // if (this.aplicaTarifa.CNORTEF){
      //   aplica = 1;
      // }

      // for (let t of this.newTransitos){
      //   t.aplicaTarifa = aplica;
      // }
      this.aplicaFijo('Costanera norte siempre aplica, excepto eje nor oriente');

      break;
    case 'CNORTENF':
      // this.aplicaTarifa.CNORTENF = !this.aplicaTarifa.CNORTENF
      // if (this.aplicaTarifa.CNORTENF){
      //   aplica = 1;
      // }

      // for (let t of this.newTransitos){
      //   t.aplicaTarifa = aplica;
      // }
      this.aplicaFijo('Costanera norte siempre aplica, excepto eje nor oriente');


      break;
    case 'VSUR':
      this.aplicaTarifa.VSUR = !this.aplicaTarifa.VSUR
      if (this.aplicaTarifa.VSUR){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }

      break;
    case 'VSURNF':
      this.aplicaTarifa.VSURNF = !this.aplicaTarifa.VSURNF
      if (this.aplicaTarifa.VSURNF){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }
      break;
  
    case 'VNORTE':
      this.aplicaTarifa.VNORTE = !this.aplicaTarifa.VNORTE
      if (this.aplicaTarifa.VNORTE){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }

      break;
    case 'VNORTENF':
      this.aplicaTarifa.VNORTENF = !this.aplicaTarifa.VNORTENF
      if (this.aplicaTarifa.VNORTENF){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }
      break;

    case 'RMAIPO':
      this.aplicaTarifa.RMAIPO = !this.aplicaTarifa.RMAIPO
      if (this.aplicaTarifa.RMAIPO){
        aplica = 1;
      }
    break
    case 'VORIENTE':
      this.aplicaTarifa.VORIENTE = !this.aplicaTarifa.VORIENTE
      if (this.aplicaTarifa.VORIENTE){
        aplica = 1;
      }
      break;

    case 'STGOLAMPA':
      this.aplicaTarifa.STGOLAMPA = !this.aplicaTarifa.STGOLAMPA
      if (this.aplicaTarifa.STGOLAMPA){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }
      break;

    case 'SURVIAS':
      this.aplicaTarifa.SURVIAS = !this.aplicaTarifa.SURVIAS
      if (this.aplicaTarifa.SURVIAS){
        aplica = 1;
      }

      for (let t of this.newTransitos){
        t.aplicaTarifa = aplica;
      }

      break;
 
  }

  if(tipo){
    console.log(this.aplicaTarifa, 'positivo')
  } else {
    console.log(this.aplicaTarifa, 'negativo')
  }
 
}

guardar(){
  // Sin esta guarda, un segundo click (o un click después del "guardado con
  // éxito", porque la tabla y el botón seguían en pantalla) reenviaba el mismo
  // lote completo: así se duplicaron los registros en la BD.
  if (this.guardando || this.newTransitos.length == 0){
    return;
  }

  this.guardando = true;

  if (this.tipo == 'ambos'){
    this.guadarDiferidos();
  } else {
    this.guardarLote();
  }
}

guardarLote(){
  this.loading = true;

  this.conex.guardarDato(`/post/loteTransitos/${this.tipo}`, this.newTransitos)
            .subscribe({
              next: (resp:any) => {
                console.log('guardé transitos', resp);
                this.terminarGuardado(resp?.['insertados'], resp?.['duplicados']);
              },
              error: (err:any) => this.errorDeGuardado(err)
            });
}

guadarDiferidos(){
 const newFacturados:any[]   = [];
 const newNoFacturados:any[] = [];

 for (let t of this.newTransitos){
  if (t.estado == 'facturado'){
    newFacturados.push(t);
  } else{
    newNoFacturados.push(t);
  }
 }

 console.log('Facturados', newFacturados)
 console.log('No Facturados', newNoFacturados)

 const envios:any = {};
 if (newFacturados.length > 0){
   envios.f  = this.conex.guardarDato(`/post/loteTransitos/facturados`, newFacturados);
 }
 if (newNoFacturados.length > 0){
   envios.nf = this.conex.guardarDato(`/post/loteTransitos/noFacturados`, newNoFacturados);
 }

 if (Object.keys(envios).length == 0){
   this.guardando = false;
   return;
 }

 this.loading = true;

 forkJoin(envios).subscribe({
   next: (resp:any) => {
     console.log('guardé transitos', resp);
     const insertados = (resp.f?.['insertados']  || 0) + (resp.nf?.['insertados']  || 0);
     const duplicados = (resp.f?.['duplicados']  || 0) + (resp.nf?.['duplicados']  || 0);
     this.terminarGuardado(insertados, duplicados);
   },
   error: (err:any) => this.errorDeGuardado(err)
 });
}

// Se vacía la tabla para que el lote no se pueda volver a enviar, y se olvidan
// las listas en memoria para que la próxima carga vuelva a consultar la BD.
private terminarGuardado(insertados?:number, duplicados?:number){
  this.loading       = false;
  this.guardando     = false;
  this.newTransitos  = [];
  this.autopista     = '';
  this.facturados    = [];
  this.noFacturados  = [];

  if (insertados == null){
    this.exito('Transitos guardados con exito');
    return;
  }

  // Si la BD descartó filas por repetidas hay que decirlo: significa que ese
  // excel ya se había subido antes.
  this.exito(duplicados
              ? `Se guardaron ${insertados} tránsitos. Otros ${duplicados} ya estaban en la base y se descartaron.`
              : `Se guardaron ${insertados} tránsitos`);
}

private errorDeGuardado(err:any){
  console.error('error al guardar transitos', err);
  this.loading   = false;
  this.guardando = false;

  Swal.fire({
    icon: 'error',
    title: 'Error al guardar',
    text: 'No se pudo confirmar si el lote quedó guardado. Revísalo en Facturados / No facturados antes de volver a subir el excel.'
  })
}



exito(texto:string){
  Swal.fire({
    icon: 'success',
    title: 'Excelente',
    text: texto,
  })
}


error(texto:string){
  Swal.fire({
    icon: 'warning',
    title: 'Epaa ojo',
    text: texto
  })
  this.newTransitos = [];
  this.loading2     = false;
}

aplicaFijo(texto:string){
  Swal.fire({
    icon: 'warning',
    title: 'No se puede cambiar',
    text: texto
  })
  this.newTransitos = [];
  this.loading2     = false;
}

}

