# Aether Forge 3.0

Estúdio de worldbuilding procedural em português, com Three.js, shaders GLSL, HTML, CSS e JavaScript modular. A visualização é gerada localmente, sem imagens astronômicas externas e sem chaves de IA.

**Aplicativo:** https://davipoe.github.io/aether-forge/

## Começar

No celular, abra o endereço no Chrome ou Safari. Use o botão de painel no canto superior direito. O botão **+** abre o catálogo de corpos celestes. Escolha uma classe de planeta, uma lua (e o planeta que ela orbita) ou outro objeto. Na aba **Cosmos**, crie sistemas, explore a galáxia e edite os corpos. A aba **Sistema** contém os controles da estrela, órbitas, luas, cinturão e exportação.

No computador, com Node.js 18+:

```bash
npm run dev
```

Abra http://localhost:5173. Não é necessário instalar dependências. A primeira abertura precisa de internet para a CDN Three.js / OrbitControls 0.160.0 e as fontes, se disponíveis. Há um visualizador Canvas compatível caso WebGL ou a CDN não estejam disponíveis. A edição é funcional nos dois modos; o Canvas é uma aproximação visual 2D, não o motor WebGL.

## Novidades da v3

- **Corpos celestes:** nove classes de planetas (incluindo gigantes gasosos, planetas anões e mundo artificial), satélites naturais por planeta, estrelas companheiras, cometas, asteroides, buracos negros, nebulosas e estações orbitais. Corpos adicionais podem orbitar a estrela ou um planeta.
- **Cosmos:** coleção de até 40 sistemas independentes, galáxia 3D explorável, seleção de sistemas, órbitas elípticas, inclinação, velocidades, fases lunares por iluminação e eclipses estilizados.
- **Aparência e física:** relevo por deslocamento da malha, atmosfera, anéis, dia/noite, nuvens, tempestades, estações, raio, massa, duração do dia/ano, gravidade, densidade e estimativa de habitabilidade.
- **Atlas:** nove camadas (superfície, elevação, temperatura, biomas, placas, correntes, política, população e comércio), geração guiada de cordilheiras e rios, marcadores de vulcões e zonas sísmicas, inspeção de coordenadas, pintura e desfazer/refazer.
- **Sociedades:** nações, bandeira/símbolo, capitais, economia, idiomas, cidades, espécies, religiões, conflitos, eras, personagens, organizações, tecnologias, rotas comerciais, diplomacia e migrações.
- **História:** ano navegável e reprodução temporal; populações e tecnologia calculadas deterministicamente por fundação, crescimento, eventos, conflitos e migrações. O mapa político usa influência aproximada de capitais e populações da época. Os valores-base não são sobrescritos.
- **Arquivo:** pesquisa entre mundos e sistemas, vínculos entre registros e genealogias por nomes, calendário/unidades fictícias e exportação Markdown.
- **Mobile e dados:** disposição de abas visíveis, controles de toque, qualidade leve inicial, fallback compatível, captura PNG, manifest PWA, cache offline, autosave, backup local, migração de arquivos v1/v2, JSON v3 e mescla não destrutiva de outros universos.

## Arquitetura

| Arquivo | Responsabilidade |
|---|---|
| index.html / styles.css | estrutura, tema e interface responsiva |
| main.js | estado ativo, persistência, importação/exportação e navegação |
| model.js / universe.js | validação, tipos celestes, física indicativa, história |
| terrain.js / geography.js | ruído, texturas, atlas e geologia |
| renderer.js | Three.js, malhas, shaders, câmera, órbitas e galaxy |
| editor.js / studio.js | pincéis, registros, catálogo, histórico e arquivo |
| fallback.js | visualização Canvas para ambientes sem WebGL |
| manifest.webmanifest / sw.js | instalação e cache PWA |
| server.js / tests.js | desenvolvimento local e testes unitários |

```bash
npm run check
npm test
```

## Limites desta versão

O programa é uma ferramenta narrativa, não um simulador científico ou de dinâmica N-body. Órbitas, iluminação e escalas são estilizadas; a estrela principal fica no centro visual, mesmo com companheiras. Tectônica e zonas sísmicas são procedurais, rios seguem descidas locais, correntes são aproximações, fronteiras são áreas de influência ou traços manuais, não GIS. Os indicadores de habitabilidade são simplificados (não calculam atmosfera respirável). O mapa histórico usa crescimento limitado, migrações e efeitos definidos pelo criador, não uma IA política autônoma. Bandeiras podem ser representadas por texto/símbolos; genealogias e relações são vínculos editáveis, não um editor vetorial. A colaboração é por exportação e mescla JSON, sem multiplayer em tempo real ou servidor de sincronização. A instalação e o modo offline dependem do navegador e de uma primeira abertura online; mesmo sem CDN, o fallback mantém o editor disponível. Dados ficam no navegador: exporte o JSON antes de limpar armazenamento ou trocar de dispositivo.
