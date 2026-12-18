import { HttpClient } from '@angular/common/http';
import { Component, EventEmitter, Input, OnDestroy, Output } from '@angular/core';
import { Subscription, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { AccesoSur } from './descargas';

@Component({
  selector:'app-accesos',
  templateUrl:'./accesos.component.html',
  styleUrls:['./accesos.component.css']
})
export class AccesosComponent implements OnDestroy {
  @Input() accesos: AccesoSur[] = [];
  @Input() ocupado = false;
  @Output() cambio = new EventEmitter<void>();
  abierto = false;
  editando?: AccesoSur | null;
  rut = '';
  clave = '';
  enviando = false;
  error = '';
  aviso = '';
  private peticion?: Subscription;
  constructor(private http:HttpClient, private auth:AuthService) {}

  editar(acceso?:AccesoSur|null) {
    this.rut = this.clave = this.aviso = this.error = '';
    this.editando = acceso;
  }
  guardar() {
    if (this.editando === undefined || !this.clave.trim() || (!this.editando && !this.rut.trim())) return;
    this.enviar(this.editando, this.editando?.activa ?? true, this.clave);
  }
  alternar(a:AccesoSur) {
    if (this.editando===undefined) this.enviar(a,!a.activa);
  }
  private enviar(a:AccesoSur|null, activa:boolean, clave?:string) {
    if (this.enviando || this.ocupado) return;
    this.enviando = true;
    this.error = this.aviso = '';
    const url = environment.apiUrl+'/descargas/accesos'+(a ? '/'+a.id : '');
    const datos = a ? {version:a.version,activa,clave} : {rut:this.rut,clave};
    this.clave = '';
    this.peticion = this.http.post(url,datos,{headers:this.auth.headers}).pipe(timeout(20000)).subscribe({
      next:()=>{
        this.enviando = false;
        this.editar();
        this.aviso = !a ? 'Acceso creado.' : clave ? 'Clave actualizada.' : activa ? 'Acceso activado.' : 'Acceso desactivado.';
        this.cambio.emit();
      },
      error:err=>{
        this.enviando = false;
        if (err.status===401) return this.auth.logOut();
        const mensajes:Record<string,string> = {
          RUT_INVALIDO:'Revisa el RUT y su dígito verificador.',
          CLAVE_INVALIDA:'Ingresa una clave válida.',
          RUT_DUPLICADO:'Este RUT ya está registrado para Vespucio Sur.',
          ACCESO_CAMBIO:'El acceso cambió. Recarga la página antes de editarlo.',
          EN_CURSO:'Espera a que termine la descarga.'
        };
        this.error = err.status===403 ? 'Tu usuario no puede administrar accesos.' :
          mensajes[err.error?.codigo] || 'No se pudo confirmar el cambio. Recarga la página para consultar el estado.';
      }
    });
  }
  ngOnDestroy() { this.peticion?.unsubscribe(); this.editar(); }
}
