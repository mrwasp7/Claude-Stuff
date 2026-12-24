"""Pack worker.js, page.html and icon.png into one file that can be uploaded or pasted into Cloudflare."""
import base64, json, pathlib, sys
here = pathlib.Path(__file__).parent
js = (here / 'worker.js').read_text()
page = json.dumps((here / 'page.html').read_text())
icon = base64.b64encode((here / 'icon.png').read_bytes()).decode()
for a, b in (("import PAGE from './page.html';", f'const PAGE = {page};'),
             ("import ICON from './icon.png';", f"const ICON = Uint8Array.from(atob('{icon}'), c => c.charCodeAt(0));")):
    assert js.count(a) == 1
    js = js.replace(a, b)
pathlib.Path(sys.argv[1]).write_text(js)
