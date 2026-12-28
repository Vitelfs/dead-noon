import { Button, cn, Dialog, Slider, Switch } from '@dead-noon/ui';
import { type ReactNode, useEffect, useState } from 'react';
import { useGame } from '../game/useGame.ts';
import { useMatch } from '../stores/match.ts';
import { type BindableAction, type Quality, usePreferences } from '../stores/settings.ts';
import { keyName } from './labels.ts';

function Row({ label, value, children }: { label: string; value?: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_minmax(8rem,auto)_2rem] items-center gap-x-3 py-1 sm:grid-cols-[10rem_1fr_2.5rem]">
      <span>{label}</span>
      <div className="flex justify-start">{children}</div>
      <span className="text-right text-bone/70 tabular-nums">{value}</span>
    </div>
  );
}

function Heading({ children }: { children: ReactNode }) {
  return <h3 className="mt-4 mb-1 border-b border-bone/20 pb-1 text-xl font-bold">{children}</h3>;
}

const QUALITIES: [Quality, string][] = [
  ['low', 'Baixa'],
  ['medium', 'Média'],
  ['high', 'Alta'],
];
const ACTIONS: [BindableAction, string][] = [
  ['draw', 'Sacar'],
  ['reload', 'Recarregar'],
  ['taunt', 'Provocar'],
  ['finish', 'Finalizar'],
];

export function SettingsDialog({ onQuit }: { onQuit: (() => void) | null }) {
  const game = useGame();
  const open = useMatch((s) => s.settingsOpen);
  const online = useMatch((s) => s.match?.kind === 'online');
  const { settings, setSettings } = usePreferences();
  const [binding, setBinding] = useState<BindableAction | null>(null);

  useEffect(() => {
    if (!binding) return;
    const listen = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const keys = { ...settings.keys };
      if (e.code !== 'Escape') {
        // Two actions never share a key: the previous owner takes the old one.
        const owner = ACTIONS.find(([a]) => keys[a] === e.code)?.[0];
        if (owner) keys[owner] = keys[binding];
        keys[binding] = e.code;
        setSettings({ keys });
      }
      setBinding(null);
    };
    window.addEventListener('keydown', listen, { capture: true });
    return () => window.removeEventListener('keydown', listen, { capture: true });
  }, [binding, settings.keys, setSettings]);

  const volume = (key: 'music' | 'effects' | 'ambience', label: string) => (
    <Row label={label} value={`${Math.round(settings[key] * 100)}`}>
      <Slider
        aria-label={label}
        value={[settings[key]]}
        max={1}
        step={0.05}
        onValueChange={([v]) => setSettings({ [key]: v })}
      />
    </Row>
  );
  const toggle = (
    key: 'invertY' | 'rawInput' | 'steadyToggle' | 'cameraShake' | 'cinematicMotion' | 'gore',
    label: string,
  ) => (
    <Row label={label}>
      <Switch aria-label={label} checked={settings[key]} onCheckedChange={(v) => setSettings({ [key]: v })} />
    </Row>
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => game.openSettings(v)}
      title="Configurações"
      {...(online ? { description: 'O duelo online continua enquanto esta janela está aberta.' } : {})}
    >
      <div className="gap-x-12 landscape:grid landscape:grid-cols-2">
        <div>
          <Heading>Mira e controles</Heading>
          <Row label="Sensibilidade" value={settings.sensitivity.toFixed(2)}>
            <Slider
              aria-label="Sensibilidade"
              value={[settings.sensitivity]}
              min={0.2}
              max={3}
              step={0.05}
              onValueChange={([v]) => setSettings({ sensitivity: v! })}
            />
          </Row>
          <Row label="Com a mira firme" value={settings.steadySensitivity.toFixed(2)}>
            <Slider
              aria-label="Sensibilidade com a mira firme"
              value={[settings.steadySensitivity]}
              min={0.2}
              max={1.5}
              step={0.05}
              onValueChange={([v]) => setSettings({ steadySensitivity: v! })}
            />
          </Row>
          {toggle('rawInput', 'Ignorar aceleração do mouse')}
          {toggle('invertY', 'Inverter eixo vertical')}
          {toggle('steadyToggle', 'Firmar mira com um clique')}
          {ACTIONS.map(([action, label]) => (
            <Row key={action} label={label}>
              <Button className="min-w-28 py-1" onClick={() => setBinding(action)}>
                {binding === action ? 'Pressione…' : keyName(settings.keys[action])}
              </Button>
            </Row>
          ))}
        </div>
        <div>
          <Heading>Imagem</Heading>
          <Row label="Qualidade">
            <div className="flex gap-1" role="group" aria-label="Qualidade">
              {QUALITIES.map(([quality, label]) => (
                <Button
                  key={quality}
                  aria-pressed={settings.quality === quality}
                  className={cn(
                    'px-2 py-1 sm:px-4',
                    settings.quality === quality && 'border-brass bg-brass/25',
                  )}
                  onClick={() => setSettings({ quality })}
                >
                  {label}
                </Button>
              ))}
            </div>
          </Row>
          {toggle('cameraShake', 'Tremor de câmera')}
          {toggle('cinematicMotion', 'Câmera cinematográfica')}
          {toggle('gore', 'Sangue e desmembramento')}

          <Heading>Som</Heading>
          {volume('music', 'Música')}
          {volume('effects', 'Efeitos')}
          {volume('ambience', 'Ambiente')}
        </div>
      </div>

      <div className="mt-6 flex justify-between">
        {onQuit ? (
          <Button
            onClick={() => {
              game.openSettings(false);
              onQuit();
            }}
          >
            Abandonar duelo
          </Button>
        ) : (
          <span />
        )}
        <Button variant="primary" onClick={() => game.openSettings(false)}>
          Voltar
        </Button>
      </div>
    </Dialog>
  );
}
