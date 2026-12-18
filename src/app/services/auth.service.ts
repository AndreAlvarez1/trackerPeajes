import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { tap, timeout } from 'rxjs';
import { environment } from '../../environments/environment';
import { ParamsModel } from '../models/params.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  constructor(private router: Router, private http: HttpClient) {}

  get empresa() {
    return JSON.parse(localStorage.getItem('paramsTracker') || '{}').user?.companyId as number | undefined;
  }

  get headers() {
    return { Authorization: 'Bearer ' + (sessionStorage.getItem('sesionTracker') || '') };
  }

  login(email: string, password: string, recordar: boolean) {
    return this.http.post<{user: Omit<ParamsModel['user'],'recordar'>, token: string}>(
      environment.apiUrl + '/sesion', {email,password}
    ).pipe(timeout(15000), tap(({user,token}) => {
      const params = new ParamsModel();
      params.user = {...user, recordar};
      localStorage.setItem('paramsTracker', JSON.stringify(params));
      sessionStorage.setItem('sesionTracker',token);
      sessionStorage.setItem('usuarioTracker',String(user.id));
    }));
  }

  estaAutenticado(): boolean {
    const user = JSON.parse(localStorage.getItem('paramsTracker') || '{}').user;
    return !!user?.id && !!sessionStorage.getItem('sesionTracker') &&
      sessionStorage.getItem('usuarioTracker') === String(user.id);
  }

  logOut() {
    if (sessionStorage.getItem('sesionTracker')) {
      this.http.delete(environment.apiUrl + '/sesion',{headers:this.headers}).subscribe({error:()=>{}});
    }
    sessionStorage.removeItem('sesionTracker');
    sessionStorage.removeItem('usuarioTracker');
    const params = new ParamsModel();
    const user = JSON.parse(localStorage.getItem('paramsTracker') || '{}').user;
    if (user?.recordar) params.user.email = user.email;
    localStorage.setItem('paramsTracker', JSON.stringify(params));
    this.router.navigateByUrl('/login');
  }
}
