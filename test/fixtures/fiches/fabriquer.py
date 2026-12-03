"""Fabrique test/fixtures/fiches/fake-fiches-mbn.pdf : fausses « fiches élèves » de MBN.

Noms, dates, téléphones et adresses INVENTÉS. La mise en page reprend le rapport anonymisé de
l'outil outils/diagnostic-pdf.html (export MBN du 2026-12-03) : A4, photo 50 × 50 pt en haut à
gauche, « Prénom NOM » en 12 pt, « 13 ans - JJ/MM/AAAA », « Prof. principal », libellés à x = 21
et valeurs à x = 93 (Classe, Groupes, Régime de ½ pension, Régime de sortie), contacts légaux à
droite (libellés à x = 304,6, valeurs à x = 411,6), puis le bloc des absences (dates à ignorer),
« Édité le » et « Page n sur m » en pied. Une fiche longue déborde sur une page de suite.

Usage : python3 test/fixtures/fiches/fabriquer.py   (Chrome ou Chromium et Pillow requis)
"""
import os, subprocess, tempfile, shutil
from PIL import Image, ImageDraw

ICI = os.path.dirname(os.path.abspath(__file__))
ELEVES = [
    dict(prenom='Léa', nom='DURAND', age=13, ne='12/03/2013', pp='M. TESTARD', classe='5B',
         groupes='5EU-ANGLA, 5B-AL2', regime="DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT", sortie='R1', photo=(70, 130, 180),
         contacts=[dict(nom='Mme Claire DURAND', lien='Responsable légal', mobile='+33 6 11 22 33 44', domicile='+33 3 88 00 11 22',
                        pro='+33 3 88 99 88 77', email='claire.durand@exemple.fr', adresse=['12 RUE DES LILAS', '67000 STRASBOURG']),
                   dict(nom='M. Paul DURAND', lien='Responsable légal', mobile='+33 7 55 66 77 88', email='p.durand@exemple.com',
                        adresse=['12 RUE DES LILAS', '67000 STRASBOURG'])]),
    dict(prenom='Jean-Marc', nom='DE LA ROCHE', age=12, ne='01/11/2013', pp='M. TESTARD', classe='5B',
         groupes='5EU-ANGLA, 5B-LATIN, 5B-AL1, 5B-CHORALE, 5BC-ATELIER-SCIENCES', regime='EXTERNE LIBRE', sortie='S2', photo=(200, 120, 60),
         contacts=[dict(nom='Mme Anne DE LA ROCHE', lien='Responsable légal', mobile='+33 6 01 02 03 04',
                        adresse=['3 AV DE LA GARE', 'BATIMENT B', '67100 STRASBOURG'])]),
    dict(prenom='Zoé', nom='PETIT', age=13, ne='28/07/2013', pp='M. TESTARD', classe='5B',
         groupes='5EU-ANGLA, 5B-AL2', regime="DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT", sortie='R1', photo=None, suite=True,
         contacts=[dict(nom='M. Marc PETIT', lien='Responsable légal', mobile='+33 6 12 12 12 12', domicile='+33 3 89 45 45 45',
                        adresse=['8 RUE PRINCIPALE', '68000 COLMAR']),
                   dict(nom='Mme Julie BLANC', lien='Responsable légal', mobile='+33 6 98 98 98 98', email='julie.blanc@exemple.org',
                        adresse=['5 PLACE DU MARCHE', '68000 COLMAR'])]),
    dict(prenom='Inès', nom="N'DIAYE", age=12, ne='05/01/2014', pp='M. TESTARD', classe='5B',
         groupes='5EU-ANGLA', regime="DEMI-PENSIONNAIRE DANS L'ETABLISSEMENT", sortie='R2', photo=(90, 160, 90),
         contacts=[dict(nom='Mme Awa DIOP', lien='Responsable légal', mobile='+33 6 44 44 44 44', adresse=['1 IMPASSE DES ROSES', '67200 STRASBOURG'])]),
]

def t(x, y, s, txt, bold=False):
    w = 'font-weight:bold;' if bold else ''
    return f'<div style="left:{x}pt;top:{y}pt;font-size:{s}pt;{w}">{txt}</div>'

def bas(y0):
    """Bloc des absences (contient des dates qui NE SONT PAS la date de naissance)."""
    h = [t(17, y0, 12, 'Événements du 1 sept. 2026 au 3 déc. 2026')]
    for k, j in enumerate(['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi']):
        h.append(t(17.1 + k * 113.5, y0 + 143, 8, j))
        h.append(t(17.1 + k * 113.5, y0 + 160, 6, 'PC (S1) - 12 min.'))
    h.append(t(17.1, y0 + 206, 7, 'Période'))
    h.append(t(17.1, y0 + 229, 7, 'Le 12/11/2026, de 08:00 à 09:00'))
    h.append(t(150.7, y0 + 229, 7, 'Oui'))
    return ''.join(h)

def page(html, n, total):
    return f'<section>{html}{t(14, 820.9, 8, "Édité le : 03/12/2026")}{t(531.2, 819.9, 8, f"Page {n} sur {total}")}</section>'

def main():
    tmp = tempfile.mkdtemp()
    pages = []
    for i, e in enumerate(ELEVES):
        h = []
        if e['photo']:
            p = os.path.join(tmp, f'p{i}.jpg')
            img = Image.new('RGB', (200, 200), e['photo']); ImageDraw.Draw(img).ellipse((50, 30, 150, 130), fill=(240, 220, 200))
            img.save(p, quality=85)
            h.append(f'<img src="file://{p}" style="left:21pt;top:21pt;width:50pt;height:50pt">')
        h.append(t(75, 57.2, 8, 'DP'))
        h.append(t(93, 21, 12, f"{e['prenom']} {e['nom']}", True))
        h.append(t(93, 42.4, 7, f"{e['age']}") + t(106.4, 42.4, 7, f"ans - {e['ne']}"))
        h.append(t(93, 54.8, 7, 'Prof. principal') + t(151.3, 54.8, 7, e['pp']))
        h.append(t(21, 82, 7, 'Classe') + t(93, 82, 7, e['classe']))
        h.append(t(21, 94.4, 7, 'Groupes'))
        g, y = e['groupes'], 94.4
        lignes = [g] if len(g) < 40 else [g[:g.rfind(',', 0, 40) + 1], g[g.rfind(',', 0, 40) + 2:]]
        for l in lignes: h.append(t(93, y, 7, l)); y += 8.4
        y = max(y + 4, 106.8)
        h.append(t(21, y, 7, 'Régime de') + t(21, y + 8.4, 7, '½ pension') + t(93, y, 7, e['regime']))
        y += 20.8
        h.append(t(21, y, 7, 'Régime de') + t(21, y + 8.4, 7, 'sortie') + t(93, y, 7, e['sortie']))
        h.append(t(304.6, 21, 12, 'Contacts légaux', True))
        y = 46.4
        for c in e['contacts']:
            h.append(t(304.6, y, 7, c['nom'], True) + t(304.6 + 5.2 * len(c['nom']), y, 7, f"({c['lien']})")); y += 12.4
            for k, lib in (('mobile', 'Tél. mobile'), ('domicile', 'Tél. domicile'), ('pro', 'Tél. professionnel'), ('email', 'Email')):
                if c.get(k): h.append(t(304.6, y, 7, lib) + t(411.6, y, 7, c[k])); y += 12.4
            h.append(t(304.6, y, 7, 'Adresse'))
            for l in c['adresse']: h.append(t(411.6, y, 7, l)); y += 8.4
            y += 8.4
        h.append(bas(max(y, 160) + 30))
        pages.append(''.join(h))
        if e.get('suite'):
            pages.append(t(17.1, 30, 7, 'Le 20/11/2026, de 10:00 à 11:00') + t(150.7, 30, 7, 'Non'))
    body = ''.join(page(p, n + 1, len(pages)) for n, p in enumerate(pages))
    html = ('<!doctype html><meta charset="utf-8"><style>@page{size:A4;margin:0}body{margin:0;font-family:"DejaVu Sans"}'
            'section{position:relative;width:595.3pt;height:841.9pt;page-break-after:always;overflow:hidden}'
            'section>*{position:absolute;white-space:nowrap;line-height:1}</style>' + body)
    src = os.path.join(tmp, 'f.html'); open(src, 'w', encoding='utf-8').write(html)
    chrome = shutil.which('google-chrome') or shutil.which('chromium') or shutil.which('chromium-browser')
    out = os.path.join(ICI, 'fake-fiches-mbn.pdf')
    subprocess.run([chrome, '--headless=new', '--no-sandbox', '--disable-gpu', '--allow-file-access-from-files',
                    f'--print-to-pdf={out}', '--no-pdf-header-footer', 'file://' + src], check=True, capture_output=True)
    shutil.rmtree(tmp)
    print(out, os.path.getsize(out), 'octets')

main()
