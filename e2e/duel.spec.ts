import { type Browser, expect, type Page, test } from '@playwright/test';
import { anglesTo, DEFAULT_RULES, DUSTFALL } from '../packages/game-core/src/index.ts';

const RADIANS_PER_PIXEL = 0.00062;
const HEAD = anglesTo(DUSTFALL, 0, 1.67);
const CHEST = anglesTo(DUSTFALL, 0, 1.16);
/** Upper arm of an opponent who has not drawn yet. */
const GUN_ARM = anglesTo(DUSTFALL, -0.305, 1.13);

// Every page renders a 3D scene, so none may outlive its test.
test.afterEach(async ({ browser }) => {
  await Promise.all(browser.contexts().map((context) => context.close()));
});

async function open(browser: Browser, name: string, path = '/'): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.addInitScript(
    (playerName) =>
      localStorage.getItem('dead-noon') ??
      localStorage.setItem(
        'dead-noon',
        JSON.stringify({
          version: 0,
          state: {
            profile: { name: playerName, character: 'cowboy', weapon: 'longbarrel', difficulty: 'novice' },
            settings: {
              sensitivity: 1,
              // Raw input would also read the real mouse of whoever is running the tests.
              rawInput: false,
              invertY: false,
              steadyToggle: false,
              keys: { draw: 'Space', reload: 'KeyR', taunt: 'KeyT' },
              quality: 'low',
              cameraShake: false,
              cinematicMotion: true,
              music: 0,
              effects: 0,
              ambience: 0,
            },
          },
        }),
      ),
    name,
  );
  await page.goto(path);
  return page;
}

/** Finishes the match in the window that opens after its last round. */
async function finish(winner: Page, loser: Page) {
  await expect(winner.getByText('Acabe com isso')).toBeVisible();
  await expect(loser.getByText(/decide o fim/)).toBeVisible();
  await winner.keyboard.press('KeyF');
  await expect(hud(loser, 'EXECUTION')).toBeAttached();
}

/** Gives a round away by drawing before the signal. */
async function forfeitRound(loser: Page) {
  await expect(loser.getByTestId('count')).toBeVisible();
  await loser.keyboard.press('Space');
  await expect(loser.getByText('Você sacou cedo')).toBeVisible();
}

const hud = (page: Page, phase: string) => page.locator(`[data-testid=hud][data-phase=${phase}]`);
const signalled = (page: Page) => page.locator('[data-testid=hud][data-signalled=true]');

async function openRooms(page: Page) {
  await page.getByRole('button', { name: 'Jogar' }).click();
  await page.getByRole('button', { name: /^Salas/ }).click();
}

async function createRoom(page: Page, mode = 'Duelo', room?: { title: string; password: string }) {
  await openRooms(page);
  await page.getByRole('button', { name: 'Criar sala' }).click();
  await page.getByRole('button', { name: new RegExp('^' + mode) }).click();
  if (room) {
    await page.getByLabel('Nome da sala').fill(room.title);
    await page.getByRole('button', { name: 'Privada', exact: true }).click();
    await page.getByLabel('Senha da sala').fill(room.password);
  }
  await page.getByRole('button', { name: 'Criar sala' }).click();
  return (await page.getByTestId('room-code').textContent())!.trim();
}

async function pair(browser: Browser) {
  const a = await open(browser, 'Ana');
  const code = await createRoom(a);
  const b = await open(browser, 'Bento');
  await openRooms(b);
  await b.getByLabel('Código da sala').fill(code);
  await b.getByRole('button', { name: 'Entrar com código' }).click();
  await expect(a.getByText('Bento')).toBeVisible();
  await expect(b.getByText('Ana', { exact: true })).toBeVisible();
  return { a, b, code };
}

async function ready(...pages: Page[]) {
  for (const p of pages) await p.getByRole('button', { name: 'Estou pronto' }).click();
  for (const p of pages) await expect(hud(p, 'INTRO')).toBeAttached();
  for (const p of pages) await p.keyboard.press('Enter');
}

/** Mouse travel in radians, through the same event the game listens to. */
const look = (page: Page, yaw: number, pitch: number) =>
  page.evaluate(
    ([x, y]) => void document.dispatchEvent(new MouseEvent('mousemove', { movementX: x, movementY: y })),
    [yaw / RADIANS_PER_PIXEL, -pitch / RADIANS_PER_PIXEL] as const,
  );

/** Draws, aims at the head, waits for the gun to settle and shoots until the round is decided. */
async function winRound(page: Page, target = HEAD, done = hud(page, 'ROUND_END')) {
  await expect(signalled(page)).toBeAttached();
  // Placed first: any later travel of the pointer would move the aim.
  await page.mouse.move(512, 288);
  await page.keyboard.press('Space');
  // The starting side is random, so go to a corner of the aim limits and measure from there.
  await look(page, -2, -2);
  const { maxYaw, minPitch } = DEFAULT_RULES.aim;
  await look(page, target.yaw + maxYaw, target.pitch - minPitch);
  await page.waitForTimeout(1900);
  for (let i = 0; i < 6 && (await done.count()) === 0; i++) {
    await page.mouse.down();
    await page.mouse.up();
    await page.waitForTimeout(1300);
  }
}

test('training: early draw loses the round', async ({ browser }) => {
  const page = await open(browser, 'Ana');
  await page.getByRole('button', { name: 'Treinamento' }).click();
  await page.getByRole('button', { name: /Iniciante/ }).click();
  await expect(hud(page, 'INTRO')).toBeAttached();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('count')).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByText('Você sacou cedo')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Configurações' })).toBeVisible();
  await page.getByRole('button', { name: 'Abandonar duelo' }).click();
  await expect(page.getByRole('button', { name: 'Treinamento' })).toBeVisible();
});

test('online: two browsers play a full match and a rematch', async ({ browser }) => {
  const { a, b, code } = await pair(browser);
  expect(code).toMatch(/^[B-Z]{5}$/);
  await ready(a, b);

  await winRound(a);
  await expect(a.getByText('De pé')).toBeVisible();
  await expect(b.getByText('Você tombou')).toBeVisible();

  await forfeitRound(b);
  await expect(a.getByText('Saque antecipado')).toBeVisible();
  // Shots to the chest leave the loser alive enough to be finished.
  await winRound(a, CHEST, hud(a, 'FINISHER'));
  await finish(a, b);
  await expect(a.getByRole('heading', { name: 'Vitória' })).toBeVisible();
  await expect(b.getByRole('heading', { name: 'Derrota' })).toBeVisible();
  await expect(a.getByRole('row', { name: /Rodadas vencidas/ })).toContainText('3');
  await expect(a.getByRole('row', { name: /Finalizações/ })).toContainText('1');

  await a.getByRole('button', { name: 'Revanche' }).click();
  await expect(b.getByText('Ana quer revanche.')).toBeVisible();
  await b.getByRole('button', { name: 'Revanche' }).click();
  await expect(hud(a, 'INTRO')).toBeAttached();
  await expect(hud(b, 'INTRO')).toBeAttached();
});

test('online: reloading the page returns to the same duel, leaving forfeits it', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await ready(a, b);
  await expect(hud(b, 'COUNTDOWN')).toBeAttached();
  await b.reload();
  await expect(b.getByTestId('hud')).toBeAttached({ timeout: 25_000 });
  await expect(signalled(b)).toBeAttached();
  await b.close();
  await expect(a.getByText('Reconectando…')).toBeVisible();
  await expect(a.getByText('O adversário abandonou o duelo.')).toBeVisible({ timeout: 60_000 });
});

test('online: a shot in the gun arm disarms, and the disarmed can be finished', async ({ browser }) => {
  const { a, b } = await pair(browser);
  await ready(a, b);
  await winRound(a, GUN_ARM, a.getByText('Ele está desarmado'));
  await expect(a.getByText('Ele está desarmado')).toBeVisible();
  await expect(b.getByText('Sua arma está no chão')).toBeVisible();
  await b.keyboard.press('Space');
  await a.keyboard.press('KeyF');
  await expect(hud(a, 'EXECUTION')).toBeAttached();
  await expect(hud(b, 'EXECUTION')).toBeAttached();
  await expect(a.getByText('De pé')).toBeVisible();
});

async function register(page: Page): Promise<string> {
  const name = `t${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
  await page.getByRole('button', { name: 'Conta', exact: true }).click();
  await page.getByRole('button', { name: 'Criar uma conta' }).click();
  await page.getByLabel('Nome').fill(name);
  await page.getByLabel('Senha').fill('uma senha de teste');
  await page.getByRole('button', { name: 'Criar conta', exact: true }).click();
  await expect(page.getByLabel('Cartaz de procurado')).toContainText(name);
  return name;
}

test('ranked: two accounts meet in the queue and the result reaches the profile', async ({ browser }) => {
  const a = await open(browser, 'Ana');
  const b = await open(browser, 'Bento');
  const [nameA, nameB] = [await register(a), await register(b)];
  for (const p of [a, b]) {
    await p.getByRole('button', { name: 'Voltar ao menu' }).click();
    await p.getByRole('button', { name: 'Jogar' }).click();
    await p.getByRole('button', { name: /Duelo ranqueado/ }).click();
  }
  await ready(a, b);
  await expect(a.getByText(nameB).first()).toBeVisible();
  for (let i = 0; i < 3; i++) await forfeitRound(b);
  await expect(a.getByTestId('reward')).toContainText('Ranking: 1000 → 1024');
  await expect(b.getByTestId('reward')).toContainText('Ranking: 1000 → 976');
  await expect(a.getByRole('button', { name: 'Revanche' })).toHaveCount(0);
  await a.getByRole('button', { name: /menu/i }).click();
  await a.getByRole('button', { name: nameA }).click();
  await expect(a.getByTestId('history')).toContainText(nameB);
  await expect(a.getByTestId('history')).toContainText('+24 no ranking');
  await a.getByRole('button', { name: 'Voltar ao menu' }).click();
  await a.getByRole('button', { name: 'Ranking' }).click();
  await expect(a.getByTestId('leaderboard')).toContainText(nameA);
});

async function crowd(browser: Browser, mode: string) {
  const a = await open(browser, 'Ana');
  const code = await createRoom(a, mode);
  const b = await open(browser, 'Bento', `/duelo/${code}`);
  const c = await open(browser, 'Caio', `/duelo/${code}`);
  return { a, b, c };
}

test('wanted: the winner stays and the crowd watches', async ({ browser }) => {
  const { a, b, c } = await crowd(browser, 'Procurado');
  await expect(c.getByText(/Os duelistas escolhem as armas/)).toBeVisible();
  await ready(a, b);
  await expect(c.getByText('Na plateia')).toBeVisible();
  for (let i = 0; i < 2; i++) await forfeitRound(b);
  await expect(c.getByRole('heading', { name: 'Ana vence' })).toBeVisible();
  await expect(c.getByTestId('standings')).toContainText('1 em seguida');
  await ready(a, c);
  await expect(b.getByText('Na plateia')).toBeVisible();
});

test('tournament: the host starts it and one champion remains', async ({ browser }) => {
  const { a, b, c } = await crowd(browser, 'Torneio');
  await expect(a.getByTestId('standings')).toContainText('Caio');
  await a.getByRole('button', { name: 'Começar torneio' }).click();
  const pages = [a, b, c];
  for (let duel = 0; duel < 2; duel++) {
    const fighters: Page[] = [];
    await expect
      .poll(
        async () => {
          fighters.length = 0;
          for (const p of pages)
            if (await p.getByRole('button', { name: 'Estou pronto' }).count()) fighters.push(p);
          return fighters.length;
        },
        { timeout: 40_000 },
      )
      .toBe(2);
    const [winner, loser] = fighters as [Page, Page];
    await ready(winner, loser);
    for (let i = 0; i < 2; i++) await forfeitRound(loser);
    await expect(loser.getByRole('heading', { name: 'Derrota' })).toBeVisible();
  }
  await expect(a.getByText(/é campeão/)).toBeVisible();
});

test('unknown room explains the problem', async ({ browser }) => {
  const page = await open(browser, 'Ana', '/duelo/ZZZZZ');
  await expect(page.getByText(/Não foi possível entrar na sala ZZZZZ/)).toBeVisible();
});

test('rooms: a private room is listed and asks for the password', async ({ browser }) => {
  const a = await open(browser, 'Ana');
  await createRoom(a, 'Duelo', { title: 'Só amigos', password: 'meio-dia' });
  const b = await open(browser, 'Bento');
  await openRooms(b);
  const row = b.getByRole('button', { name: /Só amigos.*pede senha.*1\/2/ });
  await row.click();
  await b.getByLabel('Senha da sala').fill('errada');
  await b.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(b.getByText(/Senha incorreta/)).toBeVisible();
  await b.getByLabel('Senha da sala').fill('meio-dia');
  await b.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(a.getByText('Bento')).toBeVisible();
});

test('layout: nothing overflows on common screens', async ({ browser }) => {
  const page = await open(browser, 'Ana');
  /** Containers that scroll, and controls that leave the window. */
  const overflowing = () =>
    page.evaluate(() => [
      ...[...document.querySelectorAll<HTMLElement>('body *')]
        .filter(
          (e) =>
            /auto|scroll/.test(getComputedStyle(e).overflowY) &&
            (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1),
        )
        .map((e) => e.className),
      ...[...document.querySelectorAll('button, input, h1, h2')]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.right > innerWidth + 1 || r.left < -1 || r.bottom > innerHeight + 1;
        })
        .map((e) => e.outerHTML.slice(0, 80)),
    ]);
  const sizes = [
    [1920, 1080],
    [1366, 650],
    [1024, 600],
  ] as const;
  const check = async (screen: string) => {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(150);
      expect(await overflowing(), `${screen} ${width}x${height}`).toEqual([]);
    }
  };
  await page.getByRole('button', { name: 'Jogar' }).click();
  await check('menu');
  await page.getByRole('button', { name: 'Configurações' }).click();
  await check('settings');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Aparência' }).click();
  await check('characters');
  await page.getByRole('button', { name: 'Arma', exact: true }).click();
  await check('weapons');
  await page.getByRole('button', { name: 'Voltar' }).click();
  // Closed first, because the menu remembers the open section.
  await page.getByRole('button', { name: 'Jogar' }).click();
  await createRoom(page);
  await check('lobby');
  for (const path of ['/salas', '/salas/nova-sala', '/outlaw', '/outlaw/nova-sala', '/conta', '/ranking']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await check(path);
  }
  await page.goto('/outlaw/nova-sala');
  await page.getByRole('button', { name: 'Criar sala' }).click();
  await expect(page.getByTestId('outlaw-lobby')).toBeVisible();
  await check('outlaw lobby');
});
