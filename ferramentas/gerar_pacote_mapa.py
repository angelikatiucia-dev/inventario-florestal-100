"""Gera o "pacote de mapa" do app de coleta a partir dos arquivos do projeto (os mesmos do Avenza).

Uso:
  python3 gerar_pacote_mapa.py --nome "Fazenda Vale do Verde XXII" --saida Mapa_ValeXXII.json \
      --imagem Planet_2026_11_ValeXXII_UTM21S.tif \
      --camada imovel=AIR.shp --camada upa=UPA_ValeXXII_UT1.shp --camada ut=UPA_ValeXXII_UT1.shp \
      --camada faixas=FAIXAS_ValeXXII.shp --camada esplanadas=ESPLANADAS_ValeXXII.shp \
      --camada estradas=ESTRADA_SECUNDARIA_ValeXXII.shp --camada estradas=ESTRADA_EXISTENTE_ValeXXII.shp \
      --camada parcelas=PARCELA_PERMANENTE_ValeXXII.shp

Requer: pip install pyshp tifffile pillow numpy pyproj
A imagem deve ser GeoTIFF em UTM (SIRGAS 2000). Camadas em UTM ou em graus (são convertidas).
"""
import argparse, base64, io, json, os
import numpy as np, shapefile, tifffile
from PIL import Image
from pyproj import Transformer

ESTILO = {
    'imovel': ('Limite do imóvel', 'poligono', '#ffd400'),
    'upa': ('UPA', 'poligono', '#ff3b30'),
    'ut': ('UT', 'poligono', '#ff9500'),
    'faixas': ('Faixas (picadas)', 'linha', '#ffffff'),
    'esplanadas': ('Esplanadas', 'poligono', '#af52de'),
    'estradas': ('Estradas', 'linha', '#8e5a2b'),
    'parcelas': ('Parcelas permanentes', 'poligono', '#34c759'),
    'app': ('APP', 'poligono', '#007aff'),
}


def ler_camada(caminho, zona):
    r = shapefile.Reader(caminho)
    prj = open(caminho[:-4] + '.prj').read() if os.path.exists(caminho[:-4] + '.prj') else ''
    geo = prj.startswith('GEOGCS') or (r.bbox[0] > -180 and r.bbox[2] < 180 and abs(r.bbox[1]) <= 90)
    tr = Transformer.from_crs('EPSG:4674', f'EPSG:{31960 + zona}', always_xy=True) if geo else None  # SIRGAS 2000 / UTM 21S = 31981
    campos = [f[0] for f in r.fields[1:]]
    feicoes = []
    for s, rec in zip(r.shapes(), r.records()):
        idx = list(s.parts) + [len(s.points)]
        partes = []
        for a, b in zip(idx[:-1], idx[1:]):
            pts = s.points[a:b]
            if tr: pts = [tr.transform(x, y) for x, y in pts]
            partes.append([[round(x, 2), round(y, 2)] for x, y in pts])
        atrib = {k: (v if isinstance(v, (int, float, str)) else str(v)) for k, v in zip(campos, rec)}
        feicoes.append({'atrib': atrib, 'partes': partes})
    return feicoes


def ler_imagem(caminho, max_lado=2000):
    t = tifffile.TiffFile(caminho); p = t.pages[0]
    esc = p.tags[33550].value; tie = p.tags[33922].value
    a = p.asarray()
    if a.ndim == 3 and a.shape[2] >= 3: a = a[..., :3]
    if a.dtype != np.uint8:
        lo, hi = np.percentile(a, [2, 98]); a = np.clip((a - lo) / (hi - lo) * 255, 0, 255).astype(np.uint8)
    img = Image.fromarray(a); px = esc[0]
    f = min(1, max_lado / max(img.size))
    if f < 1: img = img.resize((round(img.width * f), round(img.height * f))); px = px / f
    buf = io.BytesIO(); img.save(buf, 'JPEG', quality=82)
    return {'src': 'data:image/jpeg;base64,' + base64.b64encode(buf.getvalue()).decode(),
            'x0': tie[3], 'y0': tie[4], 'px': px, 'w': img.width, 'h': img.height}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--nome', required=True); ap.add_argument('--saida', required=True)
    ap.add_argument('--imagem'); ap.add_argument('--zona', type=int, default=21)
    ap.add_argument('--camada', action='append', default=[], help='papel=arquivo.shp')
    a = ap.parse_args()
    pacote = {'tipo': 'pacote-mapa', 'versao': 1, 'nome': a.nome, 'zona': a.zona, 'sul': True, 'camadas': []}
    if a.imagem: pacote['imagem'] = ler_imagem(a.imagem)
    por_papel = {}
    for c in a.camada:
        papel, caminho = c.split('=', 1)
        por_papel.setdefault(papel, []).extend(ler_camada(caminho, a.zona))
    for papel, feicoes in por_papel.items():
        nome, tipo, cor = ESTILO.get(papel, (papel, 'linha', '#ffffff'))
        pacote['camadas'].append({'id': papel, 'nome': nome, 'tipo': tipo, 'cor': cor, 'feicoes': feicoes})
    json.dump(pacote, open(a.saida, 'w'), ensure_ascii=False, separators=(',', ':'))
    print(a.saida, round(os.path.getsize(a.saida) / 1024), 'KB', {k: len(v) for k, v in por_papel.items()})


if __name__ == '__main__':
    main()
