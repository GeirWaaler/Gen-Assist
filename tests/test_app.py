"""Browser tests for Genesis (headless Chromium via Playwright).

The browser's private file system (OPFS) stands in for the vault folder, so the real reading and
writing code runs unchanged.

Run:  python3 build.py && python3 tests/test_app.py [--shots]
"""
import functools, http.server, os, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, "tests", "screenshots")
GED = os.path.join(ROOT, "tests", "sample.ged")
failures = []


def check(cond, msg):
    print(("ok   " if cond else "FAIL ") + msg)
    if not cond:
        failures.append(msg)


def serve():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


SIMPROMPT = """if (localStorage.getItem('simPrompt')) { FileSystemHandle.prototype.queryPermission = async function () { return window.__granted ? 'granted' : 'prompt'; };
  FileSystemHandle.prototype.requestPermission = async function () { window.__granted = true; return 'granted'; }; }"""
PICKER = """window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle(window.__vaultName || 'vault', { create: true });"""
DIRS = """async (name) => { const v = await (await navigator.storage.getDirectory()).getDirectoryHandle(name); const out = [];
  for await (const [n, h] of v.entries()) if (h.kind === 'directory') out.push(n); return out.sort(); }"""
READ = """async (path) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vault'); const parts = path.split('/');
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p); return await (await (await d.getFileHandle(parts.at(-1))).getFile()).text(); }"""
LIST = """async (folder) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vault');
  for (const p of folder.split('/').filter(Boolean)) d = await d.getDirectoryHandle(p);
  const out = []; for await (const [n, h] of d.entries()) if (h.kind === 'file') out.push(n); return out.sort(); }"""
WRITE = """async ([path, text]) => { let d = await (await navigator.storage.getDirectory()).getDirectoryHandle('vault'); const parts = path.split('/');
  for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p); const h = await d.getFileHandle(parts.at(-1), { create: true });
  const w = await h.createWritable(); await w.write(text); await w.close(); }"""
CLEAR = """async () => { const r = await navigator.storage.getDirectory(); for (const n of ['vault', 'empty2', 'other']) try { await r.removeEntry(n, { recursive: true }); } catch {} indexedDB.deleteDatabase('gen-assist'); }"""


def card(pg, name):
    return pg.locator(f"#stage .card[data-path='Persons/{name}.md']")


def shot(pg, name):
    if "--shots" in sys.argv:
        os.makedirs(SHOTS, exist_ok=True)
        pg.screenshot(path=os.path.join(SHOTS, name + ".png"))


def main():
    srv = serve()
    url = f"http://127.0.0.1:{srv.server_address[1]}/Genesis.html"
    with sync_playwright() as p:
        br = p.chromium.launch()
        ctx = br.new_context(viewport={"width": 1500, "height": 900}, permissions=["clipboard-read", "clipboard-write"])
        ctx.add_init_script(PICKER); ctx.add_init_script(SIMPROMPT)
        pg = ctx.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(url); pg.evaluate(CLEAR); pg.reload()

        # --- a new vault
        pg.click("#openBtn2")
        pg.wait_for_selector("#setupDlg[open]")
        pg.fill("#sTitle", "Marie's unknown father")
        pg.fill("#sQuestion", "Who is the father of Marie Hokstad, born 1928 in Melhus?")
        pg.click("#setupForm button[value=ok]")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('set up')")
        files = pg.evaluate(LIST, "")
        check("Marie's unknown father.md" in files, "the case note is created at the top of the vault")
        case = pg.evaluate(READ, "Marie's unknown father.md")
        check("type: case" in case and "## Next steps" in case, "the case note has its type and sections")
        check(pg.locator("#impHere").count() == 1, "an empty vault offers the GEDCOM import")

        # --- import
        pg.set_input_files("#gedFile", GED)
        pg.wait_for_selector("#importDlg[open]")
        body = pg.inner_text("#importBody")
        check("19" in body and "MYHERITAGE" in body.upper(), "the preview shows 19 people and where the file came from")
        check("Per Olav Lien 1952" in body, "the preview shows the note names")
        pg.click("#impGo")
        pg.wait_for_selector("#pickDlg[open]")
        persons = pg.evaluate(LIST, "Persons")
        check(len(persons) == 19, f"19 person notes are written (got {len(persons)})")
        logs = pg.evaluate(LIST, "Log")
        check(any("GEDCOM import" in n for n in logs), "the import is logged")
        per = pg.evaluate(READ, "Persons/Per Olav Lien 1952.md")
        check("father: \"[[Johan Olsen Lien 1925]]\"" in per and "mother: \"[[Marie Hokstad 1928]]\"" in per, "father and mother are links to their notes")
        check("born: 1952-03-14" in per and "birthParish: Melhus" in per and "birthCounty: Sør-Trøndelag" in per, "dates become ISO and places get parish and county")
        check("the farm Hokstad. The family story" in per, "a note split over CONC lines is joined")
        ing = pg.evaluate(READ, "Persons/Ingeborg Pedersdatter Rønning 1895.md")
        check("patronymic: Pedersdatter" in ing and "farmName: Rønning" in ing and "born: 1895-05-17" in ing, "patronymic and farm name are split; a baptism stands in for a missing birth")
        check("birthFarm: \"\"" not in ing, "empty properties are written as empty")
        ole = pg.evaluate(READ, "Persons/Ole Ellingsen Lien 1858.md")
        check("born: \"1858–1861\"" in ole, "a date range is kept readable")
        ivar = pg.evaluate(READ, "Persons/Ivar Olsen Lien 1928.md")
        check("emigrated: 1950 USA" in ivar, "the emigration is recorded")
        kari = pg.evaluate(READ, "Persons/Kari Olsdatter 1866.md")
        check("patronymic: Olsdatter" in kari and "farmName:\n" in kari, "a surname that is a patronymic goes to patronymic")
        ola = pg.evaluate(READ, "Persons/Ola Olsen Lien 1890.md")
        check("born: abt. 1890" in ola, "an approximate date is kept as abt.")
        johan = pg.evaluate(READ, "Persons/Johan Olsen Lien 1925.md")
        check("[[Marie Hokstad 1928]]" in johan, "partners are linked")

        # --- the main person
        pg.fill("#pickQ", "per olav")
        pg.click("#pickList button[data-pick]")
        pg.wait_for_selector("#stage .card")
        case = pg.evaluate(READ, "Marie's unknown father.md")
        check("mainPerson: \"[[Per Olav Lien 1952]]\"" in case, "the main person is saved in the case note")
        check("gaId:" in per, "every imported person gets a Genesis id")
        check(len(pg.evaluate(LIST, ".genassist")) == 1, "the import saves a snapshot for the Not yet on Ancestry list")
        check(pg.locator("#cntAnc").is_hidden(), "right after the import nothing is waiting for Ancestry")

        # --- the ancestors view
        check(card(pg, "Per Olav Lien 1952").count() == 1 and "is-main" in card(pg, "Per Olav Lien 1952").get_attribute("class"), "the main person is drawn and marked")
        check("paternal" in card(pg, "Johan Olsen Lien 1925").get_attribute("class"), "the father is on the paternal side")
        check("maternal" in card(pg, "Marie Hokstad 1928").get_attribute("class"), "the mother is on the maternal side")
        ivar_cards = card(pg, "Ivar Pedersen Gravråk 1830")
        check(ivar_cards.count() == 2, f"pedigree collapse: Ivar Pedersen Gravråk is drawn twice (got {ivar_cards.count()})")
        check("×2" in ivar_cards.first.inner_text(), "and marked as the same person")
        check(pg.locator("#stage .card.empty[data-add=father][data-child='Persons/Marie Hokstad 1928.md']").count() == 1, "Marie's unknown father is an empty slot to fill")
        n_cards = pg.locator("#stage .card[data-path]").count()
        check(n_cards == 16, f"16 ancestor cards in 5 generations (got {n_cards})")
        shot(pg, "1-ancestors")

        # --- generations and folding
        pg.select_option("#gens", "3")
        check(card(pg, "Ivar Pedersen Gravråk 1830").count() == 0, "3 generations hide the great-great-grandparents")
        pg.select_option("#gens", "5")
        pg.click("#stage .card[data-path='Persons/Ola Olsen Lien 1890.md'] .arr-r")
        check(card(pg, "Ole Ellingsen Lien 1858").count() == 0, "folding Ola hides his ancestors")
        pg.click("#stage .card[data-path='Persons/Ola Olsen Lien 1890.md'] .arr-r")
        check(card(pg, "Ole Ellingsen Lien 1858").count() == 1, "and unfolding shows them again")

        # --- zoom
        before = pg.inner_text("#zoomPct"); pg.click("#zoomIn")
        check(pg.inner_text("#zoomPct") != before, "zoom in changes the scale")

        # --- the family view
        pg.click("#modeSeg button[data-mode=family]")
        check(card(pg, "Linda Lien 1980").count() == 1 and card(pg, "Anne Lien 1955").count() == 1, "the family view shows cousins' lines and siblings")
        check(card(pg, "Mary Johnson 1930").count() == 1, "partners are drawn next to each other")
        top = pg.eval_on_selector("#topSel", "s => s.selectedOptions[0].textContent")
        check("Ola Olsen Lien" in top, f"the family view starts from the paternal grandparents (got {top})")
        shot(pg, "2-family")

        # --- edit: a DNA match
        card(pg, "Linda Lien 1980").click()
        pg.wait_for_selector("#panel:not([hidden]) #pForm")
        pg.fill("#p_cM", "410"); pg.fill("#p_estRelationship", "1C1R")
        pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Saved')")
        check("410 cM" in card(pg, "Linda Lien 1980").inner_text(), "the DNA match shows shared cM on the card")
        check("Connector" in card(pg, "Robert Lien 1955").inner_text(), "people between the main person and the match are marked as connectors")
        check("✈ 1950 USA" in card(pg, "Ivar Olsen Lien 1928").inner_text(), "the emigrant has a marker")
        shot(pg, "3-panel")

        # --- rename follows the birth year, links follow the rename
        pg.click("#modeSeg button[data-mode=pedigree]")
        card(pg, "Johan Olsen Lien 1925").click()
        pg.wait_for_selector("#p_born")
        pg.fill("#p_born", "1924-02-02"); pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('renamed')")
        persons = pg.evaluate(LIST, "Persons")
        check("Johan Olsen Lien 1924.md" in persons and "Johan Olsen Lien 1925.md" not in persons, "changing the birth year renames the note")
        per = pg.evaluate(READ, "Persons/Per Olav Lien 1952.md")
        check("[[Johan Olsen Lien 1924]]" in per, "links to the renamed note follow")
        johan = pg.evaluate(READ, "Persons/Johan Olsen Lien 1924.md")
        check("Johan Olsen Lien 1925" in johan.split("aliases:")[1], "the old name is kept as an alias")
        check(card(pg, "Johan Olsen Lien 1924").count() == 1, "the tree still draws him")

        # --- add a missing parent (with the duplicate check)
        pg.click("#stage .card.empty[data-add=father][data-child='Persons/Marie Hokstad 1928.md']")
        pg.wait_for_selector("#pickDlg[open]")
        pg.fill("#nGiven", "Ola")
        check(pg.locator("#pickList button[data-pick]").count() >= 1, "typing a name shows who is already in the vault")
        pg.fill("#nGiven", "Unknown"); pg.fill("#nFarm", "Farmhand"); pg.fill("#nBorn", "1900")
        pg.click("#nCreate")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('added as father')")
        marie = pg.evaluate(READ, "Persons/Marie Hokstad 1928.md")
        check("father: \"[[Unknown Farmhand 1900]]\"" in marie, "the new father is linked")
        check(card(pg, "Unknown Farmhand 1900").count() == 1, "and drawn in the tree")

        # --- a change made elsewhere is not overwritten
        card(pg, "Anne Hokstad 1906").click()
        pg.wait_for_selector("#p_hunch")
        text = pg.evaluate(READ, "Persons/Anne Hokstad 1906.md")
        pg.evaluate(WRITE, ["Persons/Anne Hokstad 1906.md", text.replace("hunch:", "hunch: changed in Obsidian")])
        pg.fill("#p_hunch", "mine"); pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('changed somewhere else')")
        check("changed in Obsidian" in pg.evaluate(READ, "Persons/Anne Hokstad 1906.md"), "a conflicting save is refused and the other change kept")

        # --- encodings
        r = pg.evaluate("""() => { const t = '0 HEAD\\n1 CHAR ANSI\\n0 @I1@ INDI\\n1 NAME Peder /Rønning/\\n0 TRLR\\n';
          const b = new Uint8Array([...t].map(c => c === 'ø' ? 0xF8 : c.charCodeAt(0)));
          const d = decodeGedcom(b.buffer); return parseGedcom(d.text).persons.get('@I1@').farm; }""")
        check(r == "Rønning", f"an ANSI (Windows-1252) file keeps æøå (got {r})")

        # --- the People list and the Case page
        pg.click("#menu [data-page=people]")
        check(pg.locator("#peopleBody tr.clk").count() == 20, "the People list shows everyone")
        pg.click("#menu [data-page=case]")
        check("GEDCOM import" in pg.inner_text("#caseBody"), "the Case page shows the log")

        # --- Not yet on Ancestry (0.3; its own page since 0.4)
        pg.click("#menu [data-page=ancestry]")
        anc = pg.inner_text("#ancBox")
        check("Unknown Farmhand" in anc and "New in Genesis" in anc, "a person added in Genesis is listed as new")
        check("Born: 1925-02-02 → 1924-02-02" in anc, "a changed birth date is listed with old and new value")
        check("Father: none → Unknown Farmhand (1900–)" in anc, "a new father link on an imported person is listed")
        check("Linda" not in anc and "Anne Hokstad" not in anc, "DNA data and research notes are not listed")
        check(pg.inner_text("#cntAnc") == "3", "the Case tab shows how many are waiting")
        shot(pg, "5-not-on-ancestry")
        pg.click("#ancBox [data-anc='Persons/Johan Olsen Lien 1924.md']")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('added to Ancestry')")
        check("Johan" not in pg.inner_text("#ancBox"), "ticking Added to Ancestry takes the person off the list")
        check(pg.inner_text("#cntAnc") == "2", "and the count follows")

        # --- reopening: the vault is remembered
        pg.reload()
        pg.wait_for_selector("#homeBody .stat", timeout=10000)
        check(pg.locator("#homeView").is_visible(), "after a reload the last vault opens again, on the Home page")
        pg.click("#menu [data-page=tree]"); pg.wait_for_selector("#stage .card")
        check(card(pg, "Per Olav Lien 1952").count() == 1, "with the tree as before")
        import re
        check(re.search(r"Read (\d+) of \1 notes", pg.inner_text("#loadText") if pg.locator("#loadText").count() else "") is not None, f"opening shows 'Read x of N notes' ({pg.text_content('#loadText')})")
        k = int(pg.inner_text("#zoomPct").rstrip("%"))
        check(k >= 40, f"and the tree is fitted to the screen, not tiny (got {k}%)")

        # --- 0.4.1: when the browser wants permission again, one click anywhere reconnects
        pg.evaluate("localStorage.setItem('simPrompt', '1')"); pg.reload()
        pg.wait_for_selector("#reconBox:not([hidden])")
        check("Reconnect to vault" in pg.inner_text("#reconBox") and pg.locator("#startMain").is_hidden(), "the start page offers one big Reconnect button, not the folder picker")
        pg.mouse.click(700, 600)
        pg.wait_for_selector("#homeBody .stat", timeout=10000)
        check(pg.locator("#menu").is_visible(), "a click anywhere reconnects to the last vault")
        pg.evaluate("localStorage.removeItem('simPrompt')")

        # ================================================================ 0.4
        pg.click("#menu [data-page=tree]")
        check(pg.locator("#menu [data-page]").count() == 11, "the left-hand menu has Home, Tree, People, DNA matches, Explore, Case, Loose segments, Missing information, Not yet on Ancestry, About and Settings")
        check(pg.locator(".vaultbox #vaultChip").count() == 1 and pg.locator(".vaultbox #openBtn").count() == 1, "the vault name and Open vault sit together at the top right")

        # --- right-click menu: View in tree stays in the Family view
        pg.click("#modeSeg button[data-mode=family]")
        pg.select_option("#topSel", "Persons/Ola Olsen Lien 1890.md")
        card(pg, "Linda Lien 1980").click(button="right")
        check(pg.locator("#ctxMenu").is_visible() and "View in tree" in pg.inner_text("#ctxMenu"), "right-clicking a person opens a menu with View in tree")
        pg.click("#ctxMenu [data-ctx=view]")
        check(pg.get_attribute("#modeSeg button[data-mode=family]", "aria-pressed") == "true", "View in tree stays in the Family view")
        check(pg.input_value("#topSel") == "Persons/Robert Lien 1955.md" and "sel" in card(pg, "Linda Lien 1980").get_attribute("class"), "and draws the tree around the person, from their parents")

        # --- the three arrows
        pg.select_option("#topSel", "Persons/Ola Olsen Lien 1890.md")
        pg.click("#stage .card[data-path='Persons/Ivar Olsen Lien 1928.md'] .arr-s")
        check(card(pg, "Johan Olsen Lien 1924").count() == 0 and card(pg, "Ivar Olsen Lien 1928").count() == 1, "the side arrow hides a person's siblings")
        pg.click("#stage .card[data-path='Persons/Ivar Olsen Lien 1928.md'] .arr-s")
        check(card(pg, "Johan Olsen Lien 1924").count() == 1, "and shows them again")
        pg.click("#stage .card[data-path='Persons/Johan Olsen Lien 1924.md'] .arr-d")
        check(card(pg, "Per Olav Lien 1952").count() == 0, "the bottom arrow hides the descendants")
        pg.click("#stage .card[data-path='Persons/Johan Olsen Lien 1924.md'] .arr-d")
        pg.click("#stage .card[data-path='Persons/Ola Olsen Lien 1890.md'] .arr-u")
        check(pg.input_value("#topSel") == "Persons/Ole Ellingsen Lien 1858.md", "the top arrow on the top person shows the ancestors")
        pg.click("#stage .card[data-path='Persons/Johan Olsen Lien 1924.md'] .arr-u")
        check(pg.input_value("#topSel") == "Persons/Johan Olsen Lien 1924.md", "and lower down it hides them (the view starts from that person)")
        pg.select_option("#topSel", "Persons/Ola Olsen Lien 1890.md")

        # --- panning like Obsidian: the wheel pans, Ctrl + wheel zooms
        pg.click("#fitBtn")
        t0, z0 = pg.eval_on_selector("#stage", "s => s.style.transform"), pg.inner_text("#zoomPct")
        pg.mouse.move(700, 500); pg.mouse.wheel(0, 200)
        check(pg.eval_on_selector("#stage", "s => s.style.transform") != t0 and pg.inner_text("#zoomPct") == z0, "the mouse wheel pans without zooming")
        pg.keyboard.down("Shift"); pg.mouse.wheel(0, 200); pg.keyboard.up("Shift")
        pg.keyboard.down("Control"); pg.mouse.wheel(0, -200); pg.keyboard.up("Control")
        check(pg.inner_text("#zoomPct") != z0, "Ctrl + wheel zooms")

        # --- filters
        pg.click("#modeSeg button[data-mode=pedigree]")
        pg.click("#viewport", position={"x": 5, "y": 5})
        pg.keyboard.press("3")
        check(pg.locator("#stage .card.dim").count() > 0 and "dim" not in card(pg, "Ola Olsen Lien 1890").get_attribute("class"), "filter 3 dims everyone but the DNA matches and the line to them")
        pg.keyboard.press("h")
        check(card(pg, "Marie Hokstad 1928").count() == 0 and card(pg, "Johan Olsen Lien 1924").count() == 1, "in Hide mode the others are left out")
        shot(pg, "6-filter-hide")
        pg.keyboard.press("3"); pg.keyboard.press("h")
        check(card(pg, "Marie Hokstad 1928").count() == 1 and pg.locator("#stage .card.dim").count() == 0, "turning the filter off brings everyone back")

        # --- colour by birth place
        pg.select_option("#colourBy", "parish")
        melhus = [c.get_attribute("style") for c in pg.locator("#stage .card.place").all() if "Melhus" in c.inner_text()]
        check(len(melhus) > 2 and len({m.split("background:")[1] for m in melhus}) == 1, "colour by parish: everyone born in Melhus shares a colour")
        shot(pg, "7-places")
        pg.select_option("#colourBy", "side")

        # --- Find relationship and the isolated link
        pg.click("#modeSeg button[data-mode=family]")
        card(pg, "Linda Lien 1980").click(button="right")
        pg.click("#ctxMenu [data-ctx=rel]")
        rel = pg.inner_text("#relText")
        check("1st cousin once removed" in rel and "Ola Olsen Lien & Ingeborg Pedersdatter Rønning" in rel, f"Find relationship names the relationship and the common ancestors ({rel})")
        check("102–980 cM" in pg.inner_text("#pickBody") and "fits" in pg.inner_text("#pickBody"), "with the expected cM range, and whether the match fits")
        pg.click("[data-showlink='0']")
        check(pg.locator("#treeBanner").is_visible() and pg.locator("#stage .card[data-path]").count() == 7, "Show the link draws only the two people and the line between them")
        shot(pg, "8-link")
        pg.keyboard.press("Escape")
        check(pg.locator("#treeBanner").is_hidden(), "Esc goes back to the tree")
        r = pg.evaluate("() => describeRelationship(resolve('Ola Olsen Lien 1890'), resolve('Ingeborg Pedersdatter Rønning 1895')).text")
        check("1st cousin through Ivar Pedersen Gravråk & Ingrid Jonsdatter" in r, f"a married couple who were cousins is recognised ({r})")

        # --- the cM checker
        card(pg, "Linda Lien 1980").click()
        pg.wait_for_selector("#cmCheck")
        cm = pg.inner_text("#cmCheck")
        check("1st cousin once removed" in cm and "%" in cm and "✓" in cm, "the cM checker lists the relationships that fit and confirms the placement")
        pg.fill("#p_cM", "1500")
        check("higher" in pg.inner_text("#cmCheck"), "a value outside the range is flagged as it's typed")
        pg.fill("#p_cM", "410"); pg.click("#pClose")

        # --- loose segments
        for name, text in [("Anders Bagøien 1880", "---\ntype: person\ngivenName: Anders\nfarmName: Bagøien\nsex: M\nborn: 1880\npartners:\n  - \"[[Marit Gravråk 1882]]\"\n---\n"),
                           ("Marit Gravråk 1882", "---\ntype: person\ngivenName: Marit\nfarmName: Gravråk\nsex: F\nborn: 1882\n---\n"),
                           ("Ola Bagøien 1905", "---\ntype: person\ngivenName: Ola\nfarmName: Bagøien\nsex: M\nborn: 1905\nfather: \"[[Anders Bagøien 1880]]\"\nmother: \"[[Marit Gravråk 1882]]\"\ncM: 85\nhunch: possible paternal line\n---\n")]:
            pg.evaluate(WRITE, [f"Persons/{name}.md", text])
        pg.evaluate("() => refresh(false, true)")
        pg.wait_for_function("() => document.getElementById('cntLoose').textContent === '1'")
        pg.click("#menu [data-page=loose]")
        body = pg.inner_text("#looseBody")
        check("Anders Bagøien" in body and "85 cM" in body and "possible paternal line" in body, "Loose segments lists the group with its DNA match and hunch")
        pg.click("[data-seg]")
        check("Loose segment" in pg.inner_text("#treeBanner") and pg.locator("#stage .card[data-path]").count() == 3, "Show in tree draws the group on its own")
        shot(pg, "9-loose")
        pg.keyboard.press("Escape")

        # --- missing information
        pg.click("#menu [data-page=missing]")
        miss = pg.inner_text("#missingBody")
        check("Unknown Farmhand" in miss and "Jon Hokstad" in miss, "Missing information lists gaps three generations back")
        check("Ivar Pedersen Gravråk" not in miss and "Mary Johnson" not in miss, "but leaves out people further away")
        check("Ola Bagøien" in miss and "father" not in miss.split("Ola Bagøien")[1].split("\n")[0], "and includes DNA matches")

        # --- the statistics (on the Home page since 0.5)
        pg.click("#menu [data-page=home]")
        stats = pg.inner_text("#stats")
        check("1/2" in stats and "DNA matches placed" in stats and "loose segments" in stats, f"the Home page shows progress ({' '.join(stats.split())})")
        shot(pg, "10-home")

        # --- recent people, in the left-hand menu (0.5)
        check("Linda Lien" in pg.inner_text("#recentNav"), "the left-hand menu lists the people looked at lately")
        pg.click("#recentNav [data-recentp='Persons/Linda Lien 1980.md']")
        check(pg.locator("#panel").is_visible() and pg.evaluate("state.sel") == "Persons/Linda Lien 1980.md", "and opens one with a click")

        # --- keyboard
        pg.click("#modeSeg button[data-mode=pedigree]")
        card(pg, "Per Olav Lien 1952").click()
        pg.click("#viewport", position={"x": 5, "y": 5})
        before_sel = pg.evaluate("state.sel")
        pg.keyboard.press("ArrowRight")
        check(pg.evaluate("state.sel") == "Persons/Johan Olsen Lien 1924.md", "→ in the Ancestors view moves to the father")
        pg.keyboard.press("ArrowDown")
        check(pg.evaluate("state.sel") == "Persons/Marie Hokstad 1928.md", "↓ moves within the generation")
        pg.keyboard.press("ArrowLeft")
        check(pg.evaluate("state.sel") == "Persons/Per Olav Lien 1952.md", "← moves back to the child")
        pg.keyboard.press("f")
        check(pg.get_attribute("#modeSeg button[data-mode=family]", "aria-pressed") == "true", "F switches to the Family view")
        pg.keyboard.press("a")
        check(pg.get_attribute("#modeSeg button[data-mode=pedigree]", "aria-pressed") == "true", "A switches to the Ancestors view")

        # --- full screen
        pg.click("#fullBtn")
        check(pg.locator("header").is_hidden() and pg.locator("#menu").is_hidden(), "full screen shows only the tree")
        pg.keyboard.press("Escape")
        check(pg.locator("header").is_visible(), "Esc leaves full screen")

        # --- picture
        pg.click("#pictureBtn")
        with pg.expect_download() as dl:
            pg.click("#saveSvg")
        svg = open(dl.value.path(), encoding="utf-8").read()
        check(dl.value.suggested_filename.endswith(".svg") and svg.startswith("<svg") and "Per Olav Lien" in svg, "Save as picture downloads the tree as an SVG")

        # --- backups
        import base64, io, zipfile
        pg.click("#menu [data-page=settings]")
        pg.click("#bkNow2")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Backup saved')")
        zips = [n for n in pg.evaluate(LIST, "Backups") if n.endswith(".zip")]
        check(len(zips) == 1, "Back up now writes a zip to the vault's Backups folder")
        b64 = pg.evaluate("""async (n) => { const d = await (await (await navigator.storage.getDirectory()).getDirectoryHandle('vault')).getDirectoryHandle('Backups');
          const b = new Uint8Array(await (await (await d.getFileHandle(n)).getFile()).arrayBuffer()); let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }""", zips[0])
        z = zipfile.ZipFile(io.BytesIO(base64.b64decode(b64)))
        check(z.testzip() is None and "Persons/Per Olav Lien 1952.md" in z.namelist(), "the zip opens and holds the notes")
        check(z.read("Persons/Per Olav Lien 1952.md").decode() == pg.evaluate(READ, "Persons/Per Olav Lien 1952.md"), "with the notes exactly as they are")
        check(not any(n.startswith("Backups/") for n in z.namelist()), "but not earlier backups")
        check("today" in pg.inner_text("#bkLast"), "Settings shows when the last backup was made")
        small = os.path.join(SHOTS if os.path.isdir(SHOTS) else ROOT, "_one.ged")
        open(small, "w", encoding="utf-8").write("0 HEAD\n1 CHAR UTF-8\n0 @I1@ INDI\n1 NAME Kristian /Testrud/\n1 BIRT\n2 DATE 1901\n0 TRLR\n")
        pg.set_input_files("#gedFile", small)
        pg.wait_for_selector("#importDlg[open]"); os.remove(small)    # remove only after the app has read it (removing at once made this step flaky)
        check("backup of the vault is made first" in pg.inner_text("#importBody"), "an import says a backup is made first")
        pg.click("#impGo")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Imported')")
        check(len([n for n in pg.evaluate(LIST, "Backups") if n.endswith(".zip")]) >= 1 and "Kristian Testrud 1901.md" in pg.evaluate(LIST, "Persons"), "and the import goes ahead after the backup")
        pg.click("#menu [data-page=tree]")

        # ================================================================ 0.5
        # --- Home
        pg.click("#menu [data-page=home]")
        home = pg.inner_text("#homeBody")
        check("Who is the father of Marie Hokstad" in home and "on the paternal side" in home and "possible date errors" in home and "last backup" in home, "Home shows the case and its counts")
        pg.click("#homeBody [data-goto=dna]")
        check(pg.locator("#dnaView").is_visible(), "a tile on Home opens its page")

        # --- the tree fills the space, and ⌂ goes back to the main person
        pg.click("#menu [data-page=tree]")
        pg.click("#modeSeg button[data-mode=pedigree]")
        def filled():
            b, v = pg.evaluate("state.bounds"), pg.evaluate("(() => { const r = document.getElementById('viewport').getBoundingClientRect(); return { w: r.width, h: r.height, k: state.view.k }; })()")
            return max(b["w"] * v["k"] / v["w"], b["h"] * v["k"] / v["h"])
        check(filled() > 0.85, f"the tree is fitted to the available space ({filled():.2f})")
        card(pg, "Johan Olsen Lien 1924").click(button="right"); pg.click("#ctxMenu [data-ctx=anc]")
        check(pg.evaluate("state.root") == "Persons/Johan Olsen Lien 1924.md" and filled() > 0.85, "a new starting person is fitted too")
        pg.click("#homeBtn")
        check(pg.evaluate("state.root") == "" and pg.evaluate("state.sel") == "Persons/Per Olav Lien 1952.md", "⌂ goes straight back to the main person")

        # --- pill filters with counts, on top
        bar = pg.inner_text("#pillBar")
        check("Paternal" in bar and "DNA match" in bar and "Same person" in bar and pg.locator("#stage .legend").count() == 0, "the pills sit on top as filters")
        pat = int(pg.inner_text("#pillBar [data-pf=pat] b")); check(pat == pg.evaluate("notesOf('person').filter(p => fam.side.get(p.path) === 'paternal').length") and pat > 5, f"each pill shows its count (paternal {pat})")
        check(pg.inner_text("#pillBar [data-pf=dup] b") == "2", "Same person counts the ancestors who appear twice")
        pg.click("#pillBar [data-pf=mat]")
        check("dim" in card(pg, "Johan Olsen Lien 1924").get_attribute("class") and "dim" not in card(pg, "Marie Hokstad 1928").get_attribute("class"), "clicking a pill filters the tree")
        pg.click("#pillBar [data-pf=mat]")

        # --- colour groups, life story, to-dos, consistency
        card(pg, "Per Olav Lien 1952").click()
        pg.click("#modeSeg button[data-mode=family]")
        card(pg, "Linda Lien 1980").click()
        pg.click("#pGroups [data-pgroup=Blue]")
        pg.wait_for_function("() => document.querySelector('#pGroups [data-pgroup=Blue]').classList.contains('on')")
        check("Blue" in pg.evaluate(READ, "Persons/Linda Lien 1980.md").split("groups:")[1].split("\n")[1], "a colour group is saved on the person")
        check(card(pg, "Linda Lien 1980").locator(".gdot").count() == 1 and pg.locator("#pillBar [data-pg=Blue]").count() == 1, "and shows as a dot on the card and a pill on top")
        pg.fill("#pTodoNew", "check the 1990 census"); pg.click("#pTodoAdd")
        pg.wait_for_function("() => document.getElementById('pTodos').textContent.includes('1990 census')")
        check("- [ ] check the 1990 census" in pg.evaluate(READ, "Persons/Linda Lien 1980.md"), "a to-do is added to the note as an Obsidian task")
        pg.click("#pTodos [data-todo]")
        pg.wait_for_function("() => document.querySelector('#pTodos label.done')")
        check("- [x] check the 1990 census" in pg.evaluate(READ, "Persons/Linda Lien 1980.md"), "and ticked off")
        pg.fill("#pTodoNew", "ask Robert about his grandmother"); pg.click("#pTodoAdd")
        pg.wait_for_function("() => document.getElementById('pTodos').textContent.includes('grandmother')")
        card(pg, "Johan Olsen Lien 1924").click()
        life = pg.inner_text("#pLife")
        check("Born 1924-02-02" in life and "Child born: Per Olav Lien (age 28)" in life and "Died 1998" in life, f"the life story lists events with ages ({' / '.join(life.splitlines()[:4])})")
        pg.evaluate(WRITE, ["Persons/Odd Date 1950.md", "---\ntype: person\ngivenName: Odd\nfarmName: Date\nborn: 1950\ndied: 1940\nmother: \"[[Marie Hokstad 1928]]\"\n---\n"])
        pg.evaluate("() => refresh(false, true)")
        pg.click("#menu [data-page=missing]"); pg.click("[data-mtab=check]")
        chk = pg.inner_text("#missingBody")
        check("Died (1940) before being born (1950)" in chk and "Born (1950) after the mother died (2010)" not in chk, "the consistency check finds a death before birth")
        check("Born when the mother was 22" not in chk, "and leaves normal ages alone")

        # --- People as cards, search with a hit count
        pg.click("#menu [data-page=people]")
        pg.click("[data-viewset='people:cards']")
        check(pg.locator("#peopleBody .pcard").count() == pg.evaluate("notesOf('person').length"), "People can be shown as cards")
        pg.fill("#search", "lien")
        pg.wait_for_selector("#searchDrop:not([hidden])")
        cnt = pg.inner_text("#searchCount")
        want = pg.evaluate("searchHits('lien').length")
        check(cnt.lower().startswith(f"{want} people match"), f"search says how many match first ({cnt})")
        check(pg.locator("#searchDrop [data-sp] .pill").count() > 3, "and shows pills on the hits")
        pg.fill("#search", ""); pg.keyboard.press("Escape")

        # --- DNA matches page
        pg.click("#menu [data-page=dna]")
        dna = pg.inner_text("#dnaBody")
        check("Linda Lien" in dna and "Ola Bagøien" in dna and "1st cousin once removed" in dna and "Loose" in dna, "DNA matches lists every match with relationship and placement")
        rows = pg.locator("#dnaBody tbody tr")
        check(rows.count() == 2 and "Linda" in rows.first.inner_text(), "sorted by cM, highest first")
        pg.click("#dnaBody [data-dg=Blue]")
        check(pg.locator("#dnaBody tbody tr").count() == 1, "and can be filtered by colour group")
        pg.click("#dnaBody details summary"); pg.fill("[data-glabel=Blue]", "Lien cluster"); pg.click("#saveLabels")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('colour group names')")
        check("Blue: Lien cluster" in pg.evaluate(READ, "Marie's unknown father.md"), "colour group names are saved in the case note")
        shot(pg, "11-dna")

        # --- Explore
        pg.click("#menu [data-page=explore]")
        ex = pg.inner_text("#exploreBody")
        check("Persons" in ex and "Cases" in ex and "Log entries" in ex, "Explore lists every kind of note")
        pg.click("#exploreBody [data-kind=log]")
        pg.click("#exploreBody [data-note]")
        check("GEDCOM" in pg.inner_text("#pickBody") or "import" in pg.inner_text("#pickBody").lower(), "and opens a note to read")
        pg.click("#ndClose")

        # --- loose segments as cards, with origin and status
        pg.click("#menu [data-page=loose]")
        pg.click("[data-viewset='loose:cards']")
        lc = pg.inner_text("#looseBody")
        check("Added here" in lc and "Being investigated" in lc and "From the GEDCOM import" in lc and "Not looked at" in lc, "loose-segment cards say where a group came from and whether it's being investigated")
        check("added " + pg.evaluate("todayISO()") in lc, "and when it was added")
        shot(pg, "12-loose-cards")

        # --- Not yet on Ancestry: dates, and cards
        pg.click("#menu [data-page=ancestry]")
        check(pg.evaluate("todayISO()") in pg.inner_text("#ancBox"), "Not yet on Ancestry shows when each person was added")
        pg.click("[data-viewset='ancestry:cards']")
        check(pg.locator("#ancBox .pcard").count() >= 3, "and can be shown as cards")

        # --- the fan chart
        pg.click("#menu [data-page=tree]"); pg.click("#homeBtn")
        pg.click("#modeSeg button[data-mode=fan]")
        check(pg.locator("#stage g.fan").count() >= 12, "the Fan view draws the ancestors in a half circle")
        pg.locator("#stage g.fan[data-path='Persons/Marie Hokstad 1928.md'] text").click()
        check(pg.evaluate("state.sel") == "Persons/Marie Hokstad 1928.md" and pg.locator("#panel").is_visible(), "clicking a fan segment opens the person")
        shot(pg, "13-fan")
        pg.click("#modeSeg button[data-mode=pedigree]")

        # --- 15: the main person's card stands out
        main_card = card(pg, "Per Olav Lien 1952")
        check("is-main" in main_card.get_attribute("class") and "🏠" in main_card.inner_text(), "the main person's card has a 🏠 and its own colouring")

        # --- 16: shared matches, with an in-the-tree marker
        pg.evaluate("openPerson('Persons/Linda Lien 1980.md', true)")
        pg.fill("#p_sharedMatches", "[[Ola Bagøien 1905]]\nKari Nilsen (52 cM)"); pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Saved')")
        check("Kari Nilsen (52 cM)" in pg.evaluate(READ, "Persons/Linda Lien 1980.md"), "shared matches are saved on the match")
        pg.evaluate("openPerson('Persons/Ola Bagøien 1905.md', true)")
        pg.fill("#p_sharedMatches", "Kari Nilsen (52 cM)"); pg.click("#pSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Saved')")
        pg.evaluate("state.dnaGroups = new Set(); state.dnaTab = 'list'")
        pg.click("#menu [data-page=dna]")
        dl = pg.inner_text("#dnaBody tbody")
        check("🌳 In the tree" in dl and "🧩 Loose" in dl, "the match list marks each match in the tree or loose")
        pg.click("[data-dnatab=shared]")
        pg.select_option("#sharedSel", "Persons/Linda Lien 1980.md")
        sh = pg.inner_text("#dnaBody")
        check("Ola Bagøien" in sh and "Kari Nilsen" in sh and "➕ Not in the vault" in sh and "🧩 Loose" in sh, "Shared matches lists everyone shared, marked in the tree / loose / not in the vault")
        check("triangulates" in sh, "and marks shared matches who also share with each other")
        shot(pg, "14-shared")

        # --- 17: AutoClusters
        pg.click("[data-dnatab=clusters]")
        pg.fill("#acMax", "500"); pg.press("#acMax", "Enter"); pg.dispatch_event("#acMax", "change")
        ac = pg.inner_text("#dnaBody")
        check("Cluster 1" in ac and "Linda Lien" in ac and "Ola Bagøien" in ac and pg.locator("table.acgrid td").count() == 4, "AutoClusters groups the matches who share with each other")
        shot(pg, "15-autoclusters")
        pg.click("#acSave"); pg.click("#acSave")
        pg.wait_for_function("() => document.getElementById('status').textContent.includes('Cluster numbers saved')")
        check("cluster: AutoCluster 1" in pg.evaluate(READ, "Persons/Linda Lien 1980.md"), "and can save the cluster numbers on the matches")

        # --- 18: About
        pg.click("#menu [data-page=about]")
        check("your data lives in a vault" in pg.inner_text("#aboutBody").lower(), "About explains how Genesis works")
        # 0.7: gender icons on the cards
        pg.click("#menu [data-page=tree]"); pg.wait_for_timeout(300)
        avs = pg.eval_on_selector_all("#stage .card[data-path] .av", "es => es.map(e => e.title)")
        cards = pg.eval_on_selector_all("#stage .card[data-path]", "es => es.length")
        check(len(avs) == cards and cards > 0, "every card in the tree has a gender icon")
        check("Man" in avs and "Woman" in avs, "men and women get different icons")
        check(pg.eval_on_selector_all("#stage .card.empty .av", "es => es.length") == 0, "the empty Add father/mother cards have no icon")
        check(pg.evaluate("treeSvg().includes('viewBox=\"0 0 40 40\"')"), "the gender icons are in the saved picture too")
        pg.click("#menu [data-page=about]"); pg.wait_for_timeout(200)
        # 0.6: name and logo
        check(pg.title() == "Genesis", "the browser tab says Genesis")
        check(pg.eval_on_selector("link[rel=icon]", "e => e.href.startsWith('data:image/svg+xml')"), "the tab icon is the logo")
        check(pg.eval_on_selector(".brand .logo svg", "e => e.getBoundingClientRect().width") > 20, "the logo shows in the header")
        check("Gen Assist" not in pg.content(), "the old name is gone")
        pg.click("[data-about=workflow]")
        wf = pg.inner_text("#aboutBody")
        check("Start AI session" in wf and "Not yet on Ancestry" in wf and "Who does what" in wf, "About shows the research workflow and who does what")
        pg.click("[data-about=roadmap]")
        check("0.5" in pg.inner_text("#aboutBody") and "Later" in pg.inner_text("#aboutBody"), "About shows the roadmap from the repository")
        shot(pg, "16-about")
        pg.click("#menu [data-page=tree]")

        # --- Start AI session (0.2)
        pg.click("#aiBtn")
        pg.wait_for_selector("#pickDlg[open] #aiText")
        prompt = pg.input_value("#aiText")
        check("Svar alltid på norsk" in prompt and "gen-assist-update" in prompt, "the start prompt holds the standing instructions and the update-file format")
        check("Who is the father of Marie Hokstad" in prompt and "Hovedperson:** Per Olav Lien" in prompt, "and the current case: research question and main person")
        check("## Next steps" in prompt, "and the case note's where-we-left-off and next steps")
        check("ask Robert about his grandmother" in prompt and "Blue: Lien cluster" in prompt, "and the open to-dos and colour groups (0.5)")
        check(pg.evaluate("navigator.clipboard.readText()") == prompt, "the prompt is copied to the clipboard")
        check("copied" in pg.inner_text("#pickBody"), "the dialog says it was copied")
        shot(pg, "4-ai-session")
        pg.click("#aiClose")

        # --- 0.9: birth place as pills
        pg.click("#menu [data-page=tree]")
        check(pg.locator("[data-pp]").count() == 0, "the place pills are off until the toggle is clicked")
        pg.click("#placesToggle")
        pg.wait_for_selector("[data-pp]")
        places = pg.eval_on_selector_all("[data-pp]", "es => es.map(e => [e.dataset.pp, e.textContent.trim()])")
        check(any("Melhus" in t for _, t in places), "a pill per birth place, with a count")
        none_n = pg.evaluate("() => placeCounts().none")
        check(none_n > 0 and any(k == "\u2205" for k, _ in places), "a No place pill whenever someone has no birth place, so the gaps are visible")
        top = pg.evaluate("() => placeCounts().top.map(x => x[1])")
        check(top == sorted(top, reverse=True) and len(top) <= 10, "the commonest places come first, at most ten")
        before = pg.locator("#stage .card[data-path]").count()
        pg.click("[data-pp='Melhus']")
        check(pg.locator("#stage .card.dim").count() > 0, "clicking a place dims the people born elsewhere")
        check(pg.evaluate("() => state.filters.places.has('Melhus')"), "and the pill the browser gives back is the place itself")
        pg.click("[data-pp='\u2205']")
        check(pg.evaluate("() => state.filters.places.has(NO_PLACE)"), "the No place pill filters on the people with no birth place")
        pg.click("[data-pp='\u2205']")
        pg.click("[data-fm=hide]")
        check(pg.locator("#stage .card[data-path]").count() < before, "Hide the rest leaves them out of the tree")
        shot(pg, "20-place-pills")
        pg.click("[data-fm=dim]")
        # the counts follow the other filters: DNA match + Places = the parishes the matches come from
        pg.click("[data-pp='Melhus']")
        all_total = pg.evaluate("() => placeCounts().total")
        pg.click("[data-pf=dna]")
        dna_total = pg.evaluate("() => placeCounts().total")
        check(dna_total < all_total, "with a filter on, the place counts cover only the people it keeps")
        check(pg.evaluate("() => placeCounts().top.every(([k, n]) => n <= placeCounts().total)"), "and no place counts more people than there are")
        pg.click("[data-pf=dna]")
        # by county, and the toggle is remembered
        pg.select_option("#colourBy", "county")
        check(pg.evaluate("() => placeLevel()") == "county" and pg.locator("[data-pp]").count() > 0, "the pills follow the Colour setting – parish or county")
        pg.select_option("#colourBy", "side")
        pg.reload(); pg.wait_for_selector("#homeBody .stat", timeout=10000)
        pg.click("#menu [data-page=tree]")
        check(pg.locator("[data-pp]").count() > 0, "the Places toggle is remembered")
        check(pg.locator("#stage .card.dim").count() == 0, "but a chosen place is not – the tree opens unfiltered")
        pg.click("#placesToggle")

        # --- 0.8: the guide – help on every page, the tour, and the release's test steps
        pages = pg.eval_on_selector_all("#menuItems [data-page]", "es => es.map(e => e.dataset.page)")
        for pname in pages:
            pg.click(f"#menu [data-page={pname}]")
            pg.click("#helpBtn")
            pg.wait_for_selector("#pickDlg[open]")
            check(len(pg.inner_text("#pickBody")) > 80, f"the ? button explains the {pname} page")
            pg.click("#helpClose")
        menu_names = pg.eval_on_selector_all("#menuItems [data-page]", """es => es.map(e => { const c = e.cloneNode(true);
          for (const x of c.querySelectorAll('.ic, [id^=cnt]')) x.remove(); return [e.dataset.page, c.textContent.trim()]; })""")
        helps = pg.evaluate("() => Object.fromEntries(Object.entries(HELP).map(([k, v]) => [k, v[0]]))")
        for pname, label in menu_names:
            check(helps.get(pname) == label, f"the help for {pname} names the page as the menu does ({label})")

        # the tour: every step must still point at something that exists
        pg.click("#menu [data-page=settings]")
        pg.click("#tourStart")
        pg.wait_for_selector("#tourCard")
        n_steps = pg.evaluate("() => tour.steps.length")
        for i in range(n_steps):
            step = pg.evaluate("() => { const s = tour.steps[tour.i]; return [s.page, s.sel, s.head, !!document.querySelector(s.sel), getComputedStyle(document.getElementById('tourRing')).display]; }")
            page, sel, head, found, ring = step
            check(found, f"tour step {i + 1} ({head}) still points at something that exists ({sel})")
            check(pg.evaluate("() => state.page") == page, f"tour step {i + 1} opens the {page} page")
            pg.wait_for_timeout(60)
            step_text = pg.inner_text("#tourCard")
            check(f"{i + 1} of {n_steps}" in step_text and head in step_text, f"tour step {i + 1} shows its own text, not the step before")
            if i == 2:
                pg.wait_for_timeout(300); shot(pg, "18-tour")
            if i < n_steps - 1:
                pg.click("#tourNext")
        pg.click("#tourEnd")
        check(pg.is_hidden("#tourBox"), "the tour closes")

        # test mode, built from the CHANGELOG Try lists
        pg.click("#menu [data-page=settings]")
        rel = pg.evaluate("() => ({ v: TRY_RELEASES[0].version, n: TRY_RELEASES[0].steps.length })")
        check(rel["v"] == pg.evaluate("() => document.body.dataset.version"), "Test this release opens on the newest release")
        check(pg.locator("#testList li").count() == rel["n"], "every Try step of the release is listed")
        marked = pg.evaluate("() => TRY_RELEASES[0].steps.filter(s => s.show)")
        check(len(marked) == rel["n"], "every step of the newest release carries a show: marker")
        for i, st in enumerate(marked):
            pg.click("#menu [data-page=settings]")          # Show me may open another page, so come back first
            pg.click(f"[data-show='{i}']")
            pg.wait_for_selector("#tourCard")
            check(pg.evaluate("() => !!document.querySelector(tour.steps[0].sel)"), f"Show me on step {i + 1} lights up {st['show']}")
            pg.click("#tourEnd")
        pg.click("#menu [data-page=settings]")
        pg.check("[data-try='0']")
        pg.click("#menu [data-page=home]"); pg.click("#menu [data-page=settings]")
        check(pg.is_checked("[data-try='0']"), "a ticked step is still ticked after leaving Settings")
        shot(pg, "19-test-mode")
        pg.click("#testReset")

        # --- 0.7.1: one note that can't be read never stops the read
        n_all_persons = pg.evaluate("notesOf('person').length")
        pg.evaluate("""() => { const real = FileSystemFileHandle.prototype.getFile;
          window.__realGetFile = real;
          FileSystemFileHandle.prototype.getFile = function () { return /Ola Bagøien|Marit Gravråk/.test(this.name) ? Promise.reject(new DOMException('The file is online-only', 'NotReadableError')) : real.call(this); }; }""")
        pg.evaluate("() => { for (const n of [...vault.notes.values()]) n.lastModified = -1; }")   # force every note to be read again
        pg.evaluate("() => refresh(false, true)")
        pg.wait_for_selector("#readWarn:not([hidden])")
        warn = pg.inner_text("#readWarn"); shot(pg, "17-read-warn")
        check("2 notes couldn't be read" in warn and "Ola Bagøien" in warn and "online-only" in warn, "notes that can't be read are named in a warning that stays")
        check(pg.evaluate("notesOf('person').length") == n_all_persons, "every other note is still read, and the skipped ones keep their earlier copy")
        pg.evaluate("() => { FileSystemFileHandle.prototype.getFile = window.__realGetFile; }")
        pg.click("#readAgain")
        pg.wait_for_selector("#readWarn", state="hidden")
        check(True, "Try again reads them once they're reachable, and the warning goes")
        pg.evaluate("() => { localStorage.setItem('ga-count:' + vault.root.name, String(vault.found * 3)); showReadWarn(); }")
        check("Far fewer notes than last time" in pg.inner_text("#readWarn"), "far fewer notes than last time gives a warning")
        pg.evaluate("() => { localStorage.setItem('ga-count:' + vault.root.name, String(vault.found)); showReadWarn(); }")

        # --- the vault check (0.2): a missing folder is put back
        pg.evaluate("async () => (await (await navigator.storage.getDirectory()).getDirectoryHandle('vault')).removeEntry('Sources', { recursive: true })")
        pg.reload()
        pg.wait_for_selector("#homeBody .stat", timeout=10000)
        check("Sources" in pg.evaluate(DIRS, "vault"), "a case vault missing a folder gets it back on opening")
        check("put back" in pg.inner_text("#status"), "and says so")
        n_persons = len(pg.evaluate(LIST, "Persons"))
        check(n_persons == 25, "nothing else in the vault changes")
        pg.click("#menu [data-page=ancestry]")
        check("Johan" not in pg.inner_text("#ancBox") and "Unknown Farmhand" in pg.inner_text("#ancBox"), "the list is the same after reopening the vault")
        pg.click("#menu [data-page=tree]")

        # --- an empty folder gets the standard folders, even if the case setup is skipped
        pg.evaluate("window.__vaultName = 'empty2'")
        pg.click("#openBtn")
        pg.wait_for_selector("#setupDlg[open]")
        pg.click("#setupForm button[value=cancel]")
        check(pg.evaluate(DIRS, "empty2") == ["Log", "Persons", "Sources"], "an empty folder gets Persons, Sources and Log straight away")

        # --- a folder with other things in it and no case note is left alone
        pg.evaluate("""async () => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('other', { create: true });
          const h = await d.getFileHandle('holiday.txt', { create: true }); const w = await h.createWritable(); await w.write('x'); await w.close(); }""")
        pg.evaluate("window.__vaultName = 'other'")
        pg.click("#openBtn")
        pg.wait_for_selector("#setupDlg[open]")
        pg.click("#setupForm button[value=cancel]")
        check(pg.evaluate(DIRS, "other") == [], "a folder that isn't a vault gets no folders")

        check(not errors, "no script errors" + (f": {errors}" if errors else ""))
        br.close()
    srv.shutdown()
    print("ALL PASSED" if not failures else f"{len(failures)} FAILED")
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
