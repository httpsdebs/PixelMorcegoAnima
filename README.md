# Morcego Pixel

O cenário GLSL traz céu abissal, estrelas que cintilam, lua cheia branco-dourada, nuvens discretas e silhuetas de montanhas e pinheiros. O sonar automático e o movimento do ponteiro desenham anéis verde-ácido e o acionamento manual desenha anéis ciano. Ambos refratam as coordenadas radialmente perto da crista. Os sete quadros originais foram transcritos para Canvas sem suavização.

Mova o ponteiro para guiar o morcego com física de mola. Clique, toque ou acione a caverna pelo teclado para emitir sonar. Selecione um modo de voo e alterne as linhas CRT ou o áudio sintetizado pelo painel. O som começa desativado. Selecione um quadro para inspecioná-lo e pressione novamente para retomar a animação.

Abra [index.html](./index.html) diretamente no navegador ou publique a raiz em uma hospedagem estática. O motor compila e liga GLSL ES 3.00 em WebGL2, desenha um quad com `TRIANGLE_STRIP` e passa `uResolution`, `uTime`, `uPointer` e `uClick`. As coordenadas do ponteiro e do disparo vão de 0 a 1 com origem no canto inferior esquerdo. O relógio de animação fornece o timestamp do clique.

A resolução acompanha o tamanho de exibição com DPR limitado a 2. O Canvas 2D mantém uma versão da cena quando o WebGL2 está indisponível. A aba oculta suspende a renderização e a preferência de movimento reduzido desativa a animação contínua.
