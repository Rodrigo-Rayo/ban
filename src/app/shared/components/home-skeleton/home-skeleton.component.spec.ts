import { TestBed } from '@angular/core/testing';
import { HomeSkeletonComponent } from './home-skeleton.component';

describe('HomeSkeletonComponent', () => {
  it('announces loading once and hides the placeholder shapes from assistive tech', () => {
    const fixture = TestBed.createComponent(HomeSkeletonComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    const status = el.querySelector('[role="status"]');
    expect(status?.getAttribute('aria-busy')).toBe('true');
    expect(status?.textContent).toContain('Cargando la portada');
    expect(el.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('mirrors the home top: page padding, four quick-access tiles and three "Se busca" rows', () => {
    const fixture = TestBed.createComponent(HomeSkeletonComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.min-h-screen.pt-16')).not.toBeNull();
    expect(el.querySelectorAll('.grid-cols-4 > span').length).toBe(4);
    expect(el.querySelectorAll('.min-h-\\[64px\\]').length).toBe(3);
  });

  it('pulses only when motion is allowed', () => {
    const fixture = TestBed.createComponent(HomeSkeletonComponent);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.animate-pulse')).toBeNull();
    expect(el.querySelector('.motion-safe\\:animate-pulse')).not.toBeNull();
  });
});
