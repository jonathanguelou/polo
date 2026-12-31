# Assemble src/ : app.html (l'appli), version.txt (son numero) et index.html (le lanceur, a ne presque jamais changer) : python3 build.py
import base64, glob, hashlib, os, subprocess
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rd = lambda n: open('src/' + n, encoding='utf8').read()
h = rd('page.html')
for k, f in (('LEAFLET_CSS', 'leaflet.css'), ('LEAFLET_JS', 'leaflet.js'), ('QR_JS', 'qrcode.min.js'), ('JSQR_JS', 'jsqr.min.js'), ('CAR_JS', 'car3d.js'), ('NAV_JS', 'nav.js'), ('VIDEO_JS', 'video.js')):
    h = h.replace('@@' + k + '@@', rd(f))
h = h.replace('@@FONT@@', base64.b64encode(open('src/marco.woff2', 'rb').read()).decode())
h = h.replace('@@RELAY@@', rd('relais.txt').strip())  # adresse du relais GPS, vide tant qu'il n'est pas en ligne
# Modele 3D a part, son nom change avec son contenu
m = 'modele-' + hashlib.sha1(rd('model.json').encode()).hexdigest()[:8] + '.json'
for o in glob.glob('modele-*.json'):
    if o != m: os.remove(o)
open(m, 'w', encoding='utf8').write(rd('model.json'))
h = h.replace('@@MODEL@@', m)
# Numero lisible, affiche dans Reglages : 1.<nombre d'enregistrements dans Git, celui a venir compris>
n = '1.%d' % (int(subprocess.check_output(['git', 'rev-list', '--count', 'HEAD'])) + 1)
h = h.replace('@@NUMERO@@', n)
print('Version', n)
v = hashlib.sha1(h.encode()).hexdigest()[:10]
open('app.html', 'w', encoding='utf8').write(h.replace('@@VERSION@@', v))
open('version.txt', 'w').write(v + '\n')
open('index.html', 'w', encoding='utf8').write(rd('lanceur.html'))
