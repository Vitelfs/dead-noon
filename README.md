# Dead Noon

Duelo multiplayer de faroeste no navegador. Dois pistoleiros, frente a frente: espere o sino, saque, mire e dispare. Quem saca antes do sinal perde a rodada; quem atira com a mira tremendo costuma errar.

Os tiros arrancam braços, estouram cabeças e derrubam a arma de quem é atingido no braço que atira. O sangue e o desmembramento podem ser desligados em Configurações.

O jogo tem dois modos: o **Duelo clássico** e o **Outlaw**, um FPS para até 16 pessoas, sozinhas ou em dois bandos, com quatro mapas abertos.

## Rodar

Requer Node 22 ou mais novo, pnpm 12 e um PostgreSQL.

```sh
pnpm install
pnpm db:migrate
pnpm dev
```

Antes da primeira vez, crie os bancos e copie `.env.example` para `.env` com a sua `DATABASE_URL`:

```sql
CREATE ROLE deadnoon LOGIN PASSWORD '...';
CREATE DATABASE deadnoon OWNER deadnoon;
CREATE DATABASE deadnoon_test OWNER deadnoon; -- usado só pelos testes
```

Abra http://localhost:5173. O servidor de duelos (porta 2567) e a API de contas (porta 3101) sobem junto. Rode `pnpm db:migrate` de novo apenas quando houver migrações novas. Sem o banco, treinamento e salas por código continuam funcionando como convidado; contas, ranking e duelos ranqueados não.

Para jogar na rede local, abra `http://IP-DO-PC:5173` no outro computador e libere as portas 5173 e 2567 no firewall. Para testar o online sozinho, crie uma sala e abra o link do convite em outra janela.

## Controles

| Ação          | Padrão                            |
| ------------- | --------------------------------- |
| Sacar         | Espaço                            |
| Mirar         | Mouse                             |
| Disparar      | Botão esquerdo                    |
| Firmar a mira | Botão direito (consome fôlego)    |
| Recarregar    | R                                 |
| Provocar      | T (fora do combate)               |
| Finalizar     | F                                 |
| Pular a intro | Enter                             |
| Configurações | Esc (pausa somente o treinamento) |

Teclas, sensibilidade, qualidade gráfica, tremor de câmera, sangue e volumes ficam em Configurações.

## Outlaw

Em primeira pessoa, em salas de 2, 4, 6, 8, 12 ou 16 jogadores, contando os bots. Cada cidade tem três tamanhos: pequeno (recomendado para 2 e 4), médio (4, 6 e 8) e grande (8 ou mais). Entre em **Jogar → Entrar numa cidade**.

- **Modos:** Deathmatch (todos contra todos) e Team Deathmatch (dois bandos, sem fogo amigo).
- **Mapas:** Dustfall, Boot Hill, Silver Gulch e Red Mesa.
- **Partida:** de 1 a 9 rounds, de 5 a 60 pontos e de 2 a 20 minutos por round. Quem cria a sala escolhe, e pode mudar enquanto todos estão nela.

| Ação               | Padrão    | Ação           | Padrão          |
| ------------------ | --------- | -------------- | --------------- |
| Andar              | W A S D   | Recarregar     | R               |
| Correr             | Shift     | Usar bandagem  | F               |
| Pular, escalar     | Espaço    | Trocar de arma | 1, 2, 3 ou roda |
| Agachar            | Ctrl ou C | Largar arma    | X               |
| Rolar              | Q         | Placar         | Tab             |
| Pegar, abrir porta | E         | Atirar / mirar | Botões do mouse |
| Jogar dinamite     | G         | Arma branca    | 3               |

- Cada um começa o round com 3 dinamites. Morrer não devolve as que já foram usadas, e a explosão também fere quem jogou.
- Mirar com o botão direito aproxima a visão e deixa só um ponto no centro. Formato, cor, tamanho e contorno da mira ficam em Configurações.
- **Bots:** na sala, antes de começar, quem a criou adiciona bots de nível Fácil, Médio ou Difícil, e pode tirá-los. Dá para jogar só contra eles.
- Cada arma tem o seu pente e a sua reserva. Um tiro na cabeça mata até a distância da tabela; depois dela, o dano cai com a distância:

  | Arma                           | Pente | Reserva   | Cabeça mata até |
  | ------------------------------ | ----- | --------- | --------------- |
  | Revólver                       | 6     | 6 pentes  | 7 m             |
  | Revólver pesado                | 6     | 4 pentes  | 16 m            |
  | Trabuco                        | 1     | 12 pentes | 4 m             |
  | Espingarda de cano duplo       | 2     | 9 pentes  | 6 m             |
  | Rifle de alavanca              | 10    | 3 pentes  | 70 m            |
  | Derringer                      | 2     | 12 pentes | 5 m             |
  | Sharps de búfalo (só na caixa) | 1     | 10 pentes | 120 m           |

- **Arma branca:** todos carregam uma, escolhida como a inicial. Canivete, butterfly, faca, facão e machado vão do mais rápido ao mais forte. Um golpe pelas costas mata na hora. T inspeciona a que está na mão.
- **Pontos:** cada eliminação vale 1. Quem acumula eliminações sem morrer fica **procurado**, e eliminá-lo rende de 1 a 5 pontos a mais.
- **Suprimentos:** uma caixa por vez, anunciada 10 s antes com fumaça vermelha. É preciso segurar E por 3 s para abrir. Dentro há um Sharps ou recursos.
- Janelas quebram, portas podem ser arrombadas a tiros ou golpes, e barris com faixa vermelha explodem. Tudo volta no round seguinte.
- Balas atravessam madeira, palha e tecido, e perdem força no caminho. Pedra, tijolo e metal seguram tudo. Caixotes, barris e móveis pequenos quebram, e voltam no round seguinte.
- A cada 40 segundos aparece uma dinamite na cidade, com no máximo 3 no chão. Cada um carrega até 5.
- Quem criou a sala pode expulsar jogadores, na sala ou pelas configurações durante a partida.
- A arma inicial é escolhida na sala, na contagem e a cada morte, com o mouse ou as teclas de número. Vale a partir do próximo renascimento.
- Todas as armas aparecem no chão. Pegar uma igual à que está na mão forma um par: atira com as duas, com as balas das duas somadas e menos precisão.
- Cabem uma arma longa, uma curta e a branca. Largar uma arma ou morrer com ela a deixa no chão por 35 s.
- A vida não volta sozinha: cada bandagem cura 25 em 3 s, e atirar, correr, rolar ou levar um tiro interrompe.
- A partida abre em tela cheia. Nela, Chrome e Edge entregam Ctrl+W e outros atalhos ao jogo, o que exige HTTPS ou localhost. Firefox e Safari não permitem isso: neles o jogo só consegue pedir confirmação antes de fechar, e quem agacha andando deve preferir C.
- Partidas de Outlaw ainda não contam para estatísticas, reputação ou ranking.

## Personagens

Doze pistoleiros, homens e mulheres, todos com as mesmas regras e hitboxes: Vaqueiro, Vaqueira, Xerife, Batedora, Fora da lei, Soldadera, Andarilho, Viúva, Apostador, Ferreiro, Caçador e Coveiro.

## Ferimentos e finalização

- **Braço da arma:** a arma cai e o duelista não atira mais naquela rodada.
- **Outro braço:** recarregar fica 60% mais lento.
- **Cabeça:** morte imediata. **Pernas** só se soltam no tiro fatal.
- **Finalização:** quem derruba o adversário na rodada decisiva tem 5 segundos para apertar F. Também vale durante o tiroteio contra quem perdeu a arma. Não há finalização se a cabeça já se foi ou se a rodada terminou por saque antecipado.

## Modos

| Modo        | Como funciona                                                       |
| ----------- | ------------------------------------------------------------------- |
| Ranqueado   | Fila pública entre contas, melhor de cinco, vale pontos no ranking  |
| Duelo       | Sala aberta por um jogador, melhor de cinco, com escolha de cenário |
| Procurado   | Quem vence fica e enfrenta o próximo da fila. Até 8, melhor de três |
| Torneio     | Eliminatória de 2 a 8 participantes, melhor de três                 |
| Treinamento | Contra o computador, sem conexão                                    |

Em Procurado e Torneio, quem espera assiste ao duelo.

Duelo, Procurado e Torneio são criados em **Jogar → Salas**, onde também aparecem as salas abertas. Uma sala pode ser pública ou privada: a privada fica na lista com um cadeado e pede senha, inclusive para quem chega pelo link do convite.

A reputação é ganha em duelos entre duas contas e só libera itens visuais: chapéus, roupas, máscaras, acabamentos, comemorações, finalizações e títulos. Nada comprado ou desbloqueado muda o combate.

## Comandos

| Comando               | O que faz                                                              |
| --------------------- | ---------------------------------------------------------------------- |
| `pnpm db:migrate`     | Aplica as migrações no banco do `.env`                                 |
| `pnpm dev`            | Cliente, servidor e API com recarga automática                         |
| `pnpm test`           | Regras, apresentação, servidor e API (usa o banco local)               |
| `pnpm test:e2e`       | Fluxo completo com navegadores reais; rode `pnpm test` antes           |
| `pnpm balance`        | Simula milhares de duelos e mostra o equilíbrio entre as armas         |
| `pnpm balance:outlaw` | Partidas de Outlaw entre bots: escassez, mortes e uso das armas        |
| `pnpm play`           | Jogo em <http://localhost:2600>, sem ser afetado por edições no código |
| `pnpm test:env`       | Ambiente de teste em <http://localhost:2577>, com o banco de teste     |
| `pnpm maps:preview`   | Refaz as fotos dos mapas; rode depois de mudar um deles                |
| `pnpm precision`      | Mede quantos tiros vão para onde a mira aponta                         |
| `pnpm typecheck`      | TypeScript em todos os pacotes                                         |
| `pnpm lint`           | ESLint                                                                 |
| `pnpm build`          | Build de produção                                                      |
| `pnpm start`          | Sobe o build completo em http://localhost:2567                         |

`PW_CHANNEL=msedge pnpm test:e2e` usa o Edge. `SIMULATED_LATENCY_MS=80` no servidor atrasa tudo o que ele envia, para sentir o jogo em uma conexão ruim.

## Publicar

Crie um `.env` a partir de `.env.example` com `INTERNAL_SECRET` (32 caracteres ou mais) e `POSTGRES_PASSWORD`, e então:

```sh
docker compose --profile full up -d --build
```

Isso sobe banco, migrações, API e jogo. Só a porta 2567 fica exposta: a página, os duelos e `/api` saem dela.

Sem Docker: aplique as migrações com `DATABASE_URL` definido, rode `pnpm build` e depois `NODE_ENV=production pnpm start` com as variáveis de `.env.example`. Coloque um proxy HTTPS com suporte a WebSocket na frente e ajuste `TRUST_PROXY_HOPS` para 2. A página e a API precisam ficar no mesmo domínio, por causa do cookie de sessão. As salas vivem na memória do processo, então use uma única instância até adicionar Redis.

## Estrutura

```
apps/web            Cliente: React para a interface, Three.js para o jogo
apps/game-server    Servidor autoritativo (Colyseus): duelos, fila, Procurado, torneio e Outlaw
apps/api            Contas, estatísticas, histórico e ranking (NestJS, Prisma, PostgreSQL)
packages/game-core  Regras puras: combate, estados, hitboxes, armas, bot
packages/protocol   Mensagens validadas e estado sincronizado
packages/shared-types, ui, config
docs/               Decisões técnicas e guia de assets
```

As decisões de rede, combate e renderização estão em [docs/architecture.md](docs/architecture.md). Para trocar a arte procedural por modelos, veja [docs/assets.md](docs/assets.md).

## Situação

- Prontas: fases 1 a 6 (fundação, combate, multiplayer, experiência visual, contas e progressão).
- Outlaw: prontos Deathmatch e Team Deathmatch em quatro mapas. Último em pé, corrida armada e ouro ainda não existem.
- Fora por enquanto: 2v2. O motor, as câmeras e as arenas supõem exatamente dois duelistas; o modo pede um projeto próprio.
- Fora por enquanto: recuperação de senha. As contas não têm e-mail, então uma senha esquecida não pode ser redefinida pelo jogo.
