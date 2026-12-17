'use strict';

const stage = document.querySelector('#stage');
const cover = document.querySelector('#cover');
const canvas = document.querySelector('#unity-canvas');
const guide = document.querySelector('#guide');
const origin = document.querySelector('#origin');
const aim = document.querySelector('#aim');
const status = document.querySelector('#status');
const progress = document.querySelector('#progress');
const send = document.querySelector('#send-wind');
const retry = document.querySelector('#retry');

const messages = {
  ready: '从花丛向风车划一下。',
  drag: '朝风车划，松手送风。',
  miss: '花瓣飞走了。再朝风车划一次。',
  hit: '风到了！',
  short: '再划长一点。',
  outside: '从带圆圈的花丛开始。'
};

let player;
let learned = false;
let failed = false;
let loadDeadline;

function positionMarker(marker, x, y) {
  marker.style.left = (x * 100) + '%';
  marker.style.top = ((1 - y) * 100) + '%';
}

function onWind(event) {
  const detail = event.detail;
  if (failed || !detail || !Object.hasOwn(messages, detail.state)) return;
  const {state, originX, originY, aimX, aimY} = detail;
  window.lastVillageWind = detail;

  clearTimeout(loadDeadline);
  stage.classList.add('is-live');
  cover.hidden = true;
  progress.hidden = true;
  send.hidden = false;
  send.setAttribute('aria-disabled', String(!player || state === 'drag' || state === 'hit'));

  learned ||= state === 'hit';
  guide.hidden = learned || ![originX, originY, aimX, aimY].every(Number.isFinite);
  if (!guide.hidden) {
    positionMarker(origin, originX, originY);
    positionMarker(aim, aimX, aimY);
  }

  const text = state === 'ready' && learned
    ? '想再玩一次，就再送一阵风。'
    : state === 'outside' && learned
      ? '从花丛开始。'
      : messages[state];
  if (status.textContent !== text) status.textContent = text;
}

function showFailure(message) {
  failed = true;
  clearTimeout(loadDeadline);
  stage.classList.remove('is-live');
  cover.hidden = false;
  progress.hidden = true;
  guide.hidden = true;
  send.hidden = true;
  retry.hidden = false;
  status.textContent = message;
}

window.addEventListener('village-wind', onWind);
send.addEventListener('click', () => {
  if (player && send.getAttribute('aria-disabled') === 'false') {
    player.SendMessage('VillageWind', 'SendWind');
  }
});
retry.addEventListener('click', () => window.location.reload());

const mobile = navigator.userAgentData?.mobile
  || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));

if (!mobile) {
  const build = './Build/VillageWind';
  status.textContent = '正在加载村落…';
  progress.hidden = false;
  loadDeadline = setTimeout(() => showFailure('加载时间较长。请重新加载。'), 120000);

  const script = document.createElement('script');
  script.src = build + '.loader.js';
  script.onerror = () => showFailure('村落暂时无法载入。请重新加载。');
  script.onload = async () => {
    try {
      player = await createUnityInstance(canvas, {
        dataUrl: build + '.data.unityweb',
        frameworkUrl: build + '.framework.js.unityweb',
        codeUrl: build + '.wasm.unityweb',
        streamingAssetsUrl: './StreamingAssets',
        companyName: 'LXLXLX',
        productName: '给村子送一阵风',
        productVersion: '1.0',
        devicePixelRatio: Math.min(window.devicePixelRatio || 1, 1.5),
        showBanner(message, type) {
          if (type === 'error') {
            console.error(message);
            showFailure('浏览器无法运行村落。请尝试重新加载。');
          } else {
            console.warn(message);
          }
        }
      }, value => { progress.value = value; });

      if (failed) {
        await player.Quit();
        return;
      }
      const state = window.lastVillageWind?.state;
      if (state && state !== 'drag' && state !== 'hit') send.setAttribute('aria-disabled', 'false');
      if (!window.lastVillageWind) {
        status.textContent = '正在进入村落…';
        clearTimeout(loadDeadline);
        loadDeadline = setTimeout(() => showFailure('村落启动超时。请重新加载。'), 15000);
      }
    } catch (error) {
      console.error(error);
      showFailure('村落暂时无法载入。请重新加载。');
    }
  };
  document.head.append(script);
}

