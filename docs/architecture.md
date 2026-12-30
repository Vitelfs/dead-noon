# Decisões técnicas

## Uma regra, dois lugares

`MatchEngine`, em `game-core`, contém a partida inteira e não conhece rede, relógio nem renderização: recebe intenções e um instante. O servidor a executa como autoridade. O treinamento executa a mesma classe na página, contra o bot. O cliente online usa as mesmas funções de `fighter.ts` para prever a própria arma, e adota o estado do servidor assim que ele confirma a última ação enviada (`lastSeq`).

O ESLint impede que `game-core` importe Three.js, React, Colyseus ou APIs do navegador.

## Sinal do duelo

Depois de 3, 2, 1 há um silêncio aleatório de 0,5 a 2,2 s até o sino. Sem ele, bastaria cronometrar a contagem e o tempo de reação não significaria nada. Os limites são `suspenseMinMs` e `suspenseMaxMs` em `rules.ts`; com zero nos dois, o sinal volta a coincidir com o fim da contagem.

O instante do sinal só é enviado aos clientes 250 ms antes. É tempo de sobra para sincronizar e agendar o som no relógio de áudio, e pouco para um cliente alterado se aproveitar.

## Tempo e latência

- O cliente estima o relógio do servidor pela troca `CLOCK`, usando a resposta mais rápida entre as últimas.
- O servidor mede a latência por conta própria (`PROBE`). Nenhum timestamp do cliente é aceito como instante de uma ação.
- Uma ação vale no instante de chegada menos metade do RTT mediano, com teto de 100 ms, e nunca antes da ação anterior do mesmo jogador.
- Saque que, compensado, cai antes do sinal é saque antecipado. Há tolerância igual ao jitter medido, até 30 ms.
- Um tiro letal espera 130 ms por um tiro adversário ainda em trânsito. Se os dois forem letais com até 35 ms de diferença, a rodada se repete; acima disso, vale o mais cedo.
- Três rodadas seguidas sem vencedor encerram a partida pelo placar.

Limite conhecido: um cliente que atrasa de propósito todas as respostas `PROBE` ganha até 100 ms de crédito. Macros e mira automática também não são detectadas.

## Mira

A direção real do tiro é a mira pedida, mais oscilação e recuo, mais uma dispersão pequena sorteada no servidor. Oscilação e recuo são funções fechadas do tempo, então cliente e servidor calculam o mesmo valor sem trocar mensagens. O preço é que um cliente alterado conhece a oscilação; a dispersão ele não conhece.

Com o ponteiro parado no alvo, `pnpm precision` mostra a chance de acerto conforme o tempo desde o saque. Atirar no susto deve ser arriscado; meio segundo de calma deve bastar para o que o jogador apontou. Rode-o junto com `pnpm balance` ao mexer em oscilação ou dispersão.

No início de cada rodada a mira aparece em um canto sorteado, sempre à mesma distância do adversário e igual para os dois (`startingAim`). A pressa aparece como dispersão, no tamanho da cruz, e quase não faz a mira tremer: um alvo que foge do mouse parece defeito, uma cruz aberta se entende.

O cliente pede ao navegador o movimento bruto do mouse, sem a aceleração do sistema. Quando ele não oferece isso, usa o movimento comum.

O raio parte da posição da câmera de combate, e não do cano. Assim, o que está sob a mira é o que será atingido. O cano serve só para o clarão e o traçado.

## Desconexão

O assento fica reservado por 20 s, inclusive se a página for recarregada. Durante a contagem a rodada espera; durante o tiroteio ela continua, para que puxar o cabo não salve ninguém. Depois do prazo, é derrota por abandono.

## Proteções

Validação de todas as mensagens com Zod, números de sequência contra repetição, limite de frequência por tipo de mensagem, limite de velocidade de giro da mira, desconexão por excesso e tamanho máximo de 4 KB por mensagem.

## Ferimentos e finalização

Desmembrar é regra, não efeito: `engine.ts` decide qual parte se solta e envia em `hit.severed`; o cliente só desenha. Um duelista desarmado continua no jogo, e tiros que ele disparou antes de perder o braço ainda valem. Se os dois ficam desarmados, vence quem tem mais vida.

Cada finalização tem duração e instantes de tiro em `finishers.ts`. A cena (`FinisherScene.ts`) segue o relógio da partida a partir de `phaseStartedAt`, então os dois jogadores e a plateia veem o mesmo quadro sem mensagens extras.

O personagem é uma malha por parte removível, todas no mesmo esqueleto. Ao soltar uma parte, a pose atual é congelada em geometria comum e entregue a uma física simples (`Gore.ts`). Pedaços somem a cada rodada; manchas ficam até o fim da partida.

## Contas e resultados

- A página fala com a API pela própria origem, em `/api`. O cookie de sessão é `HttpOnly` e `SameSite=Lax`, e o banco guarda apenas o hash do token. As senhas usam scrypt.
- Para entrar em uma sala, a página pede à API um bilhete assinado e de vida curta. O servidor de jogo confere a assinatura e nunca vê a sessão.
- Só o servidor de jogo informa resultados, em `/internal/matches`, com um segredo compartilhado. Esse endereço fica fora de `/api` e não é exposto.
- O ranking usa Elo: K 48 nas dez primeiras partidas ranqueadas, 24 depois.
- Reputação só é paga em duelos entre duas contas diferentes; estatísticas e histórico registram qualquer duelo online de quem está logado. Duas contas da mesma pessoa ainda podem combinar resultados; não há detecção.
- Se a API estiver fora do ar, o servidor tenta de novo algumas vezes e depois desiste daquele resultado.

## Lista de salas

`GET /rooms`, no servidor de jogo, devolve as salas criadas por jogadores, sem as ranqueadas. A senha é comparada pelo hash em `onAuth`, antes de ocupar um assento, e não entra nos metadados nem na lista. As tentativas têm um limite por sala, somando todos os visitantes: o preço é que alguém insistente pode atrasar a entrada de um convidado.

## Salas com plateia

`Crowd`, em `game-core`, decide quem duela em seguida, tanto em Procurado quanto no torneio. A sala reaproveita o mesmo `MatchEngine` para cada duelo, e quem espera recebe o estado como espectador.

## Renderização

- A cena vive em um único canvas atrás de todas as rotas. O loop nunca atualiza o React por quadro: a mira é movida direto no DOM, e a interface recebe um objeto novo só quando algo visível muda.
- Cidade, personagens e armas são malhas únicas coloridas por vértice, com materiais compartilhados. Partículas vêm de um pool fixo; a vegetação é instanciada.
- Não há modelos externos: `looks.ts` descreve cada personagem, e `head.ts` e `buildCharacter.ts` geram a malha. Os tecidos são padrões cinza em um atlas único, tingidos pela cor do vértice; rugosidade e metal também vêm por vértice, então couro, pano e aço usam um só material. O contorno é a mesma malha inflada e invertida.
- O corpo é esculpido em proporções comuns e depois deformado, osso a osso, para as estilizadas (`stylize`, em `rig.ts`): cabeça, mãos e botas grandes, pernas curtas. Mudar a tabela de ossos muda todos os personagens, e as hitboxes de `game-core` precisam acompanhar.
- Respiração, olhar, dedos e balanço dos casacos (`Liveliness.ts`) são somados sobre os clipes depois do `AnimationMixer`, e não alteram as ações de combate.
- A interface é medida em `rem`, e o tamanho base acompanha a altura da janela. Um teste confere que nenhuma tela principal rola em janelas comuns de computador.
- O sol fica perpendicular à rua para iluminar os dois duelistas igualmente.
- Um teste confere se o corpo visível fica dentro das hitboxes em cada pose de combate.

## Outlaw

As regras ficam em `game-core/src/outlaw`: `actor.ts` (movimento e mãos), `world.ts` (colisão e raios), `engine.ts` (partida), `loot.ts`, `guns.ts`, `melee.ts`, `supply.ts`, `materials.ts`, `objects.ts`, `body.ts`, `rules.ts`, `modes.ts`, `bot.ts` e `nav.ts`. Têm motor, sala e estado próprios; do duelo reaproveitam personagens, sons, objetos de cenário e o controle de acesso às salas.

**Física sem Rapier.** O Rapier foi avaliado e descartado. A previsão repete dezenas de comandos a cada resposta do servidor e precisa do mesmo resultado nos dois lados; a cidade é feita de caixas alinhadas aos eixos, rampas e degraus. Um controlador próprio resolve isso em TypeScript puro, sem WASM e sem quebrar a regra de `game-core` não ter dependências. Vale reconsiderar se surgirem objetos dinâmicos ou destrutíveis, que hoje não existem.

**Uma planta, dois usos.** Cada mapa (`dustfall.ts`, `boothill.ts`, `silvergulch.ts`, `redmesa.ts`) é descrito uma vez, e `maps.ts` os reúne. Da planta saem os colisores do servidor e a malha do cliente, então não há parede visível que não exista, nem o contrário.

**Rede.**

- A simulação roda a 60 Hz, separada da taxa de quadros. O cliente envia botões e direção do olhar, nunca posição, dano ou acerto.
- O cliente prevê o próprio jogador com o mesmo `stepActor`. Cada resposta traz o último comando aplicado; ele adota esse estado e repete os que faltam. Os outros aparecem interpolados 100 ms no passado.
- O servidor aplica um comando por tick, com reserva de até 16 para conexões irregulares. Enviar mais rápido não acelera ninguém.
- O tiro é julgado onde os alvos estavam na tela de quem atirou, com limite de `ping + 140 ms` e teto de 350 ms. O instante enviado é o da última imagem desenhada, e um tiro sai na hora, sem esperar o próximo comando.
- O corpo julgado (`body.ts`) segue a pose: agachado, correndo, rolando. `apps/web/test/hitbox.test.ts` o compara com a malha desenhada; quem muda um precisa olhar o outro. Panos soltos, como a barra da saia da Viúva, e chapéus não contam.
- O tremor da câmera desloca a cabeça, mas não a gira: o tiro vai para onde o centro da tela aponta.
- Vida, munição e bandagens vão só para o dono. Os outros não as recebem.
- O assento fica reservado se a página for recarregada, e o corpo continua na cidade.

**Bots.** Rodam no servidor, dentro do motor, e enviam os mesmos comandos de um jogador: passam pelo mesmo `stepActor` e não têm vantagem de vida, dano ou velocidade. O nível (`easy`, `medium`, `hard`) muda reação e pontaria. `nav.ts` calcula os caminhos a partir da planta do mapa. Só quem criou a sala os adiciona ou tira, antes da partida.

**Pares.** Duas armas iguais ocupam um só espaço do inventário, cada mão com seu pente. A dispersão extra está em `guns.ts` (`TWIN`), vale nos dois lados e, por isso, entra na previsão.

**Modos e rounds.** `modes.ts` diz se há bandos, quem é inimigo de quem e os valores iniciais. Os limites da partida são validados no servidor, e só quem criou a sala os muda, com a sala parada; a mudança desfaz os "prontos". Um round acaba por pontos ou tempo, e a partida, quando alguém tem a maioria.

**Materiais e objetos.** `materials.ts` diz quanto cada material freia uma bala por metro. `objects.ts` descreve cada objeto em uma linha: tamanho, material, densidade (um caixote é quase só ar), vida e formas mais finas só para balas. Um objeto novo precisa dessa linha e de um desenho em `furniture.ts` ou `props.ts`. `World.trace` devolve tudo o que está no caminho da bala, e o motor desconta a força (`power` da arma). Objetos quebrados viajam no estado (`broken`) e saem dos colisores nos dois lados; os que seguram itens, enfeites ou pontos de nascimento não quebram.

**Vidros e portas.** Entram na mesma lista de quebrados que os objetos, com ids próprios: `PANES` mais a posição do vidro e `DOORS` mais o id da porta. Um vidro não para balas nem visão, só anuncia quem passa por ele.

**Armas brancas.** São o terceiro lugar das mãos. O golpe corta em um instante do movimento, e o servidor procura o corpo onde quem golpeou o via. Só o servidor decide se foi pelas costas; a página usa a mesma conta para escolher a animação sem esperar.

**Suprimentos.** Uma caixa por vez, em um ponto de distância parecida para todos. Ela é um colisor a mais (`World.extra`) nos dois lados, e o progresso de quem abre fica no servidor.

**Nascer.** Um corpo novo considera todas as teclas já apertadas (`ALL_BUTTONS`), então só vale o que for apertado depois. A página também esquece os toques feitos enquanto o jogador estava caído.

**Dinamite.** O servidor simula a trajetória, os quiques e o pavio. O dano cai com a distância e some atrás de paredes. O cliente prevê só o gesto e interpola o resto.

**Desmembramento.** O servidor informa no evento da morte quais partes se soltaram; o cliente mostra. Com o sangue desligado, nada se solta.

**Tela cheia.** O navegador só a permite dentro de um gesto, por isso ela é pedida no clique em "Estou pronto" e ao capturar o mouse. `navigator.keyboard.lock` segura Ctrl+W e semelhantes, mas só existe em navegadores Chromium. Esc fica de fora, para ninguém ficar preso.

**Itens.** Quantidades e intervalos valem para 8 jogadores e acompanham a lotação, com mínimos e com um teto em 12. Cada item tem um id, e o servidor o remove antes de entregar: dois pedidos no mesmo tick não o duplicam. `pnpm balance:outlaw` mede o resultado com os mesmos bots do jogo, que não jogam como pessoas. Serve para achar exageros, não para fechar valores.

**Tamanhos.** `outlawMap(id, size)` monta a cidade. A média é a original; a pequena usa só o centro (`narrow`), com o resto à vista e fora do alcance; a grande ganha uma rua de cada lado (`outskirts.ts`). Na grande, a sombra acompanha a câmera. `sizesFor` diz o que combina com a lotação, e é só recomendação. O servidor calcula os caminhos dos bots ao iniciar, porque fazê-lo durante uma partida pararia as salas por até meio segundo.

**Telas.** Nenhuma página rola. `Fit` reduz o conteúdo quando a janela é baixa, `Paged` divide listas em páginas, e as janelas de diálogo encolhem do mesmo jeito.

**Desenho.** A cidade é agrupada em poucas malhas por material. O corpo em terceira pessoa e as mãos em primeira são objetos separados. Mira, dano e placa de item se movem direto no DOM. Sair da cidade libera a cena.

## Versões

TypeScript está em 6.0 porque o `typescript-eslint` ainda não aceita o 7. Prisma está fixo em 7.10.1, igual no cliente, no adaptador e na CLI. A API roda sempre empacotada pelo esbuild, inclusive em desenvolvimento: com `tsx`, o Nest é carregado duas vezes e a injeção de dependências falha.
