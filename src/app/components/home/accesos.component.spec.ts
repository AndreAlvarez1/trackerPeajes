import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { AccesosComponent } from './accesos.component';
import { HomeComponent } from './home.component';

describe('Accesos de Vespucio Sur',()=>{
  const accesos=[1,2].map(id=>({id,sufijo:id===1?'111-1':'222-2',activa:true,version:1,contratos:2,confirmados:0}));
  it('muestra los cuatro contratos y distingue los dos RUT',()=>{
    const c=new HomeComponent({get:()=>of({datos:[],configurado:true,accesos})} as unknown as HttpClient,{} as AuthService);
    c.ngOnInit();
    expect(c.totalContratos).toBe(4);
    expect(c.contrato('vs-1-1')).toContain('111-1');
    expect(c.contrato('vs-2-1')).toContain('222-2');
    expect(c.contrato('vs-2-2')).toContain('Contrato 2');
    c.ngOnDestroy();
  });
  it('edita un acceso sin precargar la clave y envía solo los cambios al servidor',async()=>{
    const post=jasmine.createSpy().and.returnValue(of(null));
    await TestBed.configureTestingModule({
      imports:[FormsModule],declarations:[AccesosComponent],
      providers:[{provide:HttpClient,useValue:{post}},{provide:AuthService,useValue:{headers:{}}}]
    }).compileComponents();
    const f=TestBed.createComponent(AccesosComponent);
    const c=f.componentInstance;
    c.accesos=accesos;
    c.abierto=true;
    c.editar(accesos[1]);
    f.detectChanges();
    expect(f.nativeElement.querySelector('input[type=password]').value).toBe('');
    c.clave='solo-test';
    c.guardar();
    expect(c.clave).toBe('');
    expect(post.calls.argsFor(0)[0]).toMatch(/\/accesos\/2$/);
    expect(post.calls.argsFor(0)[1]).toEqual({activa:true,version:1,clave:'solo-test'});
    c.editar(null);
    c.rut='11111111-1';
    c.clave='solo-test';
    c.guardar();
    expect(post.calls.argsFor(1)[1]).toEqual({rut:'11111111-1',clave:'solo-test'});
    c.alternar(accesos[0]);
    expect(post.calls.argsFor(2)[1].activa).toBeFalse();
    expect(post.calls.argsFor(2)[1].clave).toBeUndefined();
  });
});
