import { Button, Slider, Switch } from '@dead-noon/ui';
import { type CSSProperties, useEffect, useState } from 'react';
import {
  type Crosshair,
  CROSSHAIR_COLORS,
  CROSSHAIR_SHAPES,
  type OutlawAction,
  type OutlawSettings,
  usePreferences,
} from '../stores/settings.ts';
import { canCaptureKeys } from '../game/input/fullscreen.ts';
import { Choice } from './Choice.tsx';
import { CentreDot, CrosshairMark } from './CrosshairMark.tsx';
import { keyName, OUTLAW_ACTIONS } from './labels.ts';
import { Heading, Row } from './SettingsDialog.tsx';

const SHAPES: Record<Crosshair['shape'], string> = {
  cross: 'Cruz',
  tee: 'Tê',
  circle: 'Círculo',
  brackets: 'Colchetes',
  dot: 'Ponto',
};
const COLORS = ['Osso', 'Branco', 'Verde', 'Ciano', 'Amarelo', 'Rosa'];

function CrosshairForm({ look, onChange }: { look: Crosshair; onChange: (look: Crosshair) => void }) {
  const amount = (key: 'size' | 'thickness' | 'opacity', label: string, range: [number, number, number]) => (
    <Row label={label} value={key === 'thickness' ? `${look[key]} px` : `${Math.round(look[key] * 100)}%`}>
      <Slider
        aria-label={`${label} da mira`}
        value={[look[key]]}
        min={range[0]}
        max={range[1]}
        step={range[2]}
        onValueChange={([v]) => onChange({ ...look, [key]: v! })}
      />
    </Row>
  );
  const toggle = (key: 'dot' | 'outline' | 'dynamic', label: string) => (
    <Row label={label}>
      <Switch
        aria-label={label}
        checked={look[key]}
        onCheckedChange={(v) => onChange({ ...look, [key]: v })}
      />
    </Row>
  );
  return (
    <section data-testid="crosshair-settings">
      <Heading>Marca da mira</Heading>
      {/* Half over a bright wall and half over a dark one, which is where a colour can fail. */}
      <div
        className="mb-2 grid h-24 grid-cols-2 bg-[linear-gradient(90deg,#e2bf8c_50%,#33261c_50%)]"
        style={{ '--gap': '8px' } as CSSProperties}
        aria-hidden
      >
        {[0, 1].map((i) => (
          <div key={i} className="relative">
            <div className="absolute top-1/2 left-1/2" data-testid="crosshair-preview">
              <CrosshairMark look={look} />
            </div>
            <div
              className="reticle absolute top-1/2 left-[85%]"
              data-outline
              style={{ '--color': look.color } as CSSProperties}
            >
              <CentreDot look={look} />
            </div>
          </div>
        ))}
      </div>
      <Choice
        label="Formato da mira"
        value={look.shape}
        options={CROSSHAIR_SHAPES.map((id) => [id, SHAPES[id]] as const)}
        onChange={(shape) => onChange({ ...look, shape })}
      />
      <Row label="Cor">
        <div className="flex gap-2" role="group" aria-label="Cor da mira">
          {CROSSHAIR_COLORS.map((color, i) => (
            <button
              key={color}
              type="button"
              aria-label={COLORS[i]}
              aria-pressed={look.color === color}
              onClick={() => onChange({ ...look, color })}
              className="size-7 border-2 border-ink ring-bone outline-none focus-visible:ring-2 aria-pressed:ring-2"
              style={{ background: color }}
            />
          ))}
        </div>
      </Row>
      {amount('size', 'Tamanho', [0.5, 2.5, 0.1])}
      {amount('thickness', 'Espessura', [1, 5, 1])}
      {amount('opacity', 'Opacidade', [0.3, 1, 0.05])}
      {look.shape !== 'dot' && toggle('dot', 'Ponto no centro')}
      {toggle('outline', 'Contorno escuro')}
      {look.shape !== 'dot' && toggle('dynamic', 'Abrir com a dispersão')}
    </section>
  );
}

export function OutlawSettingsForm() {
  const { settings, setSettings } = usePreferences();
  const { outlaw } = settings;
  const set = (change: Partial<OutlawSettings>) => setSettings({ outlaw: { ...outlaw, ...change } });

  const amount = (key: 'weaponMotion' | 'headBob' | 'shake', label: string) => (
    <Row label={label} value={`${Math.round(outlaw[key] * 100)}`}>
      <Slider
        aria-label={label}
        value={[outlaw[key]]}
        max={1}
        step={0.05}
        onValueChange={([v]) => set({ [key]: v })}
      />
    </Row>
  );
  const toggle = (
    key: 'fullscreen' | 'aimToggle' | 'crouchToggle' | 'hitFeedback' | 'damageDirection',
    label: string,
  ) => (
    <Row label={label}>
      <Switch aria-label={label} checked={outlaw[key]} onCheckedChange={(v) => set({ [key]: v })} />
    </Row>
  );

  return (
    <div className="gap-x-12 landscape:grid landscape:grid-cols-2" data-testid="outlaw-settings">
      <div>
        <CrosshairForm look={outlaw.crosshair} onChange={(crosshair) => set({ crosshair })} />
      </div>
      <div>
        <Heading>Mira e câmera</Heading>
        <Row label="Sensibilidade" value={settings.sensitivity.toFixed(2)}>
          <Slider
            aria-label="Sensibilidade no Outlaw"
            value={[settings.sensitivity]}
            min={0.2}
            max={3}
            step={0.05}
            onValueChange={([v]) => setSettings({ sensitivity: v! })}
          />
        </Row>
        <Row label="Campo de visão" value={`${outlaw.fov}°`}>
          <Slider
            aria-label="Campo de visão"
            value={[outlaw.fov]}
            min={50}
            max={85}
            step={1}
            onValueChange={([v]) => set({ fov: v! })}
          />
        </Row>
        {amount('weaponMotion', 'Balanço da arma')}
        {amount('headBob', 'Balanço da cabeça')}
        {amount('shake', 'Tremor da câmera')}
        {toggle('fullscreen', 'Tela cheia na partida')}
        {toggle('aimToggle', 'Mirar com um clique')}
        {toggle('crouchToggle', 'Agachar com um toque')}
        {toggle('hitFeedback', 'Confirmar acertos')}
        {toggle('damageDirection', 'Mostrar de onde vem o tiro')}
      </div>
    </div>
  );
}

export function OutlawKeys() {
  const { settings, setSettings } = usePreferences();
  const { outlaw } = settings;
  const [binding, setBinding] = useState<OutlawAction | null>(null);

  useEffect(() => {
    if (!binding) return;
    const listen = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code !== 'Escape') {
        const keys = { ...outlaw.keys };
        // Two actions never share a key: the previous owner takes the old one.
        const owner = OUTLAW_ACTIONS.find(([a]) => keys[a] === e.code)?.[0];
        if (owner) keys[owner] = keys[binding];
        keys[binding] = e.code;
        setSettings({ outlaw: { ...outlaw, keys } });
      }
      setBinding(null);
    };
    window.addEventListener('keydown', listen, true);
    return () => window.removeEventListener('keydown', listen, true);
  }, [binding, outlaw, setSettings]);

  return (
    <div data-testid="outlaw-keys">
      <Heading>Teclas</Heading>
      <div className="gap-x-12 landscape:columns-2">
        {OUTLAW_ACTIONS.map(([action, label]) => (
          <Row key={action} label={label}>
            <Button className="min-w-28 py-1" onClick={() => setBinding(action)}>
              {binding === action ? 'Pressione…' : keyName(outlaw.keys[action])}
            </Button>
          </Row>
        ))}
      </div>
      <p className="mt-2 text-base text-bone/75">
        C também agacha.{' '}
        {canCaptureKeys()
          ? 'Em tela cheia, Ctrl+W e outros atalhos ficam com o jogo. Esc sai.'
          : 'Este navegador não deixa o jogo segurar Ctrl+W: ele só pede confirmação antes de fechar.'}
      </p>
    </div>
  );
}
