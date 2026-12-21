import { describe, expect, it, vi } from 'vitest';
import { cardapioFixoParaSemana, semanaModeloOutubroPara, semanaUsaBagLeiteCondensado, sobremesaSemFrutaAutomatica } from './cardapio-fixo-2026';
import { aplicarCardapioFixoSeVazio, datasDaSemana, idsSemanas, semanaVazia } from './estado';
import { listaDoDia, PESSOAS_PADRAO, proteinaDoPrato, validarSemana } from './motor';
import { resolverPreco } from './precos';

const comPessoas = (semana: NonNullable<ReturnType<typeof cardapioFixoParaSemana>>) =>
  semana.flatMap((d, i) => d ? [{ pessoas: PESSOAS_PADRAO[i], ...d }] : []);

describe('cardápio fixo out-dez/2026', () => {
  it('inicia em 05/10/2026 e repete o ciclo de outubro até dezembro', () => {
    const s41 = cardapioFixoParaSemana('2026-S41');
    const s44 = cardapioFixoParaSemana('2026-S44');
    const s45 = cardapioFixoParaSemana('2026-S45');
    const s49 = cardapioFixoParaSemana('2026-S49');
    const s52 = cardapioFixoParaSemana('2026-S52');

    expect(s41).not.toBeNull();
    expect(s45).toEqual(s41);
    expect(s49).toEqual(s41);
    expect(s52).toEqual(s44);
    expect(s41?.[0]?.principal).toBe('Carne de panela com batatas');
  });
  it('inicia o ciclo de 2027 em 28/12/2026 e mantém a semana completa até 03/01', () => {
    const s53 = cardapioFixoParaSemana('2026-S53')!;
    expect(s53).toHaveLength(7);
    expect(s53.every(Boolean)).toBe(true);
    expect(s53[0]?.guarnicao).toBe('Couve manteiga');
    expect(s53[1]?.guarnicao).toBe('Batata assada com ervas');
    expect(s53[4]?.principal).toBe('Cubos de frango no molho');
    expect(semanaUsaBagLeiteCondensado('2026-S53')).toBe(true);
    expect(cardapioFixoParaSemana('2027-S01')?.[0]?.guarnicao).toBe('Purê de batata');
    expect(cardapioFixoParaSemana('2027-S01')?.[1]?.guarnicao).toBe('Batata frita');
  });

  it('cobre todos os dias de 2027 sem lacunas e encerra em 31/12', () => {
    const ids = ['2026-S53', ...Array.from({ length: 52 }, (_, i) => '2027-S' + String(i + 1).padStart(2, '0'))];
    const dias = ids.flatMap((id) => {
      const semana = cardapioFixoParaSemana(id)!;
      return datasDaSemana(id).flatMap((data, i) => semana[i] ? [data.toISOString().slice(0, 10)] : []);
    });
    expect(dias).toHaveLength(369);
    expect(new Set(dias).size).toBe(369);
    expect(dias[0]).toBe('2026-12-28');
    expect(dias.at(-1)).toBe('2027-12-31');
    expect(dias.filter((d) => d.startsWith('2027-'))).toHaveLength(365);
    expect(cardapioFixoParaSemana('2028-S01')).toBeNull();
    expect(cardapioFixoParaSemana('2027-S53')).toBeNull();
    expect(cardapioFixoParaSemana('2027-S52')?.slice(5)).toEqual([null, null]);
    for (let i = 0; i < ids.length - 1; i++) {
      const ciclo = cardapioFixoParaSemana(ids[i % 4])!;
      expect(cardapioFixoParaSemana(ids[i])).toEqual(ciclo);
      expect(ciclo.every((d) => d?.guarnicaoFixa === 'Arroz e Feijão')).toBe(true);
    }
  });

  it('migra o fechamento automático legado sem alterar pessoas ou um cardápio manual', () => {
    const legado = semanaVazia();
    const antes = cardapioFixoParaSemana('2026-S41')!;
    const sobremesas = ['Fruta', 'Fruta', 'Pudim de baunilha', 'Gelatina colorida'];
    legado.dias = legado.dias.map((d, i) => i < 4
      ? { ...d, ...antes[i]!, sobremesa: sobremesas[i] }
      : d);
    legado.dias[0].pessoas = 77;
    const novo = aplicarCardapioFixoSeVazio('2026-S53', legado);
    expect(novo.dias[0].guarnicao).toBe('Couve manteiga');
    expect(novo.dias[0].pessoas).toBe(77);
    expect(novo.dias[6].principal).toBe('Frango ao barbecue');
    const manual = { ...legado, dias: legado.dias.map((d, i) => i === 0 ? { ...d, principal: 'Exceção operacional' } : d) };
    expect(aplicarCardapioFixoSeVazio('2026-S53', manual)).toEqual(manual);
    const aprovado = { ...legado, etapa: 'cozinha' as const };
    expect(aplicarCardapioFixoSeVazio('2026-S53', aprovado)).toEqual(aprovado);
  });

  it('não produz erros de rotação nas 12 semanas completas', () => {
    for (let semana = 41; semana <= 52; semana++) {
      const fixo = cardapioFixoParaSemana(`2026-S${semana}`);
      expect(fixo).not.toBeNull();
      const avisos = validarSemana(comPessoas(fixo!));
      expect(avisos.filter((a) => a.nivel === 'erro')).toEqual([]);
    }
  });

  it('varia a família de proteína para quem trabalha sempre no mesmo dia', () => {
    const ciclo = [41, 42, 43, 44].map((semana) =>
      cardapioFixoParaSemana(`2026-S${semana}`)!,
    );

    for (let dia = 0; dia < 7; dia++) {
      const familias = new Set(ciclo.map((semana) => proteinaDoPrato(semana[dia]!.principal)));
      expect(familias.size).toBeGreaterThanOrEqual(2);
    }
  });
  it('preenche documento salvo vazio sem sobrescrever semana já iniciada', () => {
    const vazio = semanaVazia();
    const preenchido = aplicarCardapioFixoSeVazio('2026-S41', vazio);
    expect(preenchido.dias[0].principal).toBe('Carne de panela com batatas');

    const iniciado = semanaVazia();
    iniciado.dias[0].principal = 'Exceção operacional';
    const preservado = aplicarCardapioFixoSeVazio('2026-S41', iniciado);
    expect(preservado.dias[0].principal).toBe('Exceção operacional');
    expect(preservado.dias[1].principal).toBe('');
  });

  it('preserva qualquer edição manual de cardápio, mesmo sem prato principal', () => {
    const casos = [
      ['guarnicao', 'Guarnição manual'],
      ['salada', 'Salada manual'],
      ['sobremesa', 'Sobremesa manual'],
      ['guarnicaoFixa', 'Arroz integral e Feijão'],
    ] as const;

    for (const [campo, valor] of casos) {
      const iniciado = semanaVazia();
      iniciado.dias[2][campo] = valor;
      const preservado = aplicarCardapioFixoSeVazio('2026-S41', iniciado);

      expect(preservado.dias[2][campo]).toBe(valor);
      expect(preservado.dias[0].principal).toBe('');
    }
  });

  it('gera lista de compras para todos os 28 dias do ciclo', () => {
    for (let semana = 41; semana <= 44; semana++) {
      const fixo = cardapioFixoParaSemana(`2026-S${semana}`)!;
      const dias = comPessoas(fixo);

      expect(dias).toHaveLength(7);
      for (const dia of dias) {
        const itens = listaDoDia(dia);
        expect(itens.length).toBeGreaterThan(0);
        expect(itens.every((i) => i.qtd > 0)).toBe(true);

        const familia = proteinaDoPrato(dia.principal);
        if (familia !== 'outros') {
          const linhasDaProteina = itens.filter((i) => proteinaDoPrato(i.item) === familia);
          expect(linhasDaProteina.length).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });

  it('mantém exatamente duas feijoadas no ciclo, fora de segunda, quarta e sábado', () => {
    const ciclo = [41, 42, 43, 44].map((semana) =>
      cardapioFixoParaSemana(`2026-S${semana}`)!,
    );

    const feijoadas = ciclo
      .flat()
      .filter((dia) => dia?.principal.toLowerCase().includes('feijoada'));
    expect(feijoadas).toHaveLength(2);
    expect(ciclo[1][3]?.principal).toBe('Feijoada com costelinha');
    expect(ciclo[2][6]?.principal).toBe('Feijoada com costelinha');

    for (const semana of ciclo) {
      for (const idx of [0, 2, 5]) {
        expect(semana[idx]?.principal.toLowerCase()).not.toContain('feijoada');
      }
    }
  });

  it('usa a média histórica de pessoas por dia e fecha 474 refeições/semana', () => {
    expect(PESSOAS_PADRAO).toEqual([65, 58, 65, 65, 64, 66, 91]);
    expect(PESSOAS_PADRAO.reduce((soma, pessoas) => soma + pessoas, 0)).toBe(474);
  });

  it('expõe no seletor todas as semanas até o fechamento de dezembro', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-10-01T12:00:00-03:00'));
    try {
      const semanas = idsSemanas();
      expect(semanas).toContain('2026-S41');
      expect(semanas).toContain('2026-S53');
      expect(semanas).toContain('2027-S52');
    } finally {
      vi.useRealTimers();
    }
  });

  it('mantém cotação real acima de qualquer referência histórica', () => {
    expect(resolverPreco('acem', { acem: 44.9 }, { acem: 20 })).toEqual({
      valor: 44.9,
      tipo: 'real',
    });
    const referencia = resolverPreco('acem', {}, {});
    expect(referencia.tipo).toBe('historico');
    expect(referencia.valor).toBeGreaterThan(0);
  });

  it('mantém cada sobremesa exatamente como especificada, sem acrescentar fruta', () => {
    const s41 = cardapioFixoParaSemana('2026-S41')!;
    expect(s41.map((d) => d?.sobremesa)).toEqual([
      'Arroz-doce',
      'Fruta',
      'Mousse de maracujá',
      'Gelatina cremosa',
      'Fruta',
      'Fruta',
      'Cocada cremosa',
    ]);

    for (let semana = 41; semana <= 52; semana++) {
      const fixo = cardapioFixoParaSemana(`2026-S${semana}`)!;
      expect(fixo.every((d) => !d?.sobremesa.match(/\+\s*fruta\s*$/i))).toBe(true);
    }

    const segunda = { pessoas: PESSOAS_PADRAO[0], ...s41[0]! };
    const terca = { pessoas: PESSOAS_PADRAO[1], ...s41[1]! };
    expect(listaDoDia(segunda).some((i) => i.item === 'Fruta da semana')).toBe(false);
    expect(listaDoDia(terca).some((i) => i.item === 'Fruta da semana')).toBe(true);
  });

  it('remove somente o sufixo legado + Fruta e preserva sobremesas corretas', () => {
    expect(sobremesaSemFrutaAutomatica('Pudim de baunilha + Fruta')).toBe('Pudim de baunilha');
    expect(sobremesaSemFrutaAutomatica('Gelatina colorida + fruta ')).toBe('Gelatina colorida');
    expect(sobremesaSemFrutaAutomatica('Fruta')).toBe('Fruta');
    expect(sobremesaSemFrutaAutomatica('Salada de frutas')).toBe('Salada de frutas');
  });

  it('usa as quatro semanas de outubro como modelo de quantidade nas semanas equivalentes', () => {
    expect(semanaModeloOutubroPara('2026-S45')).toBe('2026-S41');
    expect(semanaModeloOutubroPara('2026-S46')).toBe('2026-S42');
    expect(semanaModeloOutubroPara('2026-S49')).toBe('2026-S41');
    expect(semanaModeloOutubroPara('2026-S52')).toBe('2026-S44');
    expect(semanaModeloOutubroPara('2026-S53')).toBeNull();
  });

  it('concentra uma bag de até 5 L nas semanas 1 e 3 do ciclo de 2026', () => {
    const litrosDaSemana = (id: string) =>
      comPessoas(cardapioFixoParaSemana(id)!)
        .flatMap((d) => listaDoDia(d))
        .filter((i) => i.item === 'Leite condensado' && i.unid === 'lt')
        .reduce((s, i) => s + i.qtd, 0);

    for (const id of ['2026-S41', '2026-S43']) {
      const litros = litrosDaSemana(id);
      expect(litros).toBeGreaterThan(4.9);
      expect(litros).toBeLessThanOrEqual(5);
    }
    expect(litrosDaSemana('2026-S42')).toBe(0);
    expect(litrosDaSemana('2026-S44')).toBe(0);
    expect(litrosDaSemana('2026-S53')).toBeGreaterThan(0);
    expect(semanaUsaBagLeiteCondensado('2026-S41')).toBe(true);
    expect(semanaUsaBagLeiteCondensado('2026-S42')).toBe(false);
    expect(semanaUsaBagLeiteCondensado('2026-S53')).toBe(true);
  });
});
