# Aether Forge 2.0

Estúdio de worldbuilding 3D procedural em português, com Three.js, shaders GLSL, HTML, CSS e JavaScript ES Modules. Nenhuma imagem externa, API de IA ou chave de serviço é necessária.

## Executar localmente

Com Node.js 18+ instalado:

```bash
npm run dev
```

Abra **http://localhost:5173**. Não é necessário instalar dependências: o servidor é nativo do Node e os módulos Three.js/OrbitControls são carregados pela CDN jsDelivr (versão 0.160.0). As fontes Inter e Space Grotesk usam Google Fonts. Alternativamente, sirva os arquivos de qualquer servidor HTTP estático. Como são módulos ES, abrir o HTML por file:// não é o fluxo suportado na v2.

## Recursos

- **Moldar:** interpreta conceitos por palavras-chave, cria lore inicial e permite copiar um prompt estruturado para uma IA externa/importar o JSON.
- **Aparência:** textura esférica de relevo em alta resolução, biomas, oceano, nuvens e tempestades procedurais, iluminação dia/noite, luzes urbanas emissivas, atmosfera e anéis.
- **Mapa:** atlas 2D e pintura por raycasting sobre o globo 3D; pincéis de elevação, oceano, montanha, rios, biomas, fronteiras, borracha e localização de cidades. Grade, desfazer/refazer e limpeza de traços.
- **Sociedades:** cadastro editável de nações, cidades georreferenciadas, espécies, religiões, conflitos e eras históricas.
- **Lore:** resumo, biomas, cultura, mitologia e cronologia.
- **Sistema:** múltiplos planetas, estrela configurável, inclinações e velocidades orbitais ajustáveis, luas, cinturão procedural de asteroides. As órbitas têm escala visual estilizada, não são simulação gravitacional.
- **Dados:** rascunho e coleção persistidos em localStorage, importação/exportação de universo JSON v2 e compatibilidade com JSON v1. Sempre exporte o universo antes de limpar os dados do navegador.

## Módulos

| Arquivo | Responsabilidade |
| --- | --- |
| index.html | estrutura de interface e importmap |
| styles.css | layout responsivo e sistema visual |
| main.js | estado da aplicação, abas, persistência, importação/exportação |
| model.js | esquema de dados, validação, geração local |
| terrain.js | ruído FBM, rasterização geográfica, mapas de textura/noite/nuvens |
| renderer.js | cena Three.js, shaders, câmeras, órbitas, interação 3D |
| editor.js | ferramentas de atlas, civilizações, controles estelares e luas |
| utils.js | funções e ícones compartilhados |
| server.js | servidor HTTP local sem dependências |
| tests.js | testes unitários de esquema, coordenadas e geografia |

```bash
npm run check
npm test
```

## Limitações de protótipo

As edições geográficas são traços rasterizados, não polígonos GIS nem hidrologia automática; rios e fronteiras são desenhados manualmente. Populações e eventos são informações de worldbuilding, não uma simulação demográfica. As luzes noturnas combinam áreas procedurais com cidades cadastradas (as luzes procedurais podem ser reduzidas a zero). A economia de renderização usa modelos simplificados na vista do sistema. Não há backend nem sincronização de dados do universo entre dispositivos.
