import { type Browser, expect, type Page, test } from '@playwright/test';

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
        // Settings saved before this mode existed: the new ones must be filled in.
        JSON.stringify({
          version: 0,
          state: {
            profile: { name: playerName, character: 'cowboy', weapon: 'classic', difficulty: 'novice' },
            settings: { rawInput: false, quality: 'low', music: 0, effects: 0, ambience: 0 },
          },
        }),
      ),
    name,
  );
  await page.goto(path);
  return page;
}

const hud = (page: Page, phase: string) => page.locator(`[data-testid=outlaw-hud][data-phase=${phase}]`);

test('two outlaws meet in the same town, use their guns and leave', async ({ browser }) => {
  const ana = await open(browser, 'Ana');
  await ana.getByRole('button', { name: 'Jogar' }).click();
  await ana.getByRole('button', { name: /Entrar numa cidade/ }).click();
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  await ana.getByLabel('Nome da sala').fill('Sem lei');
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  const code = (await ana.getByTestId('room-code').textContent())!;

  // The link of the other mode leads to the right place.
  const bento = await open(browser, 'Bento', `/duelo/${code}`);
  await expect(bento).toHaveURL(new RegExp(`/outlaw/${code}$`));
  await expect(bento.getByTestId('outlaw-lobby').getByText('Ana', { exact: true })).toBeVisible();

  await bento.getByRole('button', { name: 'Estou pronto' }).click();
  await ana.getByRole('button', { name: 'Estou pronto' }).click();
  await expect(hud(ana, 'COUNTDOWN')).toBeAttached();
  await expect(hud(ana, 'PLAYING')).toBeAttached();
  await expect(hud(bento, 'PLAYING')).toBeAttached();
  await expect(ana.getByTestId('health')).toHaveText('100');
  await expect(ana.getByTestId('ammo')).toHaveText('6 / 36');
  await expect(ana.getByTestId('magazines')).toHaveText('6 pentes de reserva');
  await expect(ana.getByTestId('bandages')).toHaveText('Sem bandagens');

  // The first click takes the mouse; the next ones shoot.
  await ana.mouse.click(500, 300);
  await expect.poll(() => ana.evaluate(() => document.pointerLockElement !== null)).toBe(true);
  await expect(ana.getByTestId('ammo')).toHaveText('6 / 36');
  await ana.mouse.click(500, 300, { delay: 40 });
  await expect(ana.getByTestId('ammo')).toHaveText('5 / 36');
  await ana.keyboard.press('KeyR');
  await expect(ana.getByTestId('ammo')).toHaveText('6 / 35');

  // The third weapon has no bullets, and cannot be dropped.
  await ana.keyboard.press('Digit3');
  await expect(ana.getByTestId('gun')).toHaveText('Faca');
  await expect(ana.getByTestId('ammo')).toBeHidden();
  // Looking at it does not get in the way of using it.
  await ana.keyboard.press('KeyT');
  await ana.waitForTimeout(900);
  await ana.mouse.click(500, 300, { delay: 40 });
  await ana.keyboard.press('KeyX');
  await expect(ana.getByText('A arma branca fica com você')).toBeVisible();
  await ana.keyboard.press('Digit2');
  await expect(ana.getByTestId('ammo')).toHaveText('6 / 35');

  // The only gun stays in hand.
  await ana.keyboard.press('KeyX');
  await expect(ana.getByText('É a sua única arma')).toBeVisible();

  await ana.keyboard.down('Tab');
  await expect(ana.getByTestId('scoreboard')).toContainText('Bento');
  await ana.keyboard.up('Tab');
  await expect(ana.getByTestId('scoreboard')).toBeHidden();

  // Reloading the page returns to the same body.
  bento.on('dialog', (dialog) => void dialog.accept());
  await bento.reload();
  await expect(hud(bento, 'PLAYING')).toBeAttached();

  await ana.evaluate(() => document.exitPointerLock());
  await expect(ana.getByTestId('outlaw-settings')).toBeVisible();
  await ana.getByRole('button', { name: 'Sair da cidade' }).click();
  await expect(ana.getByRole('button', { name: 'Treinamento' })).toBeVisible();
  // Alone in the town, the one who stayed wins.
  await expect(bento.getByTestId('outlaw-results')).toBeVisible();
});

test('one person plays against bots and picks the gun', async ({ browser }) => {
  const ana = await open(browser, 'Ana', '/outlaw/nova-sala');
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  await expect(ana.getByText('adicione um bot')).toBeVisible();
  const add = ana.getByRole('group', { name: 'Adicionar bot' });
  await add.getByRole('button', { name: 'Fácil' }).click();
  await add.getByRole('button', { name: 'Difícil' }).click();
  await expect(ana.getByText('Bot fácil')).toBeVisible();
  await expect(ana.getByText('Bot difícil')).toBeVisible();
  await ana
    .getByRole('button', { name: /^Tirar/ })
    .last()
    .click();
  await expect(ana.getByRole('button', { name: /^Tirar/ })).toHaveCount(1);
  await ana.getByRole('button', { name: 'Estou pronto' }).click();
  await expect(hud(ana, 'COUNTDOWN')).toBeAttached();
  await expect(ana.getByTestId('gun-stats')).toContainText('até 7 m');
  await ana.keyboard.press('Minus');
  await expect(ana.getByTestId('places')).toContainText('Butterfly');
  await ana.keyboard.press('Digit0');
  await expect(ana.getByTestId('places')).toContainText('Machado');
  await ana.keyboard.press('Digit5');
  await expect(ana.getByTestId('gun-stats')).toHaveAttribute('data-gun', 'rifle');
  await expect(ana.getByTestId('gun')).toHaveText('Rifle de alavanca');
  await expect(hud(ana, 'PLAYING')).toBeAttached();
  await expect(ana.getByTestId('ammo')).toHaveText('10 / 30');
});

test('the host sends a player away, and nothing is selected with the mouse', async ({ browser }) => {
  const ana = await open(browser, 'Ana', '/outlaw/nova-sala');
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  const code = (await ana.getByTestId('room-code').textContent())!;
  const bento = await open(browser, 'Bento', `/outlaw/${code}`);
  const row = ana.getByRole('list', { name: 'Pistoleiros na sala' });
  await expect(row).toContainText('Bento');
  await expect(bento.getByRole('button', { name: /^Expulsar/ })).toHaveCount(0);

  const { x, y, height } = (await row.boundingBox())!;
  await ana.mouse.move(x + 2, y + 4);
  await ana.mouse.down();
  await ana.mouse.move(x + 180, y + height - 60, { steps: 5 });
  await ana.mouse.up();
  expect(await ana.evaluate(() => getSelection()!.toString())).toBe('');

  await ana.getByRole('button', { name: 'Expulsar Bento' }).click();
  await ana.getByRole('button', { name: 'Confirmar: expulsar Bento' }).click();
  await expect(bento.getByText('Você foi expulso desta sala.')).toBeVisible();
  await expect(row).not.toContainText('Bento');
});

test('towns and duels have separate lists', async ({ browser }) => {
  const ana = await open(browser, 'Ana', '/outlaw/nova-sala');
  await ana.getByLabel('Nome da sala').fill('Só no Outlaw');
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  await expect(ana.getByTestId('room-code')).toBeVisible();
  const bento = await open(browser, 'Bento', '/outlaw');
  await expect(bento.getByTestId('rooms')).toContainText('Só no Outlaw');
  await bento.goto('/salas');
  await expect(bento.getByRole('heading', { name: 'Salas' })).toBeVisible();
  await bento.waitForTimeout(3000);
  await expect(bento.getByText('Só no Outlaw')).toBeHidden();
});

test('the host chooses map, mode and limits, and the gangs play with dynamite', async ({ browser }) => {
  const ana = await open(browser, 'Ana', '/outlaw/nova-sala');
  await ana.getByRole('button', { name: 'Team Deathmatch' }).click();
  // Every town shows its picture.
  const picture = ana.getByTestId('map-redmesa');
  await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(640);
  await ana.getByRole('button', { name: 'Red Mesa' }).click();
  await ana.getByRole('button', { name: 'Criar sala' }).click();
  await expect(ana.getByTestId('rules')).toContainText('Red Mesa');
  await expect(ana.getByTestId('rules')).toContainText('Melhor de 3 rounds');
  const code = (await ana.getByTestId('room-code').textContent())!;
  const bento = await open(browser, 'Bento', `/outlaw/${code}`);
  await expect(bento.getByTestId('rules')).toContainText('Quem decide é Ana');
  await expect(bento.getByRole('button', { name: 'Mudar partida' })).toBeHidden();

  // The host changes their mind, and everyone sees it.
  await ana.getByRole('button', { name: 'Mudar partida' }).click();
  await ana.getByRole('button', { name: 'Boot Hill' }).click();
  await ana.getByRole('slider', { name: 'Pontos por round' }).press('Home');
  await ana.getByRole('button', { name: 'Aplicar' }).click();
  await expect(bento.getByTestId('rules')).toContainText('Boot Hill');
  await expect(bento.getByTestId('rules')).toContainText('Até 5 pontos');

  // Both in one gang: there is nobody to fight.
  await bento.getByRole('button', { name: 'Ir para o Bando Vermelho' }).click();
  await expect(ana.getByText('Falta alguém no outro bando.')).toBeVisible();
  await bento.getByRole('button', { name: 'Ir para o Bando Azul' }).click();

  await bento.getByRole('button', { name: 'Estou pronto' }).click();
  await ana.getByRole('button', { name: 'Estou pronto' }).click();
  await expect.poll(() => ana.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect(hud(ana, 'PLAYING')).toBeAttached();
  await expect(ana.getByText('Você é do')).toBeHidden();
  await expect(ana.getByTestId('team-1')).toHaveText('0');

  await ana.mouse.click(500, 300);
  await expect.poll(() => ana.evaluate(() => document.pointerLockElement !== null)).toBe(true);
  await expect(ana.getByTestId('dynamite').locator('i')).toHaveCount(3);
  await ana.keyboard.press('KeyG', { delay: 60 });
  await expect(ana.getByTestId('dynamite').locator('i')).toHaveCount(2);

  // Aiming leaves only the dot.
  await ana.mouse.down({ button: 'right' });
  await expect(ana.getByTestId('aim-dot')).toHaveCSS('opacity', '1');
  await expect(ana.getByTestId('outlaw-crosshair')).toHaveCSS('opacity', '0');
  await ana.mouse.up({ button: 'right' });

  // The chosen mark is kept.
  await ana.evaluate(() => document.exitPointerLock());
  await ana.getByRole('button', { name: 'Círculo' }).click();
  const saved = await ana.evaluate(() => localStorage.getItem('dead-noon')!);
  expect(JSON.parse(saved).state.settings.outlaw.crosshair.shape).toBe('circle');
});
