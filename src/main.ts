import * as Phaser from 'phaser';
import { Cena } from './cena';

const alvo = document.getElementById('jogo')!;
const medidas = () => {
  const dpr = window.devicePixelRatio || 1;
  return { w: Math.round(alvo.clientWidth * dpr), h: Math.round(alvo.clientHeight * dpr), zoom: 1 / dpr };
};

const ini = medidas();
const jogo = new Phaser.Game({
  type: Phaser.AUTO,
  parent: alvo,
  backgroundColor: '#f3ecdc',
  banner: false,
  audio: { noAudio: true },
  input: { keyboard: false },
  scale: { mode: Phaser.Scale.NONE, width: ini.w, height: ini.h, zoom: ini.zoom },
  scene: Cena,
});

new ResizeObserver(() => {
  const { w, h, zoom } = medidas();
  if (!w || !h) return;
  jogo.scale.setZoom(zoom);
  jogo.scale.resize(w, h);
}).observe(alvo);
