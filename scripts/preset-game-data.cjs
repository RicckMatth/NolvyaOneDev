module.exports=[
  ['jogo-memoria','Memória Celeste','memoria','Cartas','Encontre os oito pares de símbolos antes de esquecer suas posições.','#9864ff','#43cfdb','cards'],
  ['jogo-velha','Duelo de Grade','velha','Estratégia','Três em linha contra um oponente controlado pelo computador.','#ff6a87','#ffbb52','cross'],
  ['jogo-minas','Campo Estelar','minas','Lógica','Revele o campo, marque minas e limpe todas as casas seguras.','#56a8ff','#58e4cc','mines'],
  ['jogo-blocos','Blocos 2048','blocos','Quebra-cabeça','Deslize os números, combine valores iguais e alcance 2048.','#ff9f43','#f35188','numbers'],
  ['jogo-luzes','Pulso de Luz','memoriaLuz','Memória','Observe as luzes e repita a sequência que cresce a cada rodada.','#6c78ff','#f265cb','lights'],
  ['jogo-reflexo','Reflexo Zero','reflexo','Velocidade','Teste seus reflexos e acompanhe seu melhor tempo de reação.','#16c69d','#60a5fa','pulse'],
  ['jogo-digitacao','Sprint de Texto','digitacao','Palavras','Digite frases corretamente antes que o cronômetro termine.','#ab70ff','#5de2b5','type'],
  ['jogo-cobra','Serpente Neon','cobra','Arcade','Guie a serpente, recolha energia e evite as paredes.','#38dc9e','#1bbfe6','snake'],
  ['jogo-pong','Pong Circuito','pong','Esportes','Controle a raquete e enfrente a CPU em uma partida de cinco pontos.','#4d91ff','#b36aff','pong'],
  ['jogo-quebra','Quebra Órbita','quebra','Arcade','Rebata a bola e destrua os blocos antes de perder as vidas.','#ff6176','#ffbd52','bricks'],
  ['jogo-deslizante','Quinze Modular','deslizante','Quebra-cabeça','Organize os números em sequência movendo as peças vizinhas.','#697bff','#28c5d2','slider'],
].map(([id,name,engine,tag,intro,accent,second,art])=>({id,name,engine,tag,intro,accent,second,art}));
