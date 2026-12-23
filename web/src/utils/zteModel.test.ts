import { describe, expect, it } from 'vitest';
import { zteModelLabel } from './zteModel';

describe('zteModelLabel', () => {
  it('fica com o que diferencia um modelo do outro', () => {
    const labels = [
      'ONU GPON WIFI 6 ZTE F6600P AX3000 4 ANTENAS V9.0 P0625',
      'ONU GPON WIFI 6 ZTE F6600P AX3000 4 ANTENAS V9.0',
      'ONU GPON WIFI ZTE F670L AC1200 2 ANTENAS V9.0 - RE947',
      'ONU GPON WIFI ZTE F670L AC1200 2 ANTENAS V1.1 - RE907',
      'ONU GPON WIFI ZTE F680 AC2000 6 ANTENAS V6.0 - RE913',
      'ONU GPON WIFI 6 ZTE F6600 AX1800 4 ANTENAS V1.0 - RE963',
      'ONU GPON WIFI ZTE F670L AC1200 2 ANTENAS V9.0 - RE3023',
    ].map(zteModelLabel);
    expect(labels).toEqual([
      'F6600P V9.0 P0625', 'F6600P V9.0', 'F670L V9.0 RE947', 'F670L V1.1 RE907', 'F680 V6.0 RE913', 'F6600 V1.0 RE963', 'F670L V9.0 RE3023',
    ]);
  });

  it('nome fora do formato aparece inteiro', () => {
    expect(zteModelLabel('ONU ZTE NOVA')).toBe('ONU ZTE NOVA');
    expect(zteModelLabel('ROTEADOR X')).toBe('ROTEADOR X');
  });
});
