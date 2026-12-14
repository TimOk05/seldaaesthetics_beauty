import { setupWater } from './water.js';

const menu = document.querySelector('.menu-toggle');
const nav = document.querySelector('#nav');
const narrow = matchMedia('(max-width: 700px)');

function setMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  nav.hidden = narrow.matches && !open;
}

menu.hidden = false;
setMenu(false);
narrow.addEventListener('change', () => setMenu(false));
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') === 'false'));

document.querySelector('.nav-wrap').addEventListener('click', event => {
  const anchor = event.target.closest('a');
  if (!anchor || menu.getAttribute('aria-expanded') !== 'true') return;
  const target = document.getElementById(anchor.hash.slice(1));
  if (target) {
    target.focus({ preventScroll: true });
    setMenu(false);
  }
});

document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || menu.getAttribute('aria-expanded') !== 'true') return;
  setMenu(false);
  menu.focus();
});

setupWater(document.querySelector('.water-study'));
