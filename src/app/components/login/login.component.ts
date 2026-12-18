import { Component } from '@angular/core';
import { NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { UserModel } from 'src/app/models/user.model';
import { AuthService } from 'src/app/services/auth.service';
import Swal from 'sweetalert2';

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent {
  loading = false;
  user = new UserModel();
  recordar = true;

  constructor(private auth: AuthService, private router: Router) {
    const previo = JSON.parse(localStorage.getItem('paramsTracker') || '{}').user;
    if (previo?.recordar) this.user.email = previo.email;
  }

  login(form: NgForm) {
    if (!form.valid || this.loading) return;
    this.loading = true;
    this.auth.login(this.user.email, this.user.password, this.recordar).subscribe({
      next: () => this.router.navigateByUrl('/home'),
      error: err => {
        this.loading = false;
        const text = err.status === 401 ? 'Revisa el correo y la contraseña.' :
          err.status === 403 ? 'Tu cuenta no tiene una empresa asignada.' :
          'No se pudo conectar con el servidor. Vuelve a intentarlo.';
        Swal.fire({icon:'error', title:'No se pudo iniciar sesión', text});
      }
    });
  }
}
