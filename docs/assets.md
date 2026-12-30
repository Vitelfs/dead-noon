# Assets

Modelos e texturas são originais e gerados por código. Parte dos sons vem de um pacote de terceiros em domínio público. O manifesto está em `apps/web/src/game/assets/manifest.ts`.

| O quê                        | Onde                                          |
| ---------------------------- | --------------------------------------------- |
| Personagens e esqueleto      | `game/characters/buildCharacter.ts`, `rig.ts` |
| Revólveres                   | `game/weapons/buildRevolver.ts`               |
| Poses e animações            | `game/animation/clips.ts`                     |
| Cenários, objetos e céu      | `game/environment/`                           |
| Outlaw: cidade, armas, mãos  | `game/outlaw/`                                |
| Sangue e pedaços             | `game/effects/Gore.ts`                        |
| Fotos dos mapas              | `apps/web/tools/`, por `pnpm maps:preview`    |
| Tiros do Outlaw, um por arma | `game/audio/gunSounds.ts`                     |
| Sons gravados                | `public/sounds`, por `game/audio/samples.ts`  |
| Efeitos sonoros e música     | `game/audio/AudioSystem.ts`                   |

## Sons

Os arquivos de `apps/web/public/sounds` são do pacote [Western FPS 2D](https://github.com/sparklinlabs/superpowers-asset-packs/tree/master/western-fps-2d), de Pixel-boy e Sparklin Labs, sob CC0 1.0. Estão como no original: o jogo iguala o volume ao carregar. Eles cobrem tiros, recarga, arma sem munição, explosões, impactos, vidro, passos na areia, dor, golpes no ar, corvos, gado, vento do deserto e munição recolhida.

O que o pacote não tem é sintetizado em `AudioSystem.ts`, que também serve de reserva se um arquivo não carregar: saque, ricochete, passos em terra firme e madeira, rolagem, roupas, respiração, portas, cavalos, bandagem, contagem, sinal, vitória, derrota, eliminação e menus.

As animações são poses-chave escritas à mão e convertidas em `AnimationClip`, tocadas por um `AnimationMixer` comum. A direção do braço armado e o recuo são calculados por cima, em `Character.ts`.

O estilo dos personagens e das armas foi inspirado em uma imagem de referência; os modelos são originais, e nada dela foi copiado para o projeto. Os móveis das casas ficam em `game/environment/furniture.ts`, e a posição de cada um, na planta do mapa em `game-core`.

## Trocar por modelos baixados

Ainda não existe carregador de GLB; ele deve ser escrito com os arquivos em mãos, porque nomes de bones e escalas variam.

1. Guarde os originais em `assets-source/` e registre autor, origem e licença em `THIRD_PARTY_ASSETS.md`. Confirme que a licença permite redistribuição.
2. Converta FBX para GLB no Blender, com o personagem virado para +Z, 1,8 m de altura e pés em y = 0.
3. Separe o corpo em malhas `body`, `head`, `hat`, `gunArm`, `offArm`, `gunLeg` e `offLeg`, todas no mesmo esqueleto; sem isso não há desmembramento.
4. Carregue com `GLTFLoader` em `characterTemplate`, mantendo a versão procedural como reserva se o arquivo faltar.
5. Mapeie os bones reais para os nomes de `rig.ts`. Os encaixes `gunHand` e `gunHolster` precisam existir, com a arma apontando para +Z.
6. Rode `pnpm test`: o teste de apresentação acusa modelos cujo corpo não coincide com as hitboxes.
