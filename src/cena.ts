import * as Phaser from 'phaser';
import { a as palavraDe, b as respostas, c as numeroDe } from './z.js';
import dicionario from './dic.txt?raw';
import { TAM, TENTATIVAS, Marca, avaliar, semAcento } from './regras';
import { Estado, apagar, carregar, chaveDoDia, salvar } from './estado';

const COR = {
  papel: 0xf3ecdc,
  quadriculado: 0xd9cfb8,
  casa: 0xfffdf6,
  tinta: 0x1d1b18,
  ativa: 0xfff1b8,
  cursor: 0xffd84d,
  certa: 0x2f7045,
  presente: 0xe3ad2b,
  ausente: 0x56504a,
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const SERIFA = 'Georgia, "Times New Roman", serif';
const SANS = '"Helvetica Neue", Arial, sans-serif';
const TECLADO = ['QWERTYUIOP', 'ASDFGHJKL', '>ZXCVBNM<'];

// palpite sem acento -> grafia acentuada, para validar e exibir na grade
const grafia = new Map<string, string>(dicionario.trim().match(/.{6}/g)!.map((p) => [semAcento(p), p]));
for (const p of respostas()) grafia.set(semAcento(p), p);

interface Area { x: number; y: number; w: number; h: number }

export class Cena extends Phaser.Scene {
  private hoje = new Date();
  private estado!: Estado;
  private resposta = '';
  private rascunho: string[] = Array(TAM).fill('');
  private cursor = 0;
  private mensagem = '';
  private ajuda = false;
  private confirmarApagar = false;
  private revelar = -1;
  private ocupado = false;
  private linhaAtiva: Phaser.GameObjects.Container[] = [];
  private relogio?: Phaser.GameObjects.Text;
  private u = 1; // pixels de tela por pixel CSS

  constructor() {
    super('lexico');
  }

  create(): void {
    this.novoDia();
    if (this.estado.palpites.length === 0) this.ajuda = true;
    this.scale.on('resize', () => this.desenhar());
    const tecla = (e: KeyboardEvent) => this.teclaFisica(e);
    window.addEventListener('keydown', tecla);
    this.time.addEvent({ delay: 1000, loop: true, callback: () => this.tique() });
    this.desenhar();
  }

  private novoDia(): void {
    this.hoje = new Date();
    this.estado = carregar(chaveDoDia(this.hoje));
    this.resposta = palavraDe(this.hoje);
    this.limparRascunho();
    this.mensagem = '';
    this.confirmarApagar = false;
  }

  private limparRascunho(): void {
    this.rascunho = Array(TAM).fill('');
    this.cursor = 0;
  }

  private get venceu(): boolean {
    return this.estado.palpites.includes(semAcento(this.resposta));
  }

  private get acabou(): boolean {
    return this.venceu || this.estado.palpites.length >= TENTATIVAS;
  }

  // ---------- entrada ----------

  private teclaFisica(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (k === 'Enter') this.acionar('>');
    else if (k === 'Backspace') this.acionar('<');
    else if (k === 'ArrowLeft') this.mover(-1);
    else if (k === 'ArrowRight' || k === ' ') this.mover(1);
    else if (k === 'Escape' && this.ajuda) this.alternarAjuda();
    else {
      const l = semAcento(k).toUpperCase();
      if (!/^[A-Z]$/.test(l)) return;
      this.acionar(l);
    }
    e.preventDefault();
  }

  private mover(d: number): void {
    if (this.acabou || this.ocupado) return;
    this.cursor = Phaser.Math.Clamp(this.cursor + d, 0, TAM - 1);
    this.desenhar();
  }

  private acionar(t: string): void {
    if (this.acabou || this.ocupado || this.ajuda) return;
    this.mensagem = '';
    if (t === '>') return this.enviar();
    if (t === '<') {
      if (!this.rascunho[this.cursor] && this.cursor > 0) this.cursor--;
      this.rascunho[this.cursor] = '';
    } else {
      this.rascunho[this.cursor] = t.toLowerCase();
      // avança para a próxima casa vazia
      let prox = this.cursor + 1;
      while (prox < TAM && this.rascunho[prox]) prox++;
      this.cursor = Math.min(prox, TAM - 1);
    }
    this.desenhar();
  }

  private enviar(): void {
    const palpite = this.rascunho.join('');
    if (palpite.length < TAM) return this.recusar('Preencha as 6 casas');
    if (!grafia.has(palpite)) return this.recusar('Palavra não encontrada');

    this.estado.palpites.push(palpite);
    salvar(this.estado);
    this.limparRascunho();
    this.revelar = this.estado.palpites.length - 1;
    this.ocupado = true;
    this.desenhar();
    this.time.delayedCall(TAM * 130 + 320, () => {
      this.ocupado = false;
      if (this.venceu) this.anunciar(`Acertou: ${this.resposta.toUpperCase()}`);
      else if (this.acabou) this.anunciar(`A palavra era ${this.resposta.toUpperCase()}`);
      else {
        const m = avaliar(palpite, semAcento(this.resposta));
        this.anunciar(palpite.toUpperCase().split('').map((l, i) => `${l} ${m[i]}`).join(', '), false);
      }
      this.desenhar();
    });
  }

  private anunciar(texto: string, mostrar = true): void {
    if (mostrar) this.mensagem = texto;
    document.getElementById('aviso')!.textContent = texto;
  }

  private recusar(texto: string): void {
    this.anunciar(texto);
    this.desenhar();
    this.tweens.add({ targets: this.linhaAtiva, x: `+=${6 * this.u}`, duration: 50, yoyo: true, repeat: 3 });
  }

  private alternarAjuda(): void {
    this.ajuda = !this.ajuda;
    this.desenhar();
  }

  private pedirApagar(): void {
    if (!this.confirmarApagar) {
      this.confirmarApagar = true;
    } else {
      apagar();
      this.novoDia();
    }
    this.desenhar();
  }

  private tique(): void {
    if (chaveDoDia(new Date()) !== this.estado.dia) {
      this.novoDia();
      this.desenhar();
    } else if (this.relogio?.active) {
      this.relogio.setText(this.faltam());
    }
  }

  private faltam(): string {
    const agora = new Date();
    const meiaNoite = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + 1);
    const s = Math.max(0, Math.floor((meiaNoite.getTime() - agora.getTime()) / 1000));
    const p = (n: number) => String(n).padStart(2, '0');
    return `Próxima palavra em ${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
  }

  // ---------- desenho ----------

  private texto(x: number, y: number, t: string, tam: number, cor = COR.tinta, fonte = SANS, estilo = 'normal') {
    return this.add
      .text(x, y, t, { fontFamily: fonte, fontSize: `${Math.round(tam)}px`, color: hex(cor), fontStyle: estilo, align: 'center' })
      .setOrigin(0.5);
  }

  private botao(x: number, y: number, w: number, h: number, aoTocar: () => void) {
    this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerdown', aoTocar);
  }

  private desenhar(): void {
    this.tweens.killAll();
    this.children.removeAll(true);
    this.relogio = undefined;
    const W = this.scale.width;
    const H = this.scale.height;
    const u = (this.u = window.devicePixelRatio || 1);

    this.fundo(W, H);

    // telefone deitado: grade à esquerda, teclado à direita
    const deitado = W / H > 1.35 && H / u < 600;
    const largura = deitado ? W : Math.min(W, 620 * u);
    const x0 = (W - largura) / 2;
    const m = 8 * u;
    const topo = Math.min(Math.max(H * 0.085, 40 * u), 66 * u);
    this.cabecalho({ x: x0 + m, y: 0, w: largura - 2 * m, h: topo });

    let grade: Area;
    let baixo: Area;
    if (deitado) {
      const col = W * 0.42;
      grade = { x: m, y: topo, w: col - m, h: H - topo - m };
      baixo = { x: col + m, y: topo, w: W - col - 2 * m, h: H - topo - m };
    } else {
      const hTeclado = Phaser.Math.Clamp(H * 0.27, 130 * u, 220 * u);
      grade = { x: x0 + m, y: topo, w: largura - 2 * m, h: H - topo - hTeclado - 2 * m };
      baixo = { x: x0 + m, y: H - hTeclado - m, w: largura - 2 * m, h: hTeclado };
    }

    this.grade(grade);
    if (this.acabou && !this.ocupado) this.resultado(baixo);
    else this.teclado(baixo);
    if (this.ajuda) this.painelAjuda(W, H);
    this.revelar = -1;
  }

  private fundo(W: number, H: number): void {
    const g = this.add.graphics();
    g.lineStyle(this.u, COR.quadriculado, 0.45);
    const p = 28 * this.u;
    for (let x = (W / 2) % p; x < W; x += p) g.lineBetween(x, 0, x, H);
    for (let y = p; y < H; y += p) g.lineBetween(0, y, W, y);
  }

  private cabecalho(r: Area): void {
    const u = this.u;
    const lado = Math.min(r.h * 0.68, r.w / 11);
    const cx = r.x + r.w / 2;
    const y = r.y + (r.h - lado) / 2;
    const g = this.add.graphics();
    // título em casas de cruzadinha, ladeado por casas pretas
    const ini = cx - lado * 3;
    [...'LÉXICO'].forEach((l, i) => {
      const x = ini + i * lado;
      g.fillStyle(COR.casa).fillRect(x, y, lado, lado);
      g.lineStyle(1.5 * u, COR.tinta).strokeRect(x, y, lado, lado);
      this.texto(x + lado / 2, y + lado * 0.54, l, lado * 0.62, COR.tinta, SERIFA, 'bold');
    });
    g.fillStyle(COR.tinta).fillRect(ini - lado, y, lado, lado).fillRect(ini + 6 * lado, y, lado, lado);

    const t = Math.min(34 * u, lado);
    const bx = r.x + r.w - t;
    g.fillStyle(COR.casa).fillCircle(bx + t / 2, y + lado / 2, t / 2);
    g.lineStyle(1.5 * u, COR.tinta).strokeCircle(bx + t / 2, y + lado / 2, t / 2);
    this.texto(bx + t / 2, y + lado / 2, '?', t * 0.6, COR.tinta, SERIFA, 'bold');
    this.botao(bx - 4 * u, y - 4 * u, t + 8 * u, lado + 8 * u, () => this.alternarAjuda());
  }

  private grade(r: Area): void {
    const u = this.u;
    const hDica = Math.min(r.h * 0.12, 34 * u);
    const hMsg = Math.min(r.h * 0.1, 30 * u);
    const c = Math.floor(Math.min(r.w / (TAM + 0.3), (r.h - hDica - hMsg) / TENTATIVAS, 92 * u));
    const x0 = Math.round(r.x + (r.w - c * TAM) / 2);
    const y0 = Math.round(r.y + hDica + (r.h - hDica - hMsg - c * TENTATIVAS) / 2);

    const dica = this.texto(r.x + r.w / 2, y0 - hDica / 2, `Nº ${numeroDe(this.hoje)} · Horizontal: a palavra de hoje (6)`,
      Math.min(hDica * 0.48, 15 * u), COR.tinta, SERIFA, 'italic');
    if (dica.width > r.w) dica.setScale(r.w / dica.width);

    const n = this.estado.palpites.length;
    const resp = semAcento(this.resposta);
    this.linhaAtiva = [];

    for (let lin = 0; lin < TENTATIVAS; lin++) {
      const palpite = this.estado.palpites[lin];
      const marcas = palpite ? avaliar(palpite, resp) : undefined;
      const exibida = palpite ? grafia.get(palpite) ?? palpite : '';
      const ativa = lin === n && !this.acabou;
      for (let col = 0; col < TAM; col++) {
        const x = x0 + col * c;
        const y = y0 + lin * c;
        const vazio = ativa ? (col === this.cursor ? COR.cursor : COR.ativa) : COR.casa;
        const letra = palpite ? exibida[col] : ativa ? this.rascunho[col] : '';
        const casa = this.casa(x, y, c, letra, marcas?.[col], vazio, col === 0 ? lin + 1 : 0);
        if (ativa) {
          this.linhaAtiva.push(casa);
          this.botao(x, y, c, c, () => {
            if (this.ocupado) return;
            this.cursor = col;
            this.desenhar();
          });
        }
        if (lin === this.revelar) {
          const depois = this.casa(x, y, c, letra, marcas![col], vazio, col === 0 ? lin + 1 : 0).setVisible(false);
          casa.destroy();
          const antes = this.casa(x, y, c, letra, undefined, COR.casa, col === 0 ? lin + 1 : 0);
          this.tweens.add({
            targets: antes, scaleY: 0, duration: 140, delay: col * 130,
            onComplete: () => {
              antes.destroy();
              depois.setVisible(true).setScale(1, 0);
              this.tweens.add({ targets: depois, scaleY: 1, duration: 140 });
            },
          });
        }
      }
    }
    this.add.graphics().lineStyle(3 * u, COR.tinta).strokeRect(x0, y0, c * TAM, c * TENTATIVAS);

    const msg = this.texto(r.x + r.w / 2, y0 + c * TENTATIVAS + hMsg / 2 + 2 * u, this.mensagem,
      Math.min(hMsg * 0.55, 17 * u), COR.tinta, SERIFA, 'bold');
    if (msg.width > r.w) msg.setScale(r.w / msg.width);
  }

  /** Uma casa da grade, centrada num container para permitir animação. */
  private casa(x: number, y: number, c: number, letra: string, marca: Marca | undefined, fundo: number, numero: number) {
    const u = this.u;
    const h = c / 2;
    const g = this.add.graphics();
    g.fillStyle(marca ? COR[marca] : fundo).fillRect(-h, -h, c, c);
    if (marca === 'ausente') {
      // hachura diagonal, como casa anulada
      g.lineStyle(u, 0xffffff, 0.14);
      for (let d = c / 5; d < 2 * c; d += c / 5) {
        const a = Math.min(d, c);
        const b = d - a;
        g.lineBetween(-h + a, -h + b, -h + b, -h + a);
      }
    }
    // letra presente fora do lugar ganha um círculo (não depende só da cor)
    if (marca === 'presente') g.lineStyle(2 * u, COR.tinta, 0.75).strokeCircle(0, 0, c * 0.4);
    g.lineStyle(u, COR.tinta).strokeRect(-h, -h, c, c);
    const clara = marca === 'certa' || marca === 'ausente';
    const filhos: Phaser.GameObjects.GameObject[] = [g];
    if (letra) filhos.push(this.texto(0, c * 0.04, letra.toUpperCase(), c * 0.54, clara ? 0xffffff : COR.tinta, SERIFA, 'bold'));
    if (numero) {
      filhos.push(this.texto(-h + c * 0.06, -h + c * 0.04, String(numero), Math.max(c * 0.18, 8 * u), clara ? 0xffffff : COR.tinta).setOrigin(0));
    }
    return this.add.container(x + h, y + h, filhos);
  }

  private estadoDasLetras(): Map<string, Marca> {
    const peso: Record<Marca, number> = { ausente: 1, presente: 2, certa: 3 };
    const mapa = new Map<string, Marca>();
    const visiveis = this.ocupado ? this.estado.palpites.slice(0, -1) : this.estado.palpites;
    for (const p of visiveis) {
      avaliar(p, semAcento(this.resposta)).forEach((m, i) => {
        const atual = mapa.get(p[i]);
        if (!atual || peso[m] > peso[atual]) mapa.set(p[i], m);
      });
    }
    return mapa;
  }

  private teclado(r: Area): void {
    const u = this.u;
    const vao = 4 * u;
    const alt = Math.min((r.h - 2 * vao) / 3, 66 * u);
    const larg = (r.w - 9 * vao) / 10;
    const marcas = this.estadoDasLetras();
    const g = this.add.graphics();
    const y0 = r.y + (r.h - 3 * alt - 2 * vao) / 2;

    TECLADO.forEach((fileira, f) => {
      const largs = [...fileira].map((t) => (t === '>' || t === '<' ? larg * 1.5 + vao / 2 : larg));
      let x = r.x + (r.w - largs.reduce((s, v) => s + v, 0) - vao * (largs.length - 1)) / 2;
      const y = y0 + f * (alt + vao);
      [...fileira].forEach((t, i) => {
        const w = largs[i];
        const marca = marcas.get(t.toLowerCase());
        g.fillStyle(marca ? COR[marca] : COR.casa).fillRect(x, y, w, alt);
        g.lineStyle(1.5 * u, COR.tinta).strokeRect(x, y, w, alt);
        if (marca === 'presente') g.strokeCircle(x + w / 2, y + alt / 2, Math.min(w, alt) * 0.4);
        const rotulo = t === '>' ? 'ENTER' : t === '<' ? '⌫' : t;
        const clara = marca === 'certa' || marca === 'ausente';
        const tam = t === '>' ? Math.min(w * 0.23, alt * 0.34) : Math.min(w * 0.62, alt * 0.45);
        this.texto(x + w / 2, y + alt / 2, rotulo, tam, clara ? 0xffffff : COR.tinta, SANS, 'bold');
        this.botao(x - vao / 2, y - vao / 2, w + vao, alt + vao, () => this.acionar(t));
        x += w + vao;
      });
    });
  }

  private resultado(r: Area): void {
    const u = this.u;
    const w = Math.min(r.w, 420 * u);
    const h = Math.min(r.h, 190 * u);
    const x = r.x + (r.w - w) / 2;
    const y = r.y + (r.h - h) / 2;
    const cx = x + w / 2;
    const g = this.add.graphics();
    g.fillStyle(COR.casa).fillRect(x, y, w, h);
    g.lineStyle(2 * u, COR.tinta).strokeRect(x, y, w, h);

    const n = this.estado.palpites.length;
    const titulo = this.venceu ? `Resolvido em ${n} de ${TENTATIVAS}!` : `Era ${this.resposta.toUpperCase()}`;
    this.texto(cx, y + h * 0.19, titulo, Math.min(h * 0.14, w * 0.07), COR.tinta, SERIFA, 'bold');
    this.relogio = this.texto(cx, y + h * 0.43, this.faltam(), Math.min(h * 0.095, w * 0.045));

    const bw = w * 0.82;
    const bh = Math.max(h * 0.27, Math.min(40 * u, h * 0.34));
    const by = y + h * 0.6;
    g.fillStyle(this.confirmarApagar ? COR.presente : COR.tinta).fillRect(cx - bw / 2, by, bw, bh);
    this.texto(cx, by + bh / 2, this.confirmarApagar ? 'Toque de novo para confirmar' : 'Apagar e jogar de novo',
      Math.min(bh * 0.36, bw * 0.058), this.confirmarApagar ? COR.tinta : 0xffffff, SANS, 'bold');
    this.botao(cx - bw / 2, by, bw, bh, () => this.pedirApagar());
  }

  private painelAjuda(W: number, H: number): void {
    const u = this.u;
    const fechar = () => this.alternarAjuda();
    this.add.rectangle(0, 0, W, H, COR.tinta, 0.6).setOrigin(0).setInteractive().on('pointerdown', fechar);
    const w = Math.min(W - 24 * u, 380 * u);
    const h = Math.min(H - 24 * u, 340 * u);
    const x = (W - w) / 2;
    const y = (H - h) / 2;
    const g = this.add.graphics();
    g.fillStyle(COR.papel).fillRect(x, y, w, h);
    g.lineStyle(3 * u, COR.tinta).strokeRect(x, y, w, h);
    const k = h / 340; // escala do painel
    const t = Math.min(k, w / 380);
    this.texto(W / 2, y + 34 * k, 'Como jogar', 22 * t, COR.tinta, SERIFA, 'bold');
    this.texto(W / 2, y + 80 * k, 'Descubra a palavra de 6 letras do dia\nem 6 tentativas. Acentos são automáticos.', 14 * t);
    const ex: [string, Marca, string][] = [
      ['A', 'certa', 'letra no lugar certo'],
      ['B', 'presente', 'existe, em outro lugar'],
      ['C', 'ausente', 'não está na palavra'],
    ];
    const c = 42 * t;
    ex.forEach(([l, m, desc], i) => {
      const cy = y + (138 + i * 52) * k;
      this.casa(x + 28 * t, cy - c / 2, c, l, m, COR.casa, 0);
      this.texto(x + 28 * t + c + 14 * t, cy, desc, 15 * t).setOrigin(0, 0.5);
    });
    this.texto(W / 2, y + h - 30 * k, 'Toque para começar', 14 * t, COR.tinta, SERIFA, 'italic');
    this.add.zone(x, y, w, h).setOrigin(0).setInteractive({ useHandCursor: true }).on('pointerdown', fechar);
  }
}
