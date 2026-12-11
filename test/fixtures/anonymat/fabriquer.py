"""Fabrique les tables de correspondance (numéro d'anonymat → élève) de test, aux noms INVENTÉS,
dans tous les formats acceptés : CSV UTF-8 (;), CSV Windows-1252 (,), TSV, XLSX (openpyxl et
LibreOffice), ODS et ODT (LibreOffice). Usage : python3 test/fixtures/anonymat/fabriquer.py
"""
import csv, os, subprocess, tempfile, shutil
ICI = os.path.dirname(os.path.abspath(__file__))
TETE = ["N° d'anonymat", 'Nom', 'Prénom', 'Sexe', 'Classe']
LIGNES = [
    [3001, 'DURAND', 'Léa', 'F', '3EME A'],
    [3002, 'LEFÈVRE', 'Noé', 'M', '3EME A'],
    [3003, 'DE LA ROCHE', 'Jean-Marc', 'M', '3EME B'],
    [3004, "N'DIAYE", 'Inès', 'F', '3EME B'],
    [3005, 'MARTINEZ', 'Zoe', 'F', '3EME C'],
    [3006, 'INCONNU', 'Paul', 'M', '3EME C'],
]
def ecrit_csv(nom, sep, enc):
    with open(os.path.join(ICI, nom), 'w', newline='', encoding=enc) as f:
        w = csv.writer(f, delimiter=sep); w.writerow(TETE); w.writerows(LIGNES)
ecrit_csv('correspondance.csv', ';', 'utf-8-sig')
ecrit_csv('correspondance-1252.csv', ',', 'cp1252')
ecrit_csv('correspondance.tsv', '\t', 'utf-8')
import openpyxl
wb = openpyxl.Workbook(); ws = wb.active; ws.title = 'Brevet blanc'
ws.append(['Brevet blanc de décembre — table de correspondance']); ws.append([])
ws.append(TETE)
for l in LIGNES: ws.append(l)
wb.save(os.path.join(ICI, 'correspondance-openpyxl.xlsx'))
tmp = tempfile.mkdtemp()
src = os.path.join(tmp, 'correspondance-lo.csv'); shutil.copy(os.path.join(ICI, 'correspondance.csv'), src)
html = os.path.join(tmp, 'correspondance-lo.html')
with open(html, 'w', encoding='utf-8') as f:
    f.write('<meta charset="utf-8"><p>Table de correspondance</p><table border="1"><tr>' + ''.join(f'<th>{t}</th>' for t in TETE) + '</tr>'
            + ''.join('<tr>' + ''.join(f'<td>{c}</td>' for c in l) + '</tr>' for l in LIGNES) + '</table>')
filt = '59,34,76,1,,1036,false,true,false,false,false'   # ; " UTF-8
for ext, conv, s in (('xlsx', 'xlsx:Calc MS Excel 2007 XML', src), ('ods', 'ods', src), ('odt', 'odt:writer8', html)):
    cmd = ['soffice', '--headless', f'-env:UserInstallation=file://{tmp}/profil', '--convert-to', conv, '--outdir', tmp]
    if s.endswith('.csv'): cmd += ['--infilter=CSV:' + filt]
    subprocess.run(cmd + [s], check=True, capture_output=True)
    shutil.copy(os.path.join(tmp, os.path.splitext(os.path.basename(s))[0] + '.' + ext), os.path.join(ICI, 'correspondance-lo.' + ext))
shutil.rmtree(tmp)
print(sorted(os.listdir(ICI)))
