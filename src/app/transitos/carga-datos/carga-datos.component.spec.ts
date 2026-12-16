import { TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { Papa } from 'ngx-papaparse';
import { of, throwError } from 'rxjs';
import { ConectorService } from 'src/app/services/conector.service';
import { FormatosService } from 'src/app/services/formatos.service';
import { CargaDatosComponent } from './carga-datos.component';

describe('Carga de varios archivos', () => {
  const csv = 'FechaHora;PuntoCobro;Patente;a;b;c;Importe;d;NombreCorto\n10-12-2026 12:00;P3;TEST01;;;;100;;CN';
  let post: jasmine.Spy;
  let componente: CargaDatosComponent;

  beforeEach(() => {
    post = jasmine.createSpy('guardarDato');
    const api = { empresaId: 1, guardarDato: post } as unknown as ConectorService;
    componente = new CargaDatosComponent(new Papa(), api, new FormatosService());
  });

  it('espera confirmación, verifica juntos dos archivos y conserva la última fila sin salto final', async () => {
    const archivos = [new File([csv], 'primero.csv'), new File([csv], 'segundo.csv')];
    await componente.agregar(archivos);
    expect(post).not.toHaveBeenCalled();
    expect(componente.archivos.map(a => a.detectada)).toEqual(['Costanera Norte', 'Costanera Norte']);
    post.and.returnValue(of({ posiciones: [0], duplicados: 1 }));
    await componente.verificar();
    expect(post.calls.count()).toBe(1);
    const [ruta, claves] = post.calls.mostRecent().args;
    expect(ruta).toBe('/post/verificarTransitos/ambos');
    expect(claves.length).toBe(2);
    expect(componente.totalNuevos).toBe(1);
    expect(componente.archivos[1].repetidos).toBe(1);
    componente.quitar(componente.archivos[0]);
    expect(componente.verificado).toBeFalse();
    expect(componente.puedeVerificar).toBeTrue();
  });

  it('al reintentar conserva el archivo ya guardado', async () => {
    await componente.agregar([new File([csv], 'a.csv'), new File([csv.replace('TEST01', 'TEST02')], 'b.csv')]);
    post.and.returnValue(of({ posiciones: [0, 1], duplicados: 0 }));
    await componente.verificar();
    post.and.returnValues(of({ insertados: 1, duplicados: 0 }), throwError(() => new Error('red')));
    await componente.guardar();
    expect(componente.archivos[0].guardados).toBe(1);
    expect(componente.archivos[1].guardados).toBeNull();
    post.and.returnValue(of({ insertados: 1, duplicados: 0 }));
    await componente.guardar();
    expect(post.calls.count()).toBe(4);
    expect(componente.totalNuevos).toBe(0);
  });

  it('combina una selección manual y otra automática en la misma verificación', async () => {
    const sur = componente.cargaManual.find(a => a.nombre === 'Vespucio Sur')!;
    const facturados = sur.opciones.find(o => o.tipo === 'facturados')!;
    const ambiguo = csv.replace(';;CN', ';;OTRO');
    await componente.agregar([new File([ambiguo], 'manual.csv')], facturados);
    await componente.agregar([new File([csv], 'automatico.csv')]);
    expect(componente.archivos[0].seleccion).toBe(facturados);
    expect(componente.archivos[1].detectada).toBe('Costanera Norte');
    post.and.returnValue(of({ posiciones: [0, 1], duplicados: 0 }));
    await componente.verificar();
    expect(componente.totalNuevos).toBe(2);
  });

  it('rechaza un CSV cargado desde una autopista que requiere Excel', async () => {
    const excel = componente.cargaManual.find(a => a.nombre === 'Ruta Sur')!;
    await componente.agregar([new File([csv], 'incorrecto.csv')], excel.opciones[0]);
    expect(componente.archivos[0].error).toContain('Ruta Sur');
    expect(componente.puedeVerificar).toBeFalse();
  });

  it('añade archivos desde el panel y mantiene el lote visible al plegarlo', async () => {
    await TestBed.configureTestingModule({
      imports: [FormsModule],
      declarations: [CargaDatosComponent],
      providers: [Papa, FormatosService, { provide: ConectorService, useValue: { empresaId: 1 } }]
    }).compileComponents();
    const fixture = TestBed.createComponent(CargaDatosComponent);
    fixture.detectChanges();
    const vista: HTMLElement = fixture.nativeElement;
    const grupo = Array.from(vista.querySelectorAll('.grupo-autopista')).find(g => g.querySelector('h2')?.textContent === 'Costanera Norte')!;
    const entrada = grupo.querySelector('input')!;
    const adjuntar = grupo.querySelector('button')!;
    expect(adjuntar.getClientRects().length).toBeGreaterThan(0);
    const abrirSelector = spyOn(entrada, 'click');
    adjuntar.click();
    expect(abrirSelector).toHaveBeenCalledTimes(1);
    const datos = new DataTransfer();
    datos.items.add(new File([csv], 'costanera.csv'));
    entrada.files = datos.files;
    const carga = spyOn(fixture.componentInstance, 'desdeInput').and.callThrough();
    entrada.dispatchEvent(new Event('change'));
    await carga.calls.mostRecent().returnValue;
    vista.querySelector<HTMLButtonElement>('.control-panel')!.click();
    fixture.detectChanges();
    expect(vista.querySelector<HTMLElement>('#autopistas-manuales')!.hidden).toBeTrue();
    expect(vista.querySelector('.archivo strong')?.textContent).toBe('costanera.csv');
    expect(fixture.componentInstance.archivos[0].seleccion?.formato).toBe('CNORTEF');
  });

  it('muestra un error por archivo y permite quitar el que no se puede leer', async () => {
    await componente.agregar([new File([''], 'otro.pdf'), new File([csv], 'correcto.csv')]);
    expect(componente.archivos[0].error).toContain('CSV');
    expect(componente.puedeVerificar).toBeFalse();
    componente.quitar(componente.archivos[0]);
    expect(componente.puedeVerificar).toBeTrue();
  });
});
