import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ConectorService {

    public url = environment.apiUrl;


  constructor(private http: HttpClient,
              private router: Router) { }

   get empresaId(): number {
      return Number(JSON.parse(localStorage.getItem('paramsTracker') || '{}').user?.companyId);
   }

   getDatos( ruta:string ) {
    console.log(`${this.url + ruta} `);
      return this.http.get( this.url + ruta );
   }
            
    guardarDato(ruta:string, body:any) {
      return this.http.post( this.url + ruta, body );
    }

}
