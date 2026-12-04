import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { SeoService } from './seo.service';

describe('SeoService unread title', () => {
  let seo: SeoService;
  let title: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    seo = TestBed.inject(SeoService);
    title = TestBed.inject(Title);
    seo.set({ title: 'Mensajes' });
  });

  it('prefixes the page title with the unread count', () => {
    seo.setUnreadCount(3);
    expect(title.getTitle()).toBe('(3) Mensajes · BandYou');
  });

  it('keeps the prefix when the page title changes', () => {
    seo.setUnreadCount(2);
    seo.set({ title: 'Buscar' });
    expect(title.getTitle()).toBe('(2) Buscar · BandYou');
  });

  it('removes the prefix when everything is read', () => {
    seo.setUnreadCount(5);
    seo.setUnreadCount(0);
    expect(title.getTitle()).toBe('Mensajes · BandYou');
  });

  it('caps the prefix at 99+', () => {
    seo.setUnreadCount(150);
    expect(title.getTitle()).toBe('(99+) Mensajes · BandYou');
  });
});

describe('SeoService page titles Google reads', () => {
  let seo: SeoService;
  let title: Title;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    seo = TestBed.inject(SeoService);
    title = TestBed.inject(Title);
  });

  it('event title carries date, venue and city like the crawler page', () => {
    seo.setEvent('INTERLUDIO tributo a Robe', '2027-04-03', 'Madrid', undefined, undefined, 'Ambigú Teatro Montalvo');
    expect(title.getTitle()).toBe('INTERLUDIO tributo a Robe: 3 abr 2027, Ambigú Teatro Montalvo, Madrid · BandYou');
  });

  it('event title without venue or date keeps what it has', () => {
    seo.setEvent('Bolo', '', 'Sevilla');
    expect(title.getTitle()).toBe('Bolo: Sevilla · BandYou');
  });

  it('band title can say its style', () => {
    seo.setProfile('Los Test', 'band', 'Madrid', undefined, undefined, undefined, 'Banda de rock');
    expect(title.getTitle()).toBe('Los Test · Banda de rock en Madrid · BandYou');
  });
});
