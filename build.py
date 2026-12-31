# Assemble src/ en un seul index.html : python3 build.py
import base64, hashlib, os
os.chdir(os.path.dirname(os.path.abspath(__file__)))
rd = lambda n: open('src/' + n, encoding='utf8').read()
h = rd('page.html')
for k, f in (('LEAFLET_CSS', 'leaflet.css'), ('LEAFLET_JS', 'leaflet.js'), ('QR_JS', 'qrcode.min.js'), ('JSQR_JS', 'jsqr.min.js'), ('CAR_JS', 'car3d.js'), ('MODEL_JSON', 'model.json')):
    h = h.replace('@@' + k + '@@', rd(f))
h = h.replace('@@FONT@@', base64.b64encode(open('src/marco.woff2', 'rb').read()).decode())
h = h.replace('@@RELAY@@', rd('relais.txt').strip())  # adresse du relais GPS, vide tant qu'il n'est pas en ligne
h = h.replace('@@VERSION@@', hashlib.sha1(h.encode()).hexdigest()[:10])
open('index.html', 'w', encoding='utf8').write(h)
