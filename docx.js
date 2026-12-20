// Gerador mínimo de Word (.docx) sem biblioteca: títulos, parágrafos, tabelas e destaque amarelo
// para o que a RT precisa completar. Usa o zipar() do mapa.js (zip sem compressão).
// blocos: { h: 'Título', nivel: 1|2 } | { p: 'texto', negrito, amarelo, centro } | { tabela: [[...]], cab: 1, largura: [..], fonte: 8 } | { quebra: true }
// Num parágrafo, o trecho [[PREENCHER: ...]] sai em amarelo.
const DOCX = (() => {
  const x = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function runs(texto, { negrito, amarelo, tam } = {}) {
    const partes = String(texto ?? '').split(/(\[\[[^\]]*\]\])/);
    return partes.filter(t => t !== '').map(t => {
      const marca = /^\[\[.*\]\]$/.test(t), txt = marca ? t.slice(2, -2) : t;
      const rpr = `${negrito ? '<w:b/>' : ''}${amarelo || marca ? '<w:highlight w:val="yellow"/>' : ''}${tam ? `<w:sz w:val="${tam * 2}"/><w:szCs w:val="${tam * 2}"/>` : ''}`;
      return txt.split('\n').map((linha, i) => `${i ? '<w:r><w:br/></w:r>' : ''}<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${x(linha)}</w:t></w:r>`).join('');
    }).join('');
  }

  const par = (texto, o = {}) => `<w:p><w:pPr>${o.estilo ? `<w:pStyle w:val="${o.estilo}"/>` : ''}${o.centro ? '<w:jc w:val="center"/>' : o.justificar ? '<w:jc w:val="both"/>' : ''}<w:spacing w:after="${o.depois ?? 120}"/></w:pPr>${runs(texto, o)}</w:p>`;

  function tabela(linhas, { cab = 1, fonte = 9, largura, negritoUltima } = {}) {
    const nc = Math.max(...linhas.map(l => l.length));
    const total = 9600, w = largura || Array(nc).fill(Math.floor(total / nc));
    const borda = '<w:tblBorders>' + ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(b => `<w:${b} w:val="single" w:sz="4" w:space="0" w:color="808080"/>`).join('') + '</w:tblBorders>';
    const cel = (v, i, r) => {
      const ehCab = r < cab, ehNum = typeof v === 'number';
      const txt = ehNum ? v.toLocaleString('pt-BR', { minimumFractionDigits: Number.isInteger(v) ? 0 : 4, maximumFractionDigits: Number.isInteger(v) ? 0 : 4 }) : v;
      const span = v && typeof v === 'object' && v.span ? v.span : 1;
      const conteudo = v && typeof v === 'object' && !ehNum ? v.t : txt;
      return `<w:tc><w:tcPr><w:tcW w:w="${w[i] || w[0]}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${ehCab ? '<w:shd w:val="clear" w:color="auto" w:fill="D9EAD3"/>' : ''}</w:tcPr>
        <w:p><w:pPr><w:spacing w:after="0"/>${ehNum ? '<w:jc w:val="right"/>' : ehCab ? '<w:jc w:val="center"/>' : ''}</w:pPr>${runs(conteudo, { negrito: ehCab || (negritoUltima && r === linhas.length - 1), tam: fonte })}</w:p></w:tc>`;
    };
    return `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/>${borda}<w:tblLayout w:type="autofit"/></w:tblPr><w:tblGrid>${w.map(v => `<w:gridCol w:w="${v}"/>`).join('')}</w:tblGrid>
      ${linhas.map((l, r) => `<w:tr>${r < cab ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${l.map((v, i) => cel(v, i, r)).join('')}</w:tr>`).join('')}</w:tbl>${par('', { depois: 120 })}`;
  }

  function corpo(blocos) {
    return blocos.map(b => {
      if (b.quebra) return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      if (b.h != null) return par(b.h, { estilo: b.nivel === 2 ? 'Heading2' : 'Heading1', negrito: true });
      if (b.tabela) return tabela(b.tabela, b);
      return par(b.p, b);
    }).join('');
  }

  function documento(blocos, { paisagem = false } = {}) {
    const [W, H] = paisagem ? [16838, 11906] : [11906, 16838];
    const sect = `<w:sectPr><w:pgSz w:w="${W}" w:h="${H}"${paisagem ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
    const doc = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${corpo(blocos)}${sect}</w:body></w:document>`;
    const estilos = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault></w:docDefaults>
      <w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>
      <w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="1F5130"/><w:sz w:val="28"/></w:rPr></w:style>
      <w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="200" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style>
      </w:styles>`;
    const arqs = [
      { nome: '[Content_Types].xml', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>' },
      { nome: '_rels/.rels', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>' },
      { nome: 'word/_rels/document.xml.rels', dados: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>' },
      { nome: 'word/document.xml', dados: doc },
      { nome: 'word/styles.xml', dados: estilos },
    ];
    return new Blob([zipar(arqs)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  }

  return { documento };
})();
