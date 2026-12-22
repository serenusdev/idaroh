import { describe, expect, it } from 'vitest';
import { getRouteTitle, getWorkspaceTitle, ROUTE_TITLES } from '@/components/layout/route-titles';

const user = (role: 'santri' | 'koordinator' | 'pengurus' | 'yayasan' | 'wali_santri', roles = [role]) => ({
  role,
  roles,
});

describe('route title registry', () => {
  it('uses the longest matching prefix', () => {
    expect(getRouteTitle('/admin/live-telemetry/details')).toBe('Telemetry Langsung');
    expect(getRouteTitle('/admin/users/123')).toBe('Manajemen Pengguna');
  });

  it('covers the rebranded routes', () => {
    expect(getRouteTitle('/mutabaah')).toBe("Mutaba'ah & Halaqah");
    expect(getRouteTitle('/tasrih')).toBe('E-Tasrih');
    expect(getRouteTitle('/pelanggaran')).toBe('Pelanggaran & Pembinaan');
    expect(getRouteTitle('/sarpras')).toBe('Sarpras & Inventaris');
    expect(getRouteTitle('/kesehatan')).toBe('Kesehatan Santri');
    expect(getRouteTitle('/aspirasi')).toBe('Aspirasi Anonim');
    expect(getRouteTitle('/aspirasi/review')).toBe('Tinjauan Aspirasi');
    expect(getRouteTitle('/keuangan')).toBe('Keuangan Santri');
    expect(getRouteTitle('/wali')).toBe('Portal Wali Santri');
    expect(getRouteTitle('/admin/live-telemetry')).toBe('Telemetry Langsung');
  });

  it('uses IDAROH as the fallback', () => {
    expect(getRouteTitle('/rute-tidak-dikenal')).toBe('IDAROH');
  });

  it('does not keep title mappings for removed route prefixes', () => {
    for (const path of ['/admin/roles', '/admin/settings', '/reports', '/attendance', '/schedules', '/tasks', '/announcements', '/profile']) {
      expect(ROUTE_TITLES[path]).toBeUndefined();
    }
  });

  it('resolves the home workspace from the full multi-role identity', () => {
    expect(getWorkspaceTitle('/', user('santri'))).toBe('Beranda Santri');
    expect(getWorkspaceTitle('/', user('pengurus', ['santri', 'pengurus']))).toBe('Pusat Kendali Pengurus');
    expect(getWorkspaceTitle('/', user('santri', ['santri', 'koordinator']))).toBe('Workspace Koordinator');
    expect(getWorkspaceTitle('/', user('santri', ['santri', 'yayasan']))).toBe('Beranda Yayasan');
    expect(getWorkspaceTitle('/', user('wali_santri'))).toBe('Portal Wali Santri');
  });
});
